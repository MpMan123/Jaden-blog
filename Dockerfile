# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CMS_RUNTIME=1 BLOG_BASE_PATH=/jaden-blog

COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.mjs jsconfig.json postcss.config.mjs ./
COPY public/ ./public/
COPY src/ ./src/
RUN npm run build && rm -rf .next-cms/cache

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 CMS_RUNTIME=1 BLOG_BASE_PATH=/jaden-blog

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/next.config.mjs ./
COPY --from=build /app/.next-cms/ ./.next-cms/
COPY --from=build /app/public/ ./public/

USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
