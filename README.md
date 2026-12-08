# Logbook

Private daily log, week plan and idea bank, for one owner. Next.js on Vercel, Supabase for database, login and file storage.

## What it does

- **Week** (`/week`): outcomes for GarudX plus two named areas, a day × slot plan, "not this week", and the Saturday review with numbers worked out from the log.
- **Today** (`/today`, `/day/YYYY-MM-DD`): Top 1, sleep, energy, the five fixed slots, capture, notes, handwriting, files and shutdown. Each slot row holds both the plan (from the week grid) and the log (did, how/proof with M/S/L/A, next), so nothing is written twice.
- **Ideas** (`/ideas`): one page per idea, with typed fields, stylus sketch pages and image/PDF uploads.
- **History** (`/history`): month calendar. **Search** (`/search`): full-text over all typed text.
- **Settings**: spare authenticator, sign out everywhere, JSON backup download.

Slots are fixed in `src/lib/types.ts` (`SLOTS`). Change the times there.

## Security model

All data access goes straight from the browser to Supabase. Protection lives in the database, not in the app:

- Only one account can exist, and only for the owner's email (trigger `private.only_owner_signup`).
- Every table has row level security: a row is visible only to its owner, **and** a restrictive policy requires `aal2`, so a session that has not passed 2FA sees nothing and can write nothing.
- The anonymous key has no table access. `search_all` runs as the caller, so RLS still applies.
- Files go to a private bucket under `<user id>/…`, with the same 2FA rule; images are shown with one-hour signed URLs.
- `public.heartbeat()` is the only function anonymous callers can run. It updates one timestamp and returns it.

Tested 2026-12-08 by switching roles inside the database (anonymous, owner without 2FA, owner with 2FA, another user): every unauthorised read and write was refused.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the two values
npm run dev
```

## Deploy

Vercel project linked to this repo. Environment variables:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the project's publishable key (`sb_publishable_…`) |
| `CRON_SECRET` | any long random string; protects `/api/heartbeat` |

`vercel.json` runs `/api/heartbeat` once a day so the free Supabase project is never paused for inactivity.

In Supabase → Authentication → URL Configuration, set **Site URL** to the deployed URL so confirmation and password-reset emails link back to the app.

## Database changes

The schema is in `supabase/migrations/`. Apply new migrations in order.

## Recovery

- Lost authenticator: add a spare in Settings ahead of time. If both are lost, delete the factor in Supabase (Authentication → Users → your user → MFA factors) and enrol again.
- Backups: Settings → Download backup, weekly.
