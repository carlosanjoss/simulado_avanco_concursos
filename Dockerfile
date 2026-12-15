FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates libgomp1 fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package*.json ./
COPY prisma/schema.prisma prisma/
RUN ONNXRUNTIME_NODE_INSTALL=skip npm ci --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY scripts/copy-pdf-worker.mjs ./scripts/
COPY next.config.js postcss.config.js tailwind.config.ts tsconfig.json instrumentation.ts sentry.*.ts ./
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ARG NEXT_PUBLIC_PRIVACY_EMAIL
ARG NEXT_PUBLIC_SENTRY_DSN
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund --offline

FROM base
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --chmod=0644 package.json next.config.js ./
COPY --chmod=0644 oci/probe.mjs ./oci/probe.mjs
COPY --chmod=0644 src/lib/oci-redis.mjs ./oci/oci-redis.mjs
RUN chmod 0755 /app/oci && chmod -R a+rX /app/public && mkdir -p .cache .next/cache && chown -R node:node .cache .next/cache && node -e "for (const m of ['@prisma/client','@napi-rs/canvas','onnxruntime-node','sharp']) require(m)"
USER node
RUN node -e "for (const file of ['package.json', 'next.config.js', 'oci/probe.mjs', 'oci/oci-redis.mjs']) require('node:fs').accessSync(file, require('node:fs').constants.R_OK)"
EXPOSE 3000
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0"]
