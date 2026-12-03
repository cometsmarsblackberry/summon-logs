FROM docker.io/oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# adapter-node bundles every dependency into build/, so the runtime image
# needs only Bun and the build output.
FROM docker.io/oven/bun:1.4.5-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    BODY_SIZE_LIMIT=1M \
    DATABASE_PATH=/data/logs.db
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
