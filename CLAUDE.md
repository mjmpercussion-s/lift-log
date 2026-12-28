# Notes for every Claude Code chat on this repo

- Plain HTML and JavaScript, no build step. `index.html` (layout and styles), `app.js` (everything else), `exercises.js` (exercise library), `sw.js` (works offline), `sheet/Code.gs` (Google Sheet backup script).
- This repo is public. Never commit workout data, sheet links or private codes.
- Data lives in localStorage: `liftlog.data` (everything saved) and `liftlog.active` (workout in progress). `clean()` must accept data from every older version.
- Weights are stored in pounds and distances in miles, and converted only for display and typing.
- Run `node tools/test.js` before every push. It plays through the app on a phone-size screen.
- When a listed file is added, add it to FILES in `sw.js`.
- Primary layout is a narrow phone screen; wide (unfolded) screens get two columns.

## Next
1. Fixes from real workouts.
2. Android app (same code wrapped), so the rest timer goes off with the phone locked. `ring()` and `startRest()` in `app.js` are the places to connect it. A wrapped app has separate storage, so move data over with Export backup and Restore.
