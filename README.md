This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

Install dependencies and start the server in the same environment, either Windows or WSL. If Next.js reports `An error occurred in next/font` followed by a missing native Lightning CSS module, stop the dev server and run `npm ci --include=optional` in the environment you will use. Keep separate checkouts to develop in both environments.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy Jaden Blog

Use [Vercel + Neon](#vercel--neon) for the hosted CMS. The [VM deployment guide](deploy/README.md) covers Docker and persistent SQLite. GitHub Pages has its own workflow for the static export.

### Vercel + Neon

1. Create a dedicated project on Neon and copy its pooled PostgreSQL connection string from **Connect**. Keep the TLS settings provided by Neon. [Connect a Node.js app to Neon](https://neon.com/docs/guides/node)
2. Initialize the database from the project directory. In PowerShell, enter the connection string at the masked prompt and run the setup command.

   ```powershell
   $neonSecret = Read-Host 'Neon DATABASE_URL' -AsSecureString
   $env:DATABASE_URL = [System.Net.NetworkCredential]::new('', $neonSecret).Password
   try {
     npm.cmd run cms:setup-neon
   } finally {
     Remove-Item Env:DATABASE_URL
     Remove-Variable neonSecret
   }
   ```

   To copy existing posts before publishing, use `npm.cmd run cms:setup-neon -- --from-sqlite .cms-data/posts.sqlite` inside the `try` block instead. The command keeps slugs, publication status and timestamps, skips existing slugs and leaves the SQLite source intact. Sign in again on the new host to create a new session. Keep the connection string and SQLite file out of Git.
3. Import the GitHub repository into Vercel as a **Next.js** project, choose **Node.js 22.x** and keep the root directory at the repository root. The repository config sets the build command to `npm run build` so the Markdown loader runs with Webpack. Set the following variables for **Production** and deploy the `main` branch. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

   | Variable | Production value |
   | --- | --- |
   | `DATABASE_URL` | The pooled connection string for this Neon project |
   | `CMS_RUNTIME` | `1` |
   | `CMS_ADMIN_USERNAME` | Your admin username |
   | `CMS_ACCESS_KEY` | A new random password of at least 32 characters |
   | `CMS_ORIGIN` | Your stable production origin, such as `https://your-project.vercel.app`, with no path |

   Use the stable hostname shown in **Settings → Domains**. If you add or change variables after the first deployment, redeploy to apply them. Leave Preview without `CMS_RUNTIME=1` so preview builds use static pages and do not write to production Neon. Leave the Vercel system environment variables enabled. The Vercel site uses `/` as its base path by default. Set `BLOG_BASE_PATH=/jaden-blog` at build time if you want that prefix on Vercel.
4. Open `/admin/` on the stable production hostname and sign in. Save a draft, publish it, then open its public URL from a private browser window and find it with the navbar search. An update to `main` triggers a Vercel redeploy. A CMS post update takes effect when you publish it in the editor.
# Jaden-blog

## CMS preview

The CMS lets one author save, preview, publish, edit, and unpublish Markdown posts from the browser. Existing posts in `src/content/` remain available at their original paths. Newly published write-ups and notes appear in Write Up and Archive on the runtime site.

Use Node.js 22.13 or newer with the built-in SQLite module. Create `.env.local` with `CMS_RUNTIME=1`, `CMS_ADMIN_USERNAME=admin`, and `CMS_ACCESS_KEY` set to a random password of at least 32 characters. Generate the password locally with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Run `npm run dev` and open `http://localhost:3000/jaden-blog/admin/`. Sign in with the configured username and use `CMS_ACCESS_KEY` as the password. If you set `BLOG_BASE_PATH` to an empty value, open `/admin/` instead. Readers can open published articles without an account. The static export shows the admin page with information about server-hosted sign-in.

Restart the development server after creating `.env.local`. Use the port printed by Next.js if 3000 is busy. The first request compiles the page, so wait for the first `GET ... 200` in the terminal. Development uses system fonts so this compile can run without contacting Google Fonts.

To bring existing Markdown into the editor, preview the import with `node scripts/import-legacy-posts.mjs`. Run `node --env-file-if-exists=.env.local scripts/import-legacy-posts.mjs --apply` to save the entries as private drafts in the configured database. Reruns skip previously imported slugs and preserve browser edits. Review formatting and relative links in the editor before publishing. The original public URLs continue to serve the repository Markdown.

For a runtime deployment, use `CMS_RUNTIME=1` at both build and start, set `CMS_ORIGIN` to the HTTPS origin (no path), and point `CMS_DB_PATH` to an absolute SQLite path on a persistent volume. Run a single Node instance and back up the database using SQLite's backup facilities. The default local database is `.cms-data/posts.sqlite`. Run `npm run build` then `npm run start`. The existing Pages workflow uses the static export when `CMS_RUNTIME` is unset and does not host the CMS.
