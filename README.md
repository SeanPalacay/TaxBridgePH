# TaxBridge PH

B2B SaaS middleware bridging legacy ERPs with BIR EIS (Electronic Invoicing System).

## Architecture

Monorepo managed by **Turborepo** + **pnpm workspaces**.

### Workspaces

- **apps/web**: Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Shadcn/UI
- **apps/api**: NestJS, Drizzle ORM, BullMQ, Passport-JWT
- **packages/shared**: Zod schemas and TypeScript interfaces (DTOs)
- **packages/db**: Drizzle schema, migrations, and connection client

## Getting Started

```bash
# Install dependencies
pnpm install

# Run all apps in development
pnpm dev

# Build all apps
pnpm build

# Run linting
pnpm lint
```

## Development

### Frontend (apps/web)

```bash
cd apps/web
pnpm dev
```

Runs on `http://localhost:3000`

### Backend (apps/api)

```bash
cd apps/api
pnpm dev
```

Runs on `http://localhost:3001`

## Project Structure

```
taxbridge/
├── apps/
│   ├── web/          # Next.js 15 frontend
│   └── api/          # NestJS backend
├── packages/
│   ├── shared/       # Shared Zod schemas & types
│   └── db/           # Drizzle ORM schema & client
├── package.json       # Root workspace config
├── pnpm-workspace.yaml
└── turbo.json        # Turborepo config
```

## Tech Stack

- **Monorepo**: Turborepo + pnpm
- **Frontend**: Next.js 15, React 19, Tailwind CSS v4, Shadcn/UI
- **Backend**: NestJS, Drizzle ORM, PostgreSQL, BullMQ, Redis
- **Validation**: Zod
- **Language**: TypeScript (Strict)

