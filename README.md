# HEVY PET

**Your workouts. His ego.** A very muscular baby gorilla reads your real Hevy log, takes credit for all of it,
and lets you export the roast as a poster.

Independent project. Not affiliated with, endorsed by or operated by Hevy.

**Try it:** https://hevy-pet.onrender.com (free instance: the first visit can take about a minute).

## Run it
Requires Node 22.9+. No runtime dependencies.

    npm install          # development tools only
    npm start            # http://localhost:3000

Without credentials the app offers a clearly labelled demo with synthetic data.

## Connect real Hevy data
Copy `.env.example` to `.env` and fill one of these. Both need Hevy Pro to create.

- **OAuth (for other people):** create an app at https://developers.hevy.com with scopes `read-workout` and
  `read-exercise` and redirect URI `http://localhost:3000/oauth/callback`. Set `HEVY_CLIENT_ID` and
  `HEVY_CLIENT_SECRET`. Works for up to 10 accounts until Hevy reviews the app.
- **Your own key (localhost only):** set `HEVY_API_KEY`.

Never commit `.env` or paste these values into a chat. Restart the server after editing it.

Disconnect from the dashboard footer; also revoke in Hevy settings, "Apps and AI plugins".

## Test
    npx playwright install chromium   # once
    npm test                          # lint, types, unit, integration, build, E2E

## Build and deploy
    npm run build && cd dist && npm start   # reads exported environment variables, not .env

`Dockerfile` builds the same output. In production set `NODE_ENV=production`, an https `APP_ORIGIN`,
and `TRUST_PROXY=1` behind a proxy that appends `X-Forwarded-For`. Health check: `GET /healthz`.
Run a single instance: sessions live in process memory.

### Free hosting (Render)
1. In Render, create a Blueprint from this repository; it reads `render.yaml`.
2. Set `APP_ORIGIN` to the service URL, plus `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET`.
3. In the Hevy developer portal add `<APP_ORIGIN>/oauth/callback` as a redirect URI.

## Documents
[Pitch](PITCH.md) · [Submission pack](docs/SUBMISSION.md) · [Demo guide](DEMO_GUIDE.md) · [Architecture](docs/TECHNICAL_ARCHITECTURE.md) ·
[API verification](docs/API_VERIFICATION.md) · [OAuth](docs/OAUTH_IMPLEMENTATION.md) ·
[Security](docs/SECURITY.md) · [Privacy](docs/PRIVACY.md) · [QA report](docs/QA_REPORT.md) ·
[Assets](docs/ASSETS.md) · [Skills and agents](docs/SKILLS_AND_AGENTS.md)
