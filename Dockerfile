FROM node:24-bookworm-slim AS compiler
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build && npm prune --omit=dev --no-fund --no-audit
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 RT_BIND=0.0.0.0 PORT=3527 RT_DATABASE=/data/roundtrip.db
COPY --from=compiler /app/node_modules ./node_modules
COPY --from=compiler --chown=node:node /app/.next-m7 ./.next-m7
COPY --from=compiler --chown=node:node /app/public ./public
COPY package.json next.config.mjs core.ts contract.ts ./
COPY server ./server
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3527
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+ (process.env.PORT || 3527) + '/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/container.mjs"]
