FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates libgomp1 fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package*.json ./
COPY prisma/schema.prisma prisma/
RUN test "$(uname -m)" = x86_64 && ONNXRUNTIME_NODE_INSTALL=skip npm ci --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY scripts/copy-pdf-worker.mjs ./scripts/
COPY next.config.js postcss.config.js tailwind.config.ts tsconfig.json instrumentation.ts sentry.*.ts ./
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ARG NEXT_PUBLIC_PRIVACY_EMAIL
ARG NEXT_PUBLIC_SENTRY_DSN
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund --offline \
    && rm -rf .next/cache node_modules/onnxruntime-node/bin/napi-v6/darwin \
       node_modules/onnxruntime-node/bin/napi-v6/win32 node_modules/onnxruntime-node/bin/napi-v6/linux/arm64

FROM base
ENV NODE_ENV=production MALLOC_ARENA_MAX=2 OMP_NUM_THREADS=2
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY package.json next.config.js ./
COPY kamatera/probe.mjs ./kamatera/probe.mjs
COPY src/lib/kamatera-redis.mjs ./kamatera/kamatera-redis.mjs
RUN mkdir -p .cache .next/cache && chown -R node:node .cache .next/cache && node -e "for (const m of ['@prisma/client','@napi-rs/canvas','onnxruntime-node','sharp']) require(m)"
USER node
EXPOSE 3000
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0"]
