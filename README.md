# cf-boilerplate

A production-ready starter for shipping ideas fast on Cloudflare's free tier.

**Stack:**
- **Frontend**: React 19 + Vite + Tailwind CSS v4 → Cloudflare Pages
- **Backend**: Express.js (v5) on Cloudflare Workers via native `httpServerHandler` (`cloudflare:node`)
- **Database**: Neon PostgreSQL via Cloudflare Hyperdrive (with Drizzle ORM & `postgres.js`)
- **Auth**: Self-hosted Google OAuth2 + JWT + session rotation (no Clerk, no extra cost)

---

## Quick Start

### Prerequisites
- [Node.js 20+](https://nodejs.org)
- [pnpm](https://pnpm.io) — `npm install -g pnpm`
- A Cloudflare account (free): https://dash.cloudflare.com/sign-up
- A Neon account (free PostgreSQL): https://neon.tech
- A Google OAuth app: https://console.cloud.google.com/apis/credentials

---

### 1. Clone & install

```bash
git clone <your-repo>
cd cf-boilerplate
pnpm install   # installs both api/ and web/ workspaces
```

---

### 2. Configure local secrets

Copy the template and fill in your values:

```bash
cp api/.dev.vars.example api/.dev.vars
cp api/.env.example api/.env
```

In `api/.env`, set the same connection string as `DATABASE_URL`. `wrangler dev` needs it for Hyperdrive.

Edit `api/.dev.vars`:
```env
DATABASE_URL=postgresql://<user>:<password>@<host>/<database>?sslmode=require
AUTH_JWT_SECRET=any-random-string-32-chars-min
GOOGLE_OAUTH_CLIENT_ID=your-google-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-google-client-secret
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:4200/auth/callback/google
```

> [!NOTE]
> When creating your OAuth 2.0 Client ID in the [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure these settings:
> - **Application type**: Web application
> - **Authorized JavaScript origins**: `http://localhost:4200`, `https://cf-boilerplate-web-cl5.pages.dev`
> - **Authorized redirect URIs**: `https://boilerplate.otconnect.ir/api/v1/auth/google/callback`, `http://localhost:4200/auth/callback/google`

---

### 3. Push database schema to Neon

```bash
cd api
pnpm db:push
```

---

### 4. Run locally

In two terminals:

```bash
# Terminal 1 — API (http://localhost:8080)
cd api && pnpm dev

# Terminal 2 — Web (http://localhost:4200)
cd web && pnpm dev
```

---

### 5. Deploy to Cloudflare

#### Create Hyperdrive connection pool
```bash
cd api
npx wrangler hyperdrive create db-pool --connection-string="<YOUR_NEON_DATABASE_URL>"
# Copy the returned Hyperdrive ID into api/wrangler.jsonc under hyperdrive[0].id
```

#### Set production secrets
```bash
cd api
wrangler secret put DATABASE_URL --env production
wrangler secret put AUTH_JWT_SECRET --env production
wrangler secret put GOOGLE_OAUTH_CLIENT_ID --env production
wrangler secret put GOOGLE_OAUTH_CLIENT_SECRET --env production
```

#### Deploy API
```bash
cd api
pnpm deploy:prod
```

#### Deploy Web
```bash
cd web
pnpm deploy:prod
```

---

## Project Structure

```
cf-boilerplate/
├── api/                        # Cloudflare Worker (Express 5 on cloudflare:node + Neon PostgreSQL)
│   ├── src/
│   │   ├── app.ts              # Express app setup & error handling
│   │   ├── index.ts            # Worker entry point (httpServerHandler)
│   │   ├── env.ts              # Environment types & bindings
│   │   ├── auth/               # JWT, sessions, password hashing, OAuth
│   │   ├── db/                 # Drizzle PostgreSQL schema, client, migrations
│   │   ├── middleware/         # CORS, auth JWT verification
│   │   └── routes/             # health, auth, me
│   ├── wrangler.jsonc
│   ├── drizzle.config.ts
│   └── package.json
│
└── web/                        # React 19 + Vite + Tailwind v4 SPA → Cloudflare Pages
    ├── src/
    │   ├── components/         # ProtectedRoute, PublicRoute
    │   ├── context/            # AuthContext (state, tokens, refresh)
    │   ├── pages/              # Home, Login, Register, OAuthCallback
    │   ├── api.ts              # API client
    │   ├── config.ts           # Runtime configuration
    │   ├── types.ts            # Auth & User types
    │   ├── App.tsx             # Routing setup
    │   ├── main.tsx            # Root entry point
    │   └── index.css           # Tailwind v4 design tokens & theme
    ├── public/                 # _redirects (API proxy & SPA fallback), _headers, config.js
    ├── scripts/                # write-runtime-config.mjs
    ├── vite.config.ts          # Vite React + Tailwind plugin
    └── package.json
```

---

## Auth Flow

1. **Email/Password**: `POST /api/v1/auth/register` → `POST /api/v1/auth/login`
2. **Google OAuth**: `GET /api/v1/auth/google/start` → Google consent → exchange authorization code via `POST /api/v1/auth/oauth/exchange`.
3. Both flows return `{ accessToken, refreshToken, user }`. Access token is short-lived (15 min), refresh token is long-lived (30 days idle / 60 days absolute) with automatic rotation.

