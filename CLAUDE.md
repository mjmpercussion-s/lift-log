# Notes for every Claude Code chat on this repo

- Plain HTML and JavaScript, no build step. `index.html` (layout and styles), `app.js` (everything else), `exercises.js` (exercise library), `sw.js` (works offline), `sheet/Code.gs` (Google Sheet backup script).
- This repo is public. Never commit workout data, sheet links or private codes.
- Data lives in localStorage: `liftlog.data` (everything saved) and `liftlog.active` (workout in progress). `clean()` must accept data from every older version.
- Weights are stored in pounds and distances in miles, and converted only for display and typing. Lifting weight, distance and body weight each have their own unit setting (`unit`, `dist`, `bunit`): never group them.
- Run `node tools/test.js` and `node tools/test-big.js` before every push (they can run at the same time). They play through the app on a phone-size screen.
- When a listed file is added, add it to FILES in `sw.js`.
- Primary layout is a narrow phone screen; wide (unfolded) screens get two columns. History and Exercises show their list on the left and the tapped item on the right (`paired()`, `duo()`, `openIn()`).

- The live workout has two layouts: the big view (`bigCard`, `mini`, the default) and the table view (`exCard`). Keep it distinct from Hevy: the big view leads.
- RPE coaching is in `goal()` and `tip()`. Exercises whose note says "progress gradually" or "add reps before load" only ever get rep suggestions, never more weight.
- Looks (background, highlight color, font) are CSS variables set by `dress()`. Never hard-code a color in a screen. Light and dark mode: `set.mode` is auto (follow the phone, the default), light or dark. Every color scheme needs both a dark background (`BGS`) and a light one (`BGL`); `tools/test-big.js` checks that all of them are readable.
- Branding (owner's decision): keep this app fairly plain, with no big theme of its own (no lumberjack or wooden log theme), so it never clashes with Iron Path. Iron Path's own name and theme may still change, so don't build either into this app. 
- Working name: "Dear Deadlift", like "Dear Diary" (an app called Deadlift Diaries exists). On the back burner by the owner's choice: the name needs to make a bit more sense, and it may end up a bigger change. Bring it up again before building more on the name (more "Dear Deadlift" wording, the Android app, publishing). In the app say "training log", not "diary". The repo, web address and storage keys keep the old "lift-log" name on purpose: changing them would break the owner's link or lose data.
- Notebook and pencil touches are a gentle nudge only: the home title, icon, finished-workout page, and an optional Notebook look. Never on the live workout screen by default, and never where it hurts reading.
- Iron Path in this app (owner's decisions, not built yet): the app and its name must stand alone as a plain workout tracker. By default the workout summary shows one small "here's what you would have earned in Iron Path" card, never pop-ups or anything during a workout. A Settings switch turns off every mention of Iron Path, and the card itself offers a way to hide it for good.
- Iron Path (same owner, repo Iron-path) is a fitness quest game. The owner sees the link between the two apps as one of the biggest things that makes this one unique: real workouts here power the hero there. Likely two linked apps, not decided yet. This app must still work well and look distinct for people who never open the game. Scope (owner's rule): chats on this repo cover logging and what this app passes to Iron Path. Game design and changes to Iron Path (points, rest days, heroes) belong in the Iron Path chat.

## Owner's rule: an alternative to Hevy, not a copy
- People should choose between the two apps by preference, because this one works differently, not because it is the same thing cheaper.
- Never copy Hevy's code, artwork, wording or screen layouts.
- But don't be different for its own sake. If a change makes logging slower or leaves the owner wishing it worked like Hevy, undo it.
- Keep what the owner likes: saved routines, numbers filled in from presets or last time, easy RPE, a rest timer per exercise, and mid-workout swaps with "update routine" or "keep original".
- For each new feature, ask: does it help someone decide what to do next, or fit the workout to their day? That is this app's direction.

## Next
1. Fixes from real workouts.
2. Android app (same code wrapped), so the rest timer goes off with the phone locked. `ring()` and `startRest()` in `app.js` are the places to connect it. A wrapped app has separate storage, so move data over with Export backup and Restore.
