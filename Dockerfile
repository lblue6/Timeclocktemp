# Multi-stage production Dockerfile for Fly.io + Fly Postgres (v2.0)
# Builds Primary Frontend (Kiosk + Admin), Mobile Employee PWA (/mobile), and Backend API (Prisma + PostgreSQL).

# Stage 1: Build Primary Frontend (Kiosk + Admin)
FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Build Installable Mobile Employee PWA (/mobile)
FROM node:22-bookworm-slim AS mobile-pwa-builder
WORKDIR /app/mobile-pwa
COPY mobile-pwa/package*.json ./
RUN npm ci
COPY mobile-pwa/ ./
RUN npm run build

# Stage 3: Build Backend & Generate Prisma Client
FROM node:22-bookworm-slim AS backend-builder
WORKDIR /app/backend
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./
COPY backend/prisma ./prisma
RUN npm ci
COPY backend/ ./
RUN npm run build

# Stage 4: Production Runtime
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV TZ=America/Chicago
ENV APP_TIMEZONE=America/Chicago

RUN apt-get update && apt-get install -y openssl tzdata && rm -rf /var/lib/apt/lists/*

# Copy backend production dependencies, Prisma schema/client, and compiled JS
WORKDIR /app/backend
COPY backend/package*.json ./
COPY backend/prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate
COPY --from=backend-builder /app/backend/dist ./dist

# Copy built frontend & Mobile PWA static assets
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist
COPY --from=mobile-pwa-builder /app/mobile-pwa/dist /app/mobile-pwa/dist

EXPOSE 8080

CMD ["node", "dist/server.js"]
