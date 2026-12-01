# Harness Agentic Workflow

Des agents IA qui vérifient leur travail avant qu'une personne le voie. Construit sur
[Archon](https://github.com/coleam00/Archon), d'après l'idée de bloc de Kem (@kem_glitch,
*agentic engineering*) :

> L'agent travaille → le code vérifie (déterministe, en boucle) → un juge LLM en contexte
> vierge tranche → le bloc est **VERIFIED**. Les blocs se composent, tournent en parallèle,
> partent d'un déclencheur et d'un tableau de tâches. L'humain ne vérifie qu'à la fin — et
> rien ne sort du dépôt (candidature, email, publication) sans son « go ».

```
déclencheur → tableau (NEW) → écouteur → système ─┬─ bloc : agent ⇄ contrôles en code → juge
                                                   ├─ bloc en parallèle (variantes, offres)
                                                   └─ validation humaine, en bout de chaîne
```

Lire d'abord [`AGENTS.md`](AGENTS.md) (ordre d'autorité : [`RULES.md`](RULES.md) rang 1,
[`MECHANICS.md`](MECHANICS.md) rang 2, [`POSTURE.md`](POSTURE.md) rang 3), puis
`MECHANICS.md` pour créer un bloc. Les règles sont des portes : `scripts/gates.sh`.

## Arborescence

```
AGENTS.md RULES.md MECHANICS.md POSTURE.md   l'ordre d'autorité ; harness.json = contrat machine (généré)
.archon/workflows/
  blocks/                 un bloc = un métier, vérifié sans appel de modèle
    .shared/              règles pures + tests : deliverable, cv, platforms, submission, email, contact, veille, aeo, landing, implement, review
    template/             le gabarit — à copier, il ne s'exécute pas seul et se vérifie comme un bloc (README : anatomie d'un bloc)
    research/ design/ report/                 blocs génériques (documents)
    cv-tailor/ cover-letter/ apply-submit/    carrière : CV sur mesure, lettre d'une page, dépôt de candidature
    interview-prep/                           carrière : préparation d'un entretien
    decision-makers/                          carrière : à qui écrire (sources publiques) et quoi écrire, rien d’envoyé
    job-triage/                               carrière : langues et salaire extraits avec citations, décision par le code, juge
    outbound-sequence/ aeo-asset/ landing-page/   GTM : séquence email, actif AEO + JSON-LD, landing
    account-scoring/ crm-hygiene/             RevOps : comptes classés et routés contre l'ICP (le code décide), audit d'un export CRM sans modèle
    veille-fiche/                             veille : fiche Problème / Impact / Recommandation
    implement/ review/                        code : réaliser un plan (⟲ tests), relire un diff
    proofs/               preuves des blocs PROUVÉ (R3)
    REGISTRY.md           statut de chaque bloc et système (DRAFT / VERIFIED / PROUVÉ + date)
  systems/                ce qui assemble les blocs
    .shared/              board, career, pending, markdown, radar, radar-env (purs + tests) ; state (accès `archon state`), io, platforms (réexport de blocks/.shared) ; radar/ (connecteurs et jury du système d'origine, CommonJS)
    pipeline/             research → design → report → vérification humaine
    research-report/      research → report → vérification humaine
    feature-build/        plan → implement → lint → review → go humain → PR brouillon
    design-variants/      3 variantes landing-page en parallèle → choix humain
    board-listener/       tableau de tâches durable + écouteur : chaque carte part vers pipeline,
                          research-report, feature-build ou design-variants
    career-apply/         offre validée → garde d'annonce → cv-tailor → cover-letter → PDF vérifié → route → apply-submit → statut
    career-listener/      pending_gold_jobs.json comme tableau (VALIDATED → APPLYING → APPLIED…)
    career-triage/        offre captée → annonce → job-triage → triage/<clé>.json (écartée / à vérifier / retenue)
    studio/               cadrage (graphique, site ou app) → brief → design system → base de contenu → vérification humaine → route de la ligne suivante
    career-radar/         radar côté PC, sans modèle : sources → crible (doublons, jury langue / remote / séniorité) → pending_gold_jobs.json + last_radar_report.json
.archon/mcp/browser.json  Playwright MCP pour les nœuds « navigateur » (profil .local/, non versionné)
use-cases/README.md       le gabarit de cas d'usage et l'inventaire : 13 cas du système d'origine → bloc / système, statut
integrations/company-signals/ signaux d'achat sans modèle (levées, recrutements, changement d'outil, registres)
design/planches/          11 identités visuelles, chacune avec tous les composants, et leurs contrôles (check.mjs)
THIRD_PARTY.md            ce qui est adapté de dépôts MIT (ai-job-search, proficiently-claude-skills)
scripts/
  gates.sh                toutes les portes (méta-test → validate → build-harness → tests → verify-block --all)
  gates/                  validate.ts (R1 R2 R3 R5 R6), build-harness.ts (R5), test-gates-can-fail.ts + fixtures.ts
  new-block.sh <nom>      copie le gabarit en blocks/<nom>/
  verify-block.sh <nom>|--all   tests des règles + archon validate (R4) + fixtures + issues asserties → ✅ VERIFIED
  check.ts                contrôles génériques pour prototyper une boucle (porté de toolbox/check.js)
triggers/                 liaisons timer : board-listener (5 min), career-listener (10 min)
docs/                     01-cartographie (méthode ↔ Archon), 02-gabarit-de-bloc, annexe
```

## Démarrer

Prérequis : [bun](https://bun.sh) ≥ 1.2.21 et le CLI Archon (`archon` sur le PATH — sous
Windows : `irm https://archon.diy/install.ps1 | iex` dans PowerShell —, ou un checkout du dépôt
après `bun install` : `export ARCHON_SRC=/chemin/vers/Archon`). Les scripts `.sh` tournent dans
Git Bash.

```bash
scripts/gates.sh                               # toutes les portes, sans dépenser un jeton
scripts/verify-block.sh --all                  # ou seulement les blocs et systèmes
archon workflow run research --input task="Comparer A et B"
archon workflow run research-report --input task="<question>"   # un go humain à la fin
archon workflow run outbound-sequence --input brief="…" --input icp="…"
archon workflow run career-apply --cwd <dossier> --folder --input slug=<slug> --input career_dir='…\Workspace\career' --input mode=confirm   # --folder : copie sans git
archon workflow approve <run-id>               # la pause humaine : fin de pipeline, ou « go » avant un envoi
```

## Cas d'étude : une recherche d'emploi menée comme un pipeline outbound

```
/valider <id>  ──▶  pending_gold_jobs.json : VALIDATED
                          │  timer 10 min
                          ▼
                   career-listener : claim (→ APPLYING) ──▶ career-apply ──▶ close
                                                              │
   load (garde d'annonce) ──▶ cv-tailor ──▶ cover-letter ──▶ PDF vérifié ──▶ route/resolve ──▶ apply-submit
                 (agent ⟲ code, juge A–F, pour chaque bloc)
                                                              (prefill ⟲ code → go humain ? → clic → reçu → juge)
                                                              │
                   applications/<slug>/ (noms que le bot lit) + statut APPLIED | APPLY_UNPROVEN | APPLY_FAILED | TAILORED
```

## Ce qui est prouvé

Trois workflows sont `PROUVÉ` (run réel, modèle réel, juge qui refuse un cas mauvais connu) :
`cv-tailor`, `cover-letter` et le système `career-apply`. Preuves dans `blocks/proofs/` et
`systems/proofs/`.
Détail dans `blocks/REGISTRY.md` ; contrat machine dans `harness.json`.

## À savoir

Le pack `sdlc` livré avec Archon est « un bloc par métier » pour le **code** piloté par les
issues GitHub (`archon-triage`, `archon-investigate`, `archon-plan`, `archon-validate`,
`archon-review`, `archon-ship`). Ce dépôt a aussi ses blocs de code, venus du harness v0 :
`implement` et `review`, assemblés par `feature-build` (une demande → une PR brouillon, un seul
go humain). Le pack sdlc reste la voie complète, file d'issues comprise, pour le pilier 03 du
système d'origine, composé avec `gatekeeper.js` (UC-12).

## Garde-fous

- Un agent **propose**, le code et le juge **vérifient**, l'humain **décide** de ce qui sort :
  une pause humaine (`wait:` avec `form: approval`) avant toute candidature sur une plateforme
  pas encore vérifiée (`mode: verified-only`, le défaut ; `confirm` demande partout, `auto`
  jamais et ne se choisit qu'explicitement) et avant tout brouillon de PR, jamais
  de CAPTCHA ni de mur de connexion contourné, jamais de modification du bot de production
  (patch proposé à part).
- Une candidature refusée au go ne revient jamais seule : le refus est écrit (`TAILORED`,
  rien d'envoyé), et une offre restée `APPLYING` plus de deux heures, ou dont le run est
  tombé, est close en `APPLY_FAILED`, jamais remise en file ; seul `/valider` la relance.
- Les nœuds juges sont en lecture seule (`allowed_tools`), en contexte vierge
  (`context: fresh`, `mutates_checkout: false`, vérifié par le moteur) ; les blocs écrivent
  dans leurs artefacts, pas dans le dépôt, sauf `implement`, dont c'est le métier, dans le
  worktree du run.
- `.local/` (profil navigateur) et tout secret restent hors du dépôt.
