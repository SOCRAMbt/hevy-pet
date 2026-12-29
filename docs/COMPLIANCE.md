# Compliance check

Checked 2026-12-29 against the live [competition rules](https://www.hevyapp.com/labs/rules/), the
[Developer Terms](https://developers.hevy.com/terms), the intake form and the repository at `ae5cac3`.
Status: **MET**, **PARTLY**, **USER** (only the entrant can do or confirm it). This is an engineering check, not legal advice.

## Competition rules

| § | Requirement | Status | Evidence |
|---|---|---|---|
| 01 | Entrant 18 or older, valid Hevy account | USER | declare in the intake form |
| 01 | One main category per project | MET | Funniest idea, docs/SUBMISSION.md |
| 01 | Not a Hevy employee or organiser; able to receive an international transfer | USER | |
| 02 | OAuth app built on the Hevy API | MET | src/server/app.js:113; live /oauth/start redirects to hevy.com |
| 02 | Apply for review in the portal | USER | docs/APP_REVIEW.md (1 of 10 test accounts used) |
| 02 | Send the official form by 16 January 2027 23:59 PST | USER | docs/SUBMISSION.md |
| 05 | Working link, testing instructions | MET | https://hevy-pet.onrender.com (/healthz 200); free plan sleeps (render.yaml:6) |
| 05 | Judges can test with their own accounts | PARTLY | works up to 10 connected accounts until review is approved |
| 05 | Three screenshots (form) | MET | docs/screenshots/ (invented data); retake after the final UI |
| 05 | No keys, secrets or tokens in the submission | MET | history scan below |
| 06 | Rights to third-party code and assets | USER | no runtime dependencies; font OFL (public/fonts/OFL.txt); mascot is AI art (docs/ASSETS.md): confirm the source image is yours and check Canva's AI terms |
| 08 | Funniest idea: works, built on real data, shared and returned to | MET | judged by Hevy |
| 09 | No artificial connections | MET | nothing in the code creates connections |
| 10 | Features not misrepresented | MET | screenshots, trailer and docs regenerated after the last change |
| 10 | No unauthorised data sharing, API bypass or AI training | MET | src/server/hevy.js:2,76 (GET only); no AI at run time |

## Developer Terms

| § | Requirement | Status | Evidence / gap |
|---|---|---|---|
| 3 | Secrets out of client code, repository and logs | MET | .gitignore; src/server/app.js:241 (no query strings in logs) |
| 4 | Hevy Pro to create an app | MET | waived by competition rules §01 during the competition |
| 4 | Approval before offering to other users | USER | pre-approval limit is 10 accounts |
| 4 | Description reflects how it works; material changes resubmitted | USER | re-read docs/APP_REVIEW.md before pasting |
| 5 | Each user sees only their own data | MET | per-session cache, src/server/hevy.js:185 |
| 5 | Sharing declared and authorised by the user | PARTLY | images are made only on user action; send the declaration in docs/APP_REVIEW.md |
| 6 | No replacement tracker, ads, sale, cross-user statistics or AI training; not presented as Hevy's | MET | public/privacy.html:42; public/index.html:189; public/share.js:123-134 |
| 7 | Before connecting: identify the app, purpose, permissions and recipients | PARTLY | public/index.html:58 gives purpose and read-only, not the data read or "no one else receives it"; Hevy's consent screen lists permissions |
| 7 | Only essential permissions | MET | read-workout, read-exercise |
| 7 | Users 16+ | MET | public/privacy.html:48 (stated, not verified) |
| 8 | Accessible privacy notice, lawful basis, rights requests | PARTLY | public/privacy.html:45; contact is a public issue tracker and the controller is not named: add a private email and a name |
| 8 | Providers bound in writing | USER | Render hosts the app: check its data processing agreement |
| 9 | Delete on disconnect; keep only as long as needed | MET | src/server/app.js:168, src/server/sessions.js:8,32; 5 min cache, 2 h idle, 24 h max |
| 10 | Protect data in transit; logs without credentials; report incidents | MET | HTTPS with HSTS; docs/SECURITY.md |
| 11 | Hevy name only as a clear independent companion; no Hevy logo in the app logo | MET | gorilla icon (public/index.html:21); disclaimers. Keep them, and add no Hevy marks while making the UI look closer to Hevy |

## Repository

| Check | Result |
|---|---|
| Secrets in history (all refs, pattern scan) | none found; the one UUID is a test constant (test files) |
| `.env` | never committed; ignored by git and Docker |
| Personal data | commit emails are GitHub noreply; no real workout data found in tracked text; screenshots show demo data |
| LICENSE | none. Not required by the rules; without it others may read but not reuse the code. Owner's decision |
| Large files | largest: demo.gif 3.3 MB, source art 1.8 MB. Acceptable |
| GitHub page | description set; website field and topics empty (add the live link) |
| Docs freshness | demo guide, screenshots and test log regenerated |
| Trailer | re-recorded with the Connect button visible |

## Still open for the entrant

1. Apply for review, then email the sharing declaration (docs/APP_REVIEW.md).
2. Send the intake form (docs/SUBMISSION.md) after the final deploy.
3. Confirm age, rights to the mascot images and Canva's terms.
4. Decide on a private privacy contact and on a license.
