# Notes for every Claude Code chat on this repo

- Plain HTML and JavaScript, no build step. `index.html` (layout and styles), `app.js` (everything else), `exercises.js` (exercise library), `sw.js` (works offline), `sheet/Code.gs` (Google Sheet backup script).
- This repo is public. Never commit workout data, sheet links or private codes.
- Data lives in localStorage: `liftlog.data` (everything saved) and `liftlog.active` (workout in progress). `clean()` must accept data from every older version.
- Weights are stored in pounds and distances in miles, and converted only for display and typing.
- Run `node tools/test.js` and `node tools/test-big.js` before every push (they can run at the same time). They play through the app on a phone-size screen.
- When a listed file is added, add it to FILES in `sw.js`.
- Primary layout is a narrow phone screen; wide (unfolded) screens get two columns.

- The live workout has two layouts: the big view (`bigCard`, `mini`, the default) and the table view (`exCard`). Keep it distinct from Hevy: the big view leads.
- RPE coaching is in `goal()` and `tip()`. Exercises whose note says "progress gradually" or "add reps before load" only ever get rep suggestions, never more weight.
- Looks (background, highlight color, font) are CSS variables set by `dress()`. Never hard-code a color in a screen.
- Branding (owner's decision): keep this app fairly plain, with no big theme of its own (no lumberjack or wooden log theme), so it never clashes with Iron Path. Iron Path's own name and theme may still change, so don't build either into this app. Current favorite name, not final: "Dear Deadlift", like "Dear Diary", a workout diary.
- "Lift Log" is a placeholder name; the owner is choosing a new one. Don't rename the storage keys when it changes.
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
