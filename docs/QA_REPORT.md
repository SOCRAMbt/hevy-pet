# QA report (2026-12-28)

Snapshot of the first build. It predates the gorilla takeover redesign, the feed, the report and the profile.

| Check | Result |
|---|---|
| ESLint, tsc checkJs | VERIFIED clean |
| Unit / integration (node:test) | VERIFIED, see docs/evidence/npm-test.log |
| Production build | VERIFIED |
| E2E (Playwright, desktop and Pixel 7 emulation, mock Hevy) | VERIFIED |
| Browser review in Chrome (landing, demo dashboard, poster, console) | VERIFIED, no console errors seen |
| Independent red team | first pass rejected (3 high, 7 medium); re-review approved; its minor items fixed afterwards without a third review |
| Real Hevy OAuth and data (localhost:3210, one account) | VERIFIED: consent, code exchange, dashboard, roasts, poster preview, disconnect, denial, reconnect; no console errors seen |
| Live deployment (https://hevy-pet.onrender.com): consent, callback, dashboard, poster preview, health, security headers | VERIFIED |
| Real token refresh (after 1 h), PNG export of a real poster, figures cross-checked against the Hevy app | NOT DONE |
| Docker image | NOT DONE (never built) |
| Real phones, Safari, native share, screen reader, contrast tool | NOT DONE |
| Spanish copy read by a second person | NOT DONE |

## Red team findings fixed
Veteran called new; false "no group has more"; refresh outage logged users out; warm-up-only exercises ignored;
volume rounding and wording; longest-session claim; demo sessions evicting real users; retention period;
language toggle changing the joke; misleading error copy; poster missing its time window.

## Found by the orchestrator
Hero mascot cropped on short desktop viewports (fixed).

Real data showed Spanish factory titles being treated as names chosen by the user (fixed, with a unit test).

## Known limits
Single instance, memory only. No revocation endpoint at Hevy. Workout order undocumented, so partial reads are
labelled. Default workout titles are matched in English and Spanish; of the Spanish forms only "Entrenamiento nocturno" was seen on a real account. Visual style of the approved art is a 3D-like
render; the fanzine style lives in the interface.

## AI-OFFICE gate
The run was launched from the parent folder of this project, so the hook's gate runs that folder's `npm test` (AI-OFFICE's own
package.json, without turbo.json). It fails for that reason and does not test this project. It was not altered.
The project's own gate is `npm test` here: exit 0 on 2026-12-28, log in `docs/evidence/npm-test.log`.
