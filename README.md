# Before11

A personal planner for getting everything done before 11 PM. Jot down homework, exams, and tasks, then drag them onto a calendar to plan when you'll do them.

It runs in the browser at **https://purple-spider513.github.io/Before11/**, so it works on the home computer and the school Chromebook, and the two stay in sync.

The calendar also has a time log: the left border of today, colored down to the current time. Click a half hour on it and write what you actually did. The Day view shows it for past days too, with the notes written out beside the plan. Nothing has to be filled in. The clock button in the header hides the log or turns on a reminder every 30 minutes, which is off by default and only works while the app is open.

The log syncs through its own table. On an existing project, run `supabase/time_entries.sql` once in the Supabase SQL editor; until then entries stay on the computer they were typed on.

## Linux app

`desktop/` wraps the same web app in an Electron window, so it has the same features, account and data, and UI changes reach it without extra work. It is built for Fedora (`.rpm`), plus an AppImage that runs on other distros.

To get it, download the `.rpm` from the latest [release](https://github.com/purple-spider513/Before11/releases/latest) and run:

```bash
sudo dnf install ./Before11-*.rpm
```

That is the only time you need to download it:

- **Changes to the website** reach the app when you reopen it. The app downloads the live site at start and keeps a copy, so it still opens offline.
- **Changes to the app itself** (the window or tracking) arrive with Fedora's normal updates. Installing adds `/etc/yum.repos.d/before11.repo`, which points at `/rpm/` on the website. Those packages are not signed, so they are trusted as far as this GitHub repository is.

The window has no separate title bar: the app's header holds the minimize, maximize and close buttons, and dragging it moves the window.

To build it yourself (needs `rpm-build` for the `.rpm`):

```bash
npm install
cd desktop && npm install
npm start          # run it
npm run dist       # build into desktop/release/
```

It can also track what you use and draw it as a green and red strip beside the plan. See [desktop/tracker](desktop/tracker/README.md).

## Run it locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5199/before11/. Add `?demo` to the URL to load sample data without signing in. Nothing in demo mode is saved or synced, and demo mode is not in the published site.

```bash
npm test          # unit tests (vitest)
npm run build     # typecheck + production build into dist/
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds, and publishes to GitHub Pages.

## How it works

- **React 19 + Vite + zustand.** State lives in `src/store/`, and the pure planning logic (dates, list grouping, overlap layout, the 11 PM countdown) is in `src/model/`.
- **Supabase** stores the data (`courses`, `work_items`, `sessions`, `time_entries`, `profiles`) for one signed-in account. Row-level security limits every table to its owner. The schema is in `supabase/schema.sql`.
- **Offline first.** Every change is applied on screen immediately, cached in `localStorage`, and queued in an outbox (`src/supabase/outbox.ts`) that syncs in the background. If the server rejects one change, the rest still sync, and the header shows "Not syncing" with the error code.
- **Live updates** come through Supabase Realtime. If Realtime can't connect, the app falls back to refetching every 10 seconds.
- **`#probe`** (e.g. `/Before11/#probe`) is a small connection test page for checking sign-in, writes, and Realtime on a new network.

## Supabase setup (only for a fresh project)

1. Create a Supabase project and paste its Project URL and publishable (anon) key into `src/config/supabase-config.ts`. These are public; never put a `service_role` or secret key there.
2. Under Authentication, keep Email sign-in on, add the one user, then turn off new sign-ups.
3. Add the Site URL `https://purple-spider513.github.io/Before11/` and the redirect URL `http://127.0.0.1:5199/before11/`.
4. Run `supabase/schema.sql`, then `supabase/time_entries.sql`, in the SQL editor.

Free Supabase projects pause after about a week of inactivity. If the app suddenly can't reach the server, open the project in the dashboard and click Restore.
