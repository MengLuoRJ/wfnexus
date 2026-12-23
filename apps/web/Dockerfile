FROM node:24-alpine

WORKDIR /app

RUN npm install -g pnpm@11.24.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

ARG VITE_API_URL=https://api.wfnexus.net
ENV VITE_API_URL=${VITE_API_URL}

RUN pnpm build
