# Preuve — cv-tailor

## Contrôles
Chaque règle a refusé un cas mauvais : `blocks/.shared/cv-checks.test.ts` (29 tests : mots-clés
absents, chiffre absent du profil, téléphone ou e-mail manquant, reste de gabarit…), fixtures
`rejected` et `unconverged` de `blocks/cv-tailor/fixtures/`.

## Juge
Le juge a refusé un cas mauvais connu, sur une vraie offre : run du 2026-10-22, note B, un
constat bloquant (une phrase recopiée de l'annonce que le profil ne porte pas). Même refus au
run 03c1d189 du 2026-10-23 (CV lu comme marketing pour un poste sales ops). Ces refus ont fait
naître la ronde de révision de `career-apply`.

## Run réel
Run 03c1d189, le 2026-10-23, offre réelle (éditeur SaaS, poste revenue operations), profil réel :
CV refusé B, révisé, puis approuvé A- par un juge neuf. Run e3c8d2f3, le 2026-10-24, lancé depuis
le cockpit sur le PC du candidat : CV approuvé A- après une révision. Livrable
`applications/<slug>/application/CV.md`, relu par l’opérateur.
