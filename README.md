# TripTailor (Frontend + Backend Proxy)

This project now includes:
- Static frontend (`index.html`, `app.js`, `styles.css`)
- Serverless backend proxies in `/api` for:
  - Duffel live flights + stays: `/api/plan`
  - OpenWeather: `/api/weather`
  - FX conversion with fallback providers: `/api/fx`

## Why this matters
- API keys are no longer exposed in browser code.
- Currency conversion is more resilient (multiple providers + static fallback).

## Local run (with backend)
Use Vercel local dev so `/api/*` routes work:

```bash
npx vercel dev
```

Then open the local URL shown by Vercel (usually `http://localhost:3000`).

## Environment variables
Set these in Vercel project settings (or local `.env.local` for `vercel dev`):

- `DUFFEL_ACCESS_TOKEN`
- `OPENWEATHER_API_KEY`
- Optional: `DUFFEL_API_BASE_URL` (defaults to `https://api.duffel.com`)
- Optional: `DUFFEL_VERSION` (defaults to `v2`)

## Deploy (Vercel)
1. Push this folder to GitHub.
2. Create a new Vercel project from that repo.
3. Add `DUFFEL_ACCESS_TOKEN` and `OPENWEATHER_API_KEY` in Project Settings -> Environment Variables.
4. Deploy.
5. Share the Vercel URL with teammates and on LinkedIn.

## Notes
- If you open `index.html` directly or run only a static server, `/api/*` endpoints are unavailable.
- For production-grade usage, add rate limiting and basic auth/session checks on the API routes.
