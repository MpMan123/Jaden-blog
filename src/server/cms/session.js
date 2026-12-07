import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cmsDatabase } from './database.js';
import { CmsError, readJson } from './http.js';

const cookieName = '__Host-cms-session';
const cookieAttributes = 'Path=/; Secure; HttpOnly; SameSite=Strict';
const sessionSeconds = 60 * 60;
const failureLimit = 8;
const failureWindowMs = 60_000;

function hash(value) {
  return createHash('sha256').update(value).digest();
}

function accessKey() {
  const key = process.env.CMS_ACCESS_KEY;
  if (!key || Array.from(key).length < 32) {
    throw new CmsError(503, 'CMS authentication is unavailable.');
  }
  return key;
}

function adminCredentials() {
  const username = (process.env.CMS_ADMIN_USERNAME ?? 'admin').trim();
  if (!username || username.length > 128) {
    throw new CmsError(503, 'CMS authentication is unavailable.');
  }
  return { username, key: accessKey() };
}

function credentialHash(username, key) {
  return hash(JSON.stringify([username, key]));
}

function sessionDigest(token, keyHash) {
  return createHmac('sha256', keyHash).update(token).digest('hex');
}

function requestDigest(request) {
  const token = request.cookies.get(cookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  const { username, key } = adminCredentials();
  return sessionDigest(token, credentialHash(username, key));
}

export async function isAuthenticated(request) {
  const digest = requestDigest(request);
  return Boolean(digest && await cmsDatabase().getSession(digest, Date.now()));
}

export async function signIn(request) {
  const { username, key } = adminCredentials();
  const { username: submittedUsername, password } = await readJson(request, Math.max(16 * 1024, key.length * 6 + 1024));
  const now = Date.now();
  if (typeof submittedUsername !== 'string' || !submittedUsername.isWellFormed() ||
      typeof password !== 'string' || !password.isWellFormed()) {
    throw new CmsError(400, 'Enter a valid username and password.');
  }

  const db = cmsDatabase();
  const attempt = await db.reserveLoginAttempt(now, now + failureWindowMs, failureLimit);
  if (!attempt) {
    throw new CmsError(429, 'Too many sign-in attempts.', {
      'Retry-After': String(Math.ceil(failureWindowMs / 1000)),
    });
  }
  const keyHash = credentialHash(username, key);
  if (!timingSafeEqual(credentialHash(submittedUsername, password), keyHash)) {
    throw new CmsError(401, 'Incorrect username or password.');
  }

  const token = randomBytes(32).toString('base64url');
  await db.deleteExpiredSessions(now);
  await db.clearLoginAttempts();
  await db.createSession(sessionDigest(token, keyHash), now + sessionSeconds * 1000);
  return `${cookieName}=${token}; ${cookieAttributes}; Max-Age=${sessionSeconds}`;
}

export async function signOut(request) {
  const digest = requestDigest(request);
  if (digest) await cmsDatabase().deleteSession(digest);
  return `${cookieName}=; ${cookieAttributes}; Max-Age=0`;
}
