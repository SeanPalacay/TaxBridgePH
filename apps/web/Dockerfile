# TaxBridge PH - Next.js Web Dockerfile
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
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
COPY packages/shared/package.json ./packages/shared/

# Install dependencies
RUN pnpm install --frozen-lockfile

# ==============================================
# Stage 2: Development
# ==============================================
FROM base AS development

# Copy source files
COPY apps/web ./apps/web
COPY packages ./packages
COPY turbo.json tsconfig.json ./

# Build shared packages
RUN pnpm --filter @repo/db build
RUN pnpm --filter @repo/shared build

# Expose port
EXPOSE 3000

# Development command with hot reload
CMD ["pnpm", "--filter", "web", "dev"]

# ==============================================
# Stage 3: Builder (Production Build)
# ==============================================
FROM base AS builder

# Set build-time environment variables
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_API_URL

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Copy source files
COPY apps/web ./apps/web
COPY packages ./packages
COPY turbo.json tsconfig.json ./

# Build all packages and web app
RUN pnpm turbo build --filter=web

# ==============================================
# Stage 4: Production
# ==============================================
FROM node:20-alpine AS production

# Set working directory
WORKDIR /app

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy Next.js standalone build
COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static

# Set environment
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Switch to non-root user
USER nextjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# Production command
CMD ["node", "apps/web/server.js"]

