# cf-boilerplate

A production-ready starter for shipping ideas fast on Cloudflare's free tier.

**Stack:**
- **Frontend**: Angular 21 + Tailwind CSS v4 → Cloudflare Pages
- **Backend**: Hono on Cloudflare Workers (TypeScript)
- **Database**: Cloudflare D1 (SQLite) via Drizzle ORM
- **Auth**: Self-hosted Google OAuth2 + JWT (no Clerk, no cost)

---

## Quick Start

### Prerequisites
- [Node.js 20+](https://nodejs.org)
- [pnpm](https://pnpm.io) — `npm install -g pnpm`
- A Cloudflare account (free): https://dash.cloudflare.com/sign-up
- A Google OAuth app: https://console.cloud.google.com/apis/credentials

---

### 1. Clone & install

```bash
git clone <your-repo>
cd cf-boilerplate
pnpm install   # installs both api/ and web/ workspaces
```

---

### 2. Create local D1 database

```bash
cd api
pnpm db:migrate:local
```

---

### 3. Configure local secrets

Copy the template and fill in your values:

```bash
cp api/.dev.vars.example api/.dev.vars
```

Edit `api/.dev.vars`:
```
AUTH_JWT_SECRET=any-random-string-32-chars-min
GOOGLE_OAUTH_CLIENT_ID=your-google-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-google-client-secret
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:4200/auth/callback/google
```

> [!NOTE]
> When creating your OAuth 2.0 Client ID in the [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure these settings:
> - **Application type**: Web application
> - **Authorized JavaScript origins**: `http://localhost:4200`
> - **Authorized redirect URIs**: `http://localhost:4200/auth/callback/google` (and your production frontend URL, e.g., `https://your-app.pages.dev/auth/callback/google` once deployed)

---

### 4. Run locally

In two terminals:

```bash
# Terminal 1 — API (http://localhost:8787)
cd api && pnpm dev

# Terminal 2 — Web (http://localhost:4200)
cd web && pnpm start
```

---

### 5. Deploy to Cloudflare

#### Create production D1 database
```bash
cd api
wrangler d1 create cf-boilerplate-prod
# Copy the database_id into api/wrangler.jsonc under env.production
```

#### Set production secrets
```bash
cd api
wrangler secret put AUTH_JWT_SECRET --env production
wrangler secret put GOOGLE_OAUTH_CLIENT_ID --env production
wrangler secret put GOOGLE_OAUTH_CLIENT_SECRET --env production
```

#### Apply migrations to production
```bash
cd api
pnpm db:migrate:remote
```

#### Deploy API
```bash
cd api
pnpm deploy:prod
```

#### Deploy Web
```bash
cd web
pnpm deploy
```

---

## Project Structure

```
cf-boilerplate/
├── api/                        # Cloudflare Worker (Hono + D1)
│   ├── src/
│   │   ├── app.ts              # Hono app setup
│   │   ├── index.ts            # Worker entry point
│   │   ├── env.ts              # Zod env schema / WorkerBindings
│   │   ├── auth/               # JWT, sessions, password, OAuth
│   │   ├── db/                 # Drizzle schema, client, migrations
│   │   ├── middleware/         # CORS, auth JWT verification
│   │   └── routes/             # health, auth, me
│   ├── wrangler.jsonc
│   └── package.json
│
└── web/                        # Angular 21 SPA → Cloudflare Pages
    ├── src/
    │   ├── app/
    │   │   ├── core/           # auth service, API service, guards
    │   │   └── features/       # login, register, oauth-callback, home
    │   ├── index.html
    │   ├── main.ts
    │   └── styles.css
    ├── public/                 # _redirects, _headers
    ├── scripts/                # write-runtime-config.mjs
    ├── wrangler.jsonc
    └── package.json
```

---

## Auth Flow

1. **Email/Password**: `POST /api/v1/auth/register` → `POST /api/v1/auth/login`
2. **Google OAuth**: `GET /api/v1/auth/google/start` → Google consent → exchange authorization code via `POST /api/v1/auth/oauth/exchange`.
3. Both flows return `{ accessToken, refreshToken, user }`. Access token is short-lived (15 min), refresh token is long-lived (30 days idle / 60 days absolute) with automatic rotation.
