# Internal contract (first build, historical)

Kept as a record of the first build. File ownership, UI test ids and the API shape have grown since (feed, report, weeks,
muscles, custody); the code and tests are the current reference.

Node >=22, ESM, plain JavaScript with JSDoc, ZERO runtime dependencies. Do not edit package.json,
tsconfig.json, eslint.config.js or files owned by another agent.

## Ownership
- Backend agent: src/server/**, src/core/analyze.js, src/core/demo-data.js, test/unit/analyze*.test.js,
  test/integration/**, test/mock-hevy.js
- Creative/frontend agent: src/core/humor.js, src/core/jokes.js, public/** (not public/mascot images),
  test/unit/humor*.test.js

## Hevy facts (verified 2026-12-28; schema snapshot kept locally)
- Authorize: https://hevy.com/oauth/authorize?client_id&redirect_uri&state  (no scope parameter, no PKCE documented)
  Denial returns error=access_denied. Code is single use, 10 min.
- Token: POST https://hevy.com/api/token, form fields grant_type=authorization_code|refresh_token, code|refresh_token,
  client_id, client_secret. Response access_token, token_type, expires_in (3600), refresh_token, user_id, username,
  profile_pic (user fields not returned on refresh).
- Refresh tokens are single use: serialize refreshes per session, store the new token before using the access token.
- API https://api.hevyapp.com : Authorization: Bearer (OAuth) or api-key header (personal).
  GET /v1/workouts?page&pageSize<=10 -> {page,page_count,workouts[]}. GET /v1/workouts/count -> {workout_count}.
  GET /v1/exercise_templates?page&pageSize<=100 -> {page,page_count,exercise_templates[]}. Ordering of workouts is NOT documented.
- Scopes needed: read-workout, read-exercise. Never call non-GET API endpoints.
- 1000 requests / 5 min per IP; 429 has empty body and no Retry-After.
- Set types: normal, warmup, dropset, failure. Set fields weight_kg, reps, distance_meters, duration_seconds, rpe are nullable.
- No documented revocation endpoint; users revoke in Hevy settings "Apps and AI plugins".

## src/core/analyze.js
`analyze({ workouts, templates, coverage, now, timeZone }) -> Metrics` (pure; workouts/templates are raw API objects;
invalid entries are skipped, never invented). coverage = { complete:boolean, totalOnAccount:number|null }.
Window = last 90 days. Eligible set = type normal|dropset|failure (warmup and unknown types excluded; counted apart).
Metrics:
{ windowDays:90, coverage:{complete, workoutsRead, totalOnAccount},
  confidence:'none'|'low'|'normal'   // none: 0 workouts in window; low: 1-2
  workouts, sets, warmupSets, failureSets, dropSets, unknownTypeSets, reps, volumeKg|null (excludes assisted bodyweight),
  distinctExercises, onceOnlyExercises, customExercises,
  topExercise:{title,sessions,sets}|null,
  topTitle:{title,count}|null, distinctTitles, defaultTitleCount (e.g. "Morning workout"),
  topWeekday:{day:0-6 (0=Sunday), count}|null, earlyCount (start <07:00), lateCount (start >=22:00),
  medianDurationMin|null, longestDurationMin|null (only 5..360 min durations count), durationSamples,
  weeksActive, longestWeekStreak, supersetWorkouts, rpeSets, notedExercises, describedWorkouts,
  muscleSets:{[group]:n}, unclassifiedSets,
  state:'empty'|'new'|'ready'  // empty: account has no workouts; new: low history }
When coverage.complete is false, downstream copy must say "in the workouts I read", never totals for the account.

## src/core/humor.js
`pickRoasts(metrics, { lang:'en'|'es', seen:string[] }) -> Roast[]` ordered by priority, unseen first, never empty
(fallback jokes that claim nothing). Roast = { id, lang, category, text, evidence:string, metric:{label,value}|null,
mood:'smug'|'proud'|'shocked'|'confused'|'celebrating'|'flex'|'point' }. Joke definitions live in jokes.js with
{id, category, mood, priority, minConfidence, when(m), values(m), en:{text,evidence,label}, es:{...}}.
Mascot images: /mascot/{smug,proud,shocked,confused,celebrating,flex}.webp ; "point" uses smug.webp (the source pose
points at the viewer). Also /mascot/avatar.png, /mascot/icon-180.png.

## HTTP API (same origin, JSON)
GET  /api/status -> { connected, mode:'oauth'|'demo'|'key'|null, username|null, oauthConfigured, keyModeAvailable, csrf }
GET  /oauth/start   -> 302 to Hevy (503 JSON {error:'oauth_not_configured'} without credentials)
GET  /oauth/callback -> 302 to /?connected=1 or /?error=access_denied|invalid_state|exchange_failed
POST /api/demo      body {scenario?:'regular'|'new'|'empty'}  -> {ok:true}   (header x-csrf-token required on every POST)
POST /api/key       -> connect using the server's HEVY_API_KEY (localhost only, non-production)
GET  /api/roasts?lang=en|es&tz=Area/City&seen=id1,id2 -> { mode, metrics, roasts: Roast[] (max 12) }
     errors: {error:'not_connected'|'reauthorize'|'rate_limited'|'hevy_unavailable'|'bad_response'} with 401/401/429/502/502
POST /api/disconnect -> {ok:true}  (drops tokens and cached data, clears cookie)
GET  /healthz -> {ok:true}
Server serves public/ statically with a strict CSP (default-src 'self'; no inline script or style attributes).
`src/server/app.js` exports `createApp(config) -> http.Server`; `src/server/main.js` reads env and listens.
Server imports humor.js as `import { pickRoasts } from '../core/humor.js'`.
Upstream base URLs overridable only outside production: HEVY_AUTHORIZE_URL, HEVY_TOKEN_URL, HEVY_API_URL.
test/mock-hevy.js exports `startMockHevy(opts) -> {url, close}` implementing authorize/token/API for tests and e2e.

## UI ids used by e2e tests (frontend must provide)
data-testid: connect, demo, key-connect, dashboard, mascot (img, attribute data-mood), roast-text, evidence,
next-roast, share-open, share-canvas, share-download, disconnect, privacy-link, lang-toggle, error, empty, loading,
demo-badge.

## Amendments after review
- Metrics also has allDistinctExercises (warm-up-only included) and longSessionsDropped.
- Browser requests to /oauth/* that fail redirect to /?error=oauth_not_configured|too_many_requests|rate_limited
  (JSON 503 only for Accept: application/json). Our per-IP limiter returns error too_many_requests.
