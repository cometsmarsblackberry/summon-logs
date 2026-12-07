FROM docker.io/oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build && bun scripts/copy-preview-fonts.ts /app/preview-fonts

# adapter-node bundles the devDependencies into build/. The dependencies, only
# resvg, which draws the link preview images and is a native module, are
# installed here instead.
FROM docker.io/oven/bun:1.4.5 AS runtime-deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM docker.io/oven/bun:1.4.5-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    BODY_SIZE_LIMIT=1M \
    DATABASE_PATH=/data/logs.db
COPY --from=runtime-deps /app/node_modules ./node_modules
# The fonts of the link preview images, read from node_modules/@fontsource.
COPY --from=build /app/preview-fonts ./node_modules/@fontsource
COPY --from=build /app/build ./build
COPY --from=build /app/package.json /app/LICENSE /app/README.md ./
COPY --from=build /app/licenses ./licenses
RUN mkdir -p /data && chown bun:bun /data
USER bun
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "build/index.js"]
