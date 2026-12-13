# typcore

A fast, minimalist typing test web application built with Next.js App Router, TypeScript, Tailwind CSS, Prisma (PostgreSQL), Auth.js v5, and optional Upstash Redis.

## Core Features
- **Zero-lag Ref Engine**: Ref-driven character validation (`correct`, `incorrect`, `extra`, `missed`) with drift-free `performance.now()` timing and `Tab`/`Esc` quick restarts.
- **Flow State UX**: `translate3d` gliding caret (`70ms ease-out`), 3-line auto-scrolling viewport, Focus Mode, 7 built-in themes (`localStorage` persisted), and synthesized Web Audio mechanical switch sounds.
- **Modes & Analytics**: Timed (`15s`/`30s`/`60s`), Word count (`10`/`25`/`50`), Punctuation & Numbers modifiers, 36 curated Quotes with attribution, Custom Text modal with typographic normalization, per-second Recharts WPM telemetry, and themed PNG share cards.
- **Full-Stack Persistence & Anti-Cheat**: GitHub & Google OAuth with verified email/account linking, `/profile` dashboard with 6-slot Personal Best grid, single-use HMAC-signed test session tokens (`/api/tests/start`), server-side WPM/accuracy recomputation, keystroke variance verification, sliding-window rate limiting, and All-Time/Daily `/leaderboards`.

## Free Self-Hosted & Free-Tier Setup

TypCore requires zero paid services or commercial add-ons. Every feature (PostgreSQL persistence, Auth.js OAuth, anti-cheat signed sessions, rate limiting, and optional REST caching) runs on free local Docker containers or standard free cloud tiers (such as Supabase/Neon Postgres and Upstash Redis free tiers, with automatic zero-config in-memory fallbacks when Redis is omitted).

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure `.env` (server secrets & DB) and `.env.local` (public Supabase client keys) from [.env.example](file:///d:/Work/2026/TypCore/.env.example):
   ```env
   NEXT_PUBLIC_APP_URL="http://localhost:3000"
   AUTH_URL="http://localhost:3000"
   AUTH_TRUST_HOST="true"
   # Supabase Free-Tier PostgreSQL (or local Docker Postgres)
   DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require"
   DIRECT_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require"
   AUTH_SECRET="replace-with-random-32-byte-secret"
   # Free OAuth apps: AUTH_GITHUB_ID / AUTH_GITHUB_SECRET and AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET
   # Optional free-tier REST Redis: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
   ```

3. Apply Prisma schema migrations and generate the client (against Supabase via `DIRECT_URL`, or local Docker Postgres via `docker compose up -d`):
   ```bash
   npx prisma migrate deploy
   npx prisma generate
   ```

   Ensure your GitHub / Google OAuth apps whitelist `http://localhost:3000/api/auth/callback/github` and `http://localhost:3000/api/auth/callback/google` (plus your production `AUTH_URL` origin).

4. Run development server, unit tests (`package.json` uses `"type": "module"`), lint, and production build:
   ```bash
   npm run dev
   npm test
   npm run lint
   npm run build
   ```
