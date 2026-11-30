# inntown-web

Next.js 15 static site (Cloudflare Pages) with two apps on the same inntown-api:

- **Hotel web app** (`/login`, `/register`, `/orders`, `/menu`, `/history`, `/earnings`, `/reviews`, `/commission`, `/settings`, `/help`)
- **InnTown Ops** (`/ops/login`, `/ops`, `/ops/orders`, `/ops/hotels`, `/ops/partners`, `/ops/customers`, `/ops/audit`)

## Run

```bash
# 1. API with demo data (see ../inntown-api/README.md)
cd ../inntown-api && go run ./cmd/api -seed
# 2. Web
cd ../inntown-web && npm install && npm run dev     # http://localhost:3000
```

`NEXT_PUBLIC_API_URL` defaults to `http://localhost:8090`. Copy `.env.example` to `.env.local` (git-ignored) for settings.

**Map (Google).** The hotel location map uses the Maps JavaScript API with its own browser key in
`NEXT_PUBLIC_GOOGLE_MAPS_KEY` (`.env.local`, or Vercel env settings). Browser keys are visible in the page by design,
so restrict it in Google Cloud: HTTP referrers (`http://localhost:3000/*` and the site domains only) and API
restriction Maps JavaScript API only. Without it the map box says it is not set up; "Use my location" still works.

 In dev the sign-in page shows the code (`123456`).
Hotel demo: `9876543210`. Ops demo: `9000000001`. "Simulate new order" (dev builds only) places a test order.

**Security headers (`vercel.json`).** Vercel sends a Content-Security-Policy whose `connect-src` names the API
(`https://inntown-api-production.up.railway.app`). When the API moves (production, a custom domain), change that
origin in `vercel.json` in the same deploy, or every API call and live stream is blocked. `npm run dev` does not
use these headers.

## Layout

```
app/(hotel)/        hotel pages behind the hotel sign-in guard
app/ops/(staff)/    ops pages behind the ops sign-in guard
components/         Shell, SignIn, OrderDetail, ui (Modal, Switch, Tabs, OtpInput, tags), Icon
lib/api.ts          typed client, token storage, SSE stream helper
lib/store.tsx       session, hotel, live orders (SSE + 20 s poll), notifications, sound, toasts
lib/content.ts      static copy (FAQ, reasons)
app/globals.css     tokens from inntown-mobile/design/tokens.json (light + dark)
```
