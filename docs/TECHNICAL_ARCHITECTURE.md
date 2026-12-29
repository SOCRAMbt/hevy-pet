# Architecture
Node 22, ESM, no runtime dependencies, vanilla HTML/CSS/JS.

    browser (public/) -> src/server -> Hevy API (GET only)
                              |-> src/core/analyze.js  raw workouts -> metrics
                              |-> src/core/humor.js    metrics -> roasts (jokes.js)
                              |-> src/core/feed.js     workouts -> his posts (feed-lines.js)
                              |-> src/core/takeover.js metrics -> report, weeks, muscles, custody

- `src/server`: routing, sessions, OAuth, Hevy client, static files, security.
- `src/core`: pure functions plus synthetic demo data; raw API data stays separate from metrics.
- `public`: UI, i18n, canvas poster (`share.js`), privacy page, mascot images.

## Definitions
- Window: the last 90 local calendar days in the browser's time zone.
- Eligible (working) set: type normal, dropset or failure. Warm-up and unknown types are counted apart.
- Volume: weight x reps over working sets, excluding assisted bodyweight exercises.
- Duration: 5 to 360 minutes counted; longer ones are only counted, to suppress longest-session jokes.
- Coverage: complete only if every page was read, or the order was newest-first past the window start.
  Otherwise jokes say "in the workouts I read".
- Unclassified exercises stay unclassified.

Full interface: docs/CONTRACT.md.
