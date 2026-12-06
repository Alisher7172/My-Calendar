# Grid — Habits & Tasks

A minimal, dark, single-page tracker with a GitHub-contribution-style grid.
Data lives in LocalStorage only. Export/Import via JSON.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this folder to a new GitHub repo.
2. Go to https://vercel.com/new, pick the repo, and click **Deploy**.
   Vercel auto-detects Next.js — no settings needed.
3. Your app will be live at `your-project.vercel.app`.

Alternatively, with the Vercel CLI:

```bash
npm i -g vercel
vercel
```

## Notes

- Data is per-browser (LocalStorage). Use Settings → Export JSON to back it up.
- Framework: Next.js 14 (App Router) + Tailwind CSS.
