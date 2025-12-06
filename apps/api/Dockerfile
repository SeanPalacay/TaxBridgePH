# TaxBridge PH - NestJS API Dockerfile
# Multi-stage build for optimized production images

# ==============================================
# Stage 1: Base (Dependencies)
# ==============================================
FROM node:20-alpine AS base

# Install pnpm
RUN corepack enable && corepack prepare pnpm@9 --activate

# Set working directory
WORKDIR /app

# Copy workspace configuration
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./

# Copy package.json files for dependency installation
COPY apps/api/package.json ./apps/api/
COPY packages/db/package.json ./packages/db/
COPY packages/shared/package.json ./packages/shared/

# Install dependencies
RUN pnpm install --frozen-lockfile

# ==============================================
# Stage 2: Development
# ==============================================
FROM base AS development

# Copy source files
COPY apps/api ./apps/api
COPY packages ./packages
COPY turbo.json tsconfig.json ./

# Build shared packages
RUN pnpm --filter @repo/db build
RUN pnpm --filter @repo/shared build

# Expose port
EXPOSE 3001

# Development command with hot reload
CMD ["pnpm", "--filter", "api", "dev"]

# ==============================================
# Stage 3: Builder (Production Build)
# ==============================================
FROM base AS builder

# Copy source files
COPY apps/api ./apps/api
COPY packages ./packages
COPY turbo.json tsconfig.json ./

# Build all packages and API
RUN pnpm turbo build --filter=api

# ==============================================
# Stage 4: Production
# ==============================================
FROM node:20-alpine AS production

# Install pnpm for running the app
RUN corepack enable && corepack prepare pnpm@9 --activate

# Set working directory
WORKDIR /app

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs

# Copy built assets from builder
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=nestjs:nodejs /app/apps/api/package.json ./apps/api/
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/dist ./packages/db/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/package.json ./packages/db/
COPY --from=builder --chown=nestjs:nodejs /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/shared/package.json ./packages/shared/
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./

# Set environment
ENV NODE_ENV=production
ENV PORT=3001

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

# Production command
CMD ["node", "apps/api/dist/main.js"]

