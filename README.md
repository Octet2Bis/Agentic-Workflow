# Harness Agentic Workflow

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-lightgrey)](LICENSE)

**AI agents that check their work before a person sees it.**
Built on [Archon](https://github.com/coleam00/Archon). Every task is a *block*: an agent writes, code checks the result in a loop, a judge with a fresh context decides, and only then does a person look. Nothing leaves the repo (an email sequence, a page, an application) without that person's go.

```
trigger → board → listener → system ─┬─ block: agent ⇄ code checks (loop, max 3 tries) → fresh-context judge → approved output
                                     ├─ blocks in parallel (variants, offers)
                                     └─ human approval, at the very end
```

![How a block works, how Archon frames a production, and the use cases](docs/images/use-cases.png)

## Proven on real cases

Three workflows are marked **PROUVÉ** (proven): a real run with a real model, and a judge that refused a known bad case. Each proof is written down in [`blocks/proofs/`](.archon/workflows/blocks/proofs/) and [`systems/proofs/`](.archon/workflows/systems/proofs/).

| Workflow | What the judge refused, for real | Then |
|---|---|---|
| `cv-tailor` | A CV graded B: a sentence copied from the job posting that the profile does not back | Revised and approved A- by a new judge |
| `cover-letter` | A letter graded B twice: an opening claim beyond the profile, no "why this company" | A revision round was wired in the same day |
| `career-apply` | A whole application for a role the profile does not cover (CV graded B- twice) | Nothing was sent |

## Why it is built this way

- **Code checks what code can check.** Length, sections, sources cited, keywords covered, no invented figure, contrast ratios, JSON shapes: deterministic, free, repeatable. The model only judges what code cannot (is it convincing, is it right for this reader).
- **Cost under control.** Each node declares a model tier (`small`, `medium`, `large`). Writers run on `medium`, judges on `large` by default, code checks spend zero tokens, and a block stops after 3 tries instead of looping on a bill.
- **The judge starts fresh.** New context, read-only tools, no write access to the checkout: set in the engine and checked by the gates.
- **Outcomes replayed offline.** Each block ships fixtures for *verified*, *rejected*, *unconverged* and its output contract; the gates replay them without calling a model.

## Use cases

| Area | System or block | What it does |
|---|---|---|
| Studio | `studio`: `studio-calibrate` → `studio-brief` → `design-system` → `content-base` | One front door for design and dev projects: the request is framed as graphic, site or app (with verbatim quotes), then brief, tokens with WCAG AA contrast computed in both themes, type scale and spacing grid, and a content base in every locale with no invented figure |
| Design | [`design/planches/`](design/planches/) | 11 visual identities, each with every component, checked by code: colours are tokens, WCAG contrast, at most 3 fonts, no overflow, allowed radii |
| GTM | `company-outreach` | Target company → two-page dossier (≥ 4 sources) → offer angle → 4-touch sequence → human go; no cold email where GDPR practice forbids it (DE, AT) |
| GTM | `outbound-sequence` · `aeo-asset` · `landing-page` | Email sequence (≤ 120 words, distinct angles, no spam words), page that answer engines can cite + JSON-LD, standalone landing page with DataLayer and one CTA |
| RevOps | `account-scoring` · `crm-hygiene` | Accounts scored and routed against a weighted ICP: the agent only answers each criterion with a verbatim quote from the account's facts, code checks every quote and computes score, tier and queue, then a judge checks that each quote answers its question. CRM export audit with no model: duplicates, required fields by stage, stale deals, past close dates, stage probabilities; a second script re-checks every finding |
| GTM | [`integrations/company-signals/`](integrations/company-signals/) | Buying signals without any model: fundraising, new marketing lead, hiring waves, stack change, French company registers; each company scored, each signal with its proof |
| Research | `research` → `design` → `report` · `veille-fiche` | Sourced research, design options, report; watch card (problem, impact, recommendation) from a link |
| Dev | `feature-build` · `implement` · `review` · `design-variants` | Request → plan → implement until tests are green → lint → reviewed diff → human go → draft PR; 3 landing variants in parallel |

### Case study: a job search run as an outbound pipeline

The same mechanics as a sales pipeline, applied to job search : sourcing without a model (`career-radar`), qualification with verbatim quotes (`career-triage`: languages, salary, work mode, core of the role), personalised assets (`cv-tailor`, `cover-letter`), the right form on the employer's site, and a human go on every single application. At most two offers a day are prepared.

## How Archon frames a production

The `studio` system turns a loose request into a framed project before anyone designs: what kind of deliverable it is (quoted from the request), the brief, the design system, the content. Each step is a block with its own checks and judge. The design planches are the catalogue a project picks its identity from; the [Aevum live demo](https://octet2bis.github.io/Aevum/) is planche 05 (Naïf) applied to a real app.

## Run it

Requirements: [bun](https://bun.sh) ≥ 1.2.21 and the Archon CLI (or a checkout of the Archon repo after `bun install`).

```bash
ARCHON_SRC=/path/to/Archon scripts/gates.sh          # all gates
archon workflow run research --input task="Compare A and B"
archon workflow run outbound-sequence --input brief="…" --input icp="…"
archon workflow approve <run-id>                      # the human go
node design/planches/check.mjs naif                   # check a design planche
```

## Map

```
AGENTS.md RULES.md MECHANICS.md POSTURE.md   order of authority (rules → mechanics → posture)
.archon/workflows/blocks/    one block = one job: agent, code checks, judge, fixtures
.archon/workflows/systems/   what chains the blocks (studio, outreach, pipeline, board listener, job pipeline)
design/planches/             11 design identities and their checks
integrations/company-signals/ buying signals, no model in the loop
use-cases/README.md          every use case → block or system
scripts/gates.sh             the gates
docs/                        how the design maps onto Archon, the block template
```

Documentation inside the repo is in French; [`README.fr.md`](README.fr.md) is the full French guide.

## Also built this way

- [MailMerger](https://github.com/Octet2Bis/MailMerger): small B2B outreach that protects the domain: every address proven before sending, the campaign scored for spam before launch.
- [Aevum](https://github.com/Octet2Bis/Aevum): wellness app from voice-of-customer research to a live demo.

The block idea (agent, deterministic checks, fresh-context judge) comes from Kem's ([@kem_glitch](https://www.instagram.com/kem_glitch/)) talk on agentic engineering; this repo turns it into working workflows. Developed privately from October 2026, published in November 2026. By Antoine Lecerf, built with Claude Code. Personal data in test fixtures is fictional. Released under the [MIT licence](LICENSE); see [THIRD_PARTY.md](THIRD_PARTY.md) for adapted sources.
