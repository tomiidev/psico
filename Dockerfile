FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# SQLite and esbuild ship platform binaries. Verify the encrypted driver below.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY next.config.mjs ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PULSO_CONTAINER=1 PORT=3000
WORKDIR /app
COPY --from=build /app/package.json /app/next.config.mjs ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src ./src
RUN mkdir -p storage/production storage/backups .next/cache /home/node/.pulso +    && chown -R node:node storage .next/cache /home/node/.pulso
USER node
RUN node -e "const db = require('better-sqlite3-multiple-ciphers')(':memory:'); if(db.pragma('cipher',{simple:true})!=='chacha20')process.exit(1);db.close()"
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","scripts/health.cjs"]
CMD ["node","scripts/pulso.cjs","start"]
