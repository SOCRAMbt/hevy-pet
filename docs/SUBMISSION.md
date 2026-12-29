# Hevy Labs submission pack

Rules: https://www.hevyapp.com/labs/rules/ . Deadline: 16 January 2027, 23:59 PST (07:59 UTC on 17 January).
The intake form (reportedly a Typeform) has not been seen; adjust these answers to its fields.

- **Project:** HEVY PET
- **Main award category:** Funniest Idea
- **One line:** Your workouts. His ego. A muscular baby gorilla reads your real Hevy log and takes credit for all of it.
- **Live link:** https://hevy-pet.onrender.com
- **Repository:** https://github.com/SOCRAMbt/hevy-pet
- **Screenshots:** docs/screenshots/ (three, synthetic demo data). **Trailer:** docs/trailer/hevy-pet-trailer.mp4

## Description
Connect Hevy and a very confident gorilla goes through your last 90 days: what you repeat, what you never rename,
how long you stay. Every factual roast has a data condition and prints its receipt, so nothing is made up. Turn any
roast into a poster and share it if you choose. English and Spanish. Not a coach and not another tracker.

## How to test
1. Open the live link and press "Connect Hevy"; approve the read-only access.
2. Read the roast and its receipt; press "Another one".
3. Press "Make a poster" and download the PNG.
4. "Disconnect" is in the footer. Without an account, "Try the demo" uses synthetic data.

The server may take about a minute to wake up on the first visit.

## Permissions, data and privacy
- Scopes: read-workout, read-exercise. No write scope.
- Workouts and tokens stay in server memory only; disconnect deletes them. Policy: /privacy.html
- No AI receives Hevy data at run time. No analytics, no cross-user statistics, no training.
- Sharing (declare for Developer Terms section 5): a user can export a poster image with one roast and one number
  from their own log and share it themselves. Nothing is published by the app.
- Built with AI-assisted tools (allowed by the rules). Mascot art generated with Canva.
