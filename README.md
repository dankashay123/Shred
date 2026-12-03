# Shred

A personal iPhone workout tracker for a 6-week cardio-acceleration training plan.

- **Live workout mode**: log a set, and a cardio timer starts on its own and replaces your rest. It picks the move, shows a countdown ring, and plays 3-2-1 beeps.
- **Rest-pause dropsets** in weeks 4–6: guided through failure, a 20 s run in place, failure again, then a 20–30% drop with the weight worked out for you.
- **Weight suggestions** when the rep range changes (9–11 → 6–8 → 2–5, 12–15 → 16–20 → 21–30), based on an estimated max from your last session.
- **No fixed rest days**: workouts go in order, and you rest when you want.
- **Offline, data stays on the phone**: IndexedDB with persistent storage requested, plus one-tap backup and restore through iCloud Drive / Files.

## Install on iPhone

1. Open the GitHub Pages URL in **Safari**.
2. Tap Share → **Add to Home Screen**.
3. Open it from the Home Screen icon. Installed web apps aren't subject to Safari's 7-day storage cleanup.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # program data + logic tests
npm run build   # production build in dist/
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`. In the repo settings, set Pages → Source to **GitHub Actions** once.
