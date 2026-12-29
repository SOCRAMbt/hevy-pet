# Skills and agents

## Skills used
| Skill | Source | Purpose | Installed now | Used for |
|---|---|---|---|---|
| ai-office:run 5.3.0 | github.com/SOCRAMbt/AI-OFFICE (plugin) | agent limit + test gate | already installed | orchestration (--maxagents 3) |
| agency-agent-creator | local `~/.claude/skills` | 10-section specialist definitions | already installed | agent briefs |
| find-skills | local `~/.claude/skills` | skill discovery | already installed | searches below |
| superpowers:using-superpowers | plugin | skill discipline | already installed | session |

The mission text names `/agency-agents-creator`; the installed skill is `agency-agent-creator`.

## Registry searches (`npx skills find`, 2026-12-28)
- "oauth security", "playwright e2e": candidates such as currents-dev/playwright-best-practices and
  better-auth security. Not installed: generic guidance; better-auth targets a library this project does not use.
- "humor copywriting": no results. "character illustration": Blender/CSS skills, not applicable.
No third-party skill was installed.

## Agents (max 3 concurrent, enforced by AI-OFFICE hooks)
| Role | Agent type | Owns |
|---|---|---|
| Hevy Integration Engineer | Backend Architect | server, analysis, demo data, integration tests |
| Creative Director & Frontend | Frontend Developer | humor, UI, share card |
| Red team / QA | independent reviewer | read-only review |
| Orchestrator | main session | research, artwork, contract, E2E, build, docs, browser QA |

## Image generation
Canva AI image generation (connector), using the approved reference. Background removal: local `rembg`
(isnet-general-use) because Canva's remover needs a paid plan.
