FROM node:24-alpine

WORKDIR /app

RUN npm install -g pnpm@11.24.0

# Build context is the monorepo root:
#   docker build -f apps/web/Dockerfile .
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/api-schema/package.json ./packages/api-schema/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN pnpm install --frozen-lockfile

COPY packages/api-schema ./packages/api-schema
COPY apps/web ./apps/web

ARG VITE_API_URL=https://api.wfnexus.net
ARG VITE_SENTRY_DSN=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SENTRY_DSN=${VITE_SENTRY_DSN}

RUN pnpm --filter wfnexus-web build
