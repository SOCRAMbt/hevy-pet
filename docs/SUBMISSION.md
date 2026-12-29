# Hevy Labs submission pack

- Rules: https://www.hevyapp.com/labs/rules/ (read 2026-12-29)
- Intake form: https://form.typeform.com/to/CEbSAyiA (questions read 2026-12-29)
- Deadline: 16 January 2027, 23:59 PST (07:59 UTC on 17 January). **Judged as submitted**: submit after the final deploy.
- Order: apply for review in the portal (docs/APP_REVIEW.md), then send the intake form.

## Intake form answers

| Question | Answer |
|---|---|
| Full name, email, Hevy username, country | yours |
| Are you 18 or older? | Yes, only if true |
| Entering as a team? | No |
| Discord username (optional) | yours, if any |
| Project name | HEVY PET |
| One-line pitch (max 100) | A gorilla stole your Hevy account: your real workouts, posted by him, your name crossed out. |
| App name in the Developer Portal | Hevy Pet |
| Public Client ID | 1ae6b35eb0bb5393a0a4b5e241f1c7ff |
| New or existed before Hevy Labs? | New project (confirm) |
| Built with | Claude and ChatGPT; Other: Canva AI (mascot art), HyperFrames (video) |
| Category | **Funniest idea** |
| Hevy user data is not used to train AI models | check |
| Where can judges try it | https://hevy-pet.onrender.com |
| Screenshots 1, 2, 3 | docs/screenshots/1-dashboard.png, 2-gorilla-report.png, 3-share-card.png |
| Demo video (optional, max 2 min) | https://cdn.jsdelivr.net/gh/SOCRAMbt/hevy-pet@main/docs/trailer/hevy-pet-video.mp4 (36 s) |
| Stores or processes user data? | Yes |
| Privacy policy URL | https://hevy-pet.onrender.com/privacy.html |
| Agree to Labs rules and Developer Terms | check, after reading both |
| I own this project or have rights to all code and assets | check, after confirming the mascot images are yours to use |
| Finished, judged as submitted | check |
| Showcase on Hevy's channels (optional) | your choice |
| Tag handles (optional), how you heard | yours |

### What does your project do, and who is it for?

For Hevy users who send gym screenshots to friends. Connect Hevy and a baby gorilla takes over your account in front of
you. Your recent workouts come back as a familiar feed posted by him: exercise pictures he photobombs, records he
claims, comments built from your own log and arguments you can start and export. A five-card Gorilla Report sums up your
last 90 days for stories, his profile charts your weeks, and after enough fighting he offers you a custody agreement.
Every factual line has a condition in code. English and Spanish, kg or lb.

How to test: open the link, press "Connect Hevy" (or "Try the demo" for invented data), watch or skip the takeover, tap
a reply under a post, open "Report" and "His profile". Reply five times to get the custody agreement. The free server
can take about a minute to wake up.

### How does your project use the Hevy API?

OAuth with read-workout and read-exercise. It only reads: workout count, workouts of roughly the last 90 days and
exercise templates (names, muscle groups, pictures). They are used to compute the facts behind the jokes and to draw the
user's own feed, report and profile. Tokens and data stay in server memory and are deleted on Disconnect. Nothing is
written to Hevy, combined across users or sent to an AI.
