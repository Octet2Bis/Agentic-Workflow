# Preuve — cover-letter

## Contrôles
Chaque règle a refusé un cas mauvais : `blocks/.shared/letter-checks.test.ts` (31 tests : lettre
de plus d'une page, affirmation absente du profil, passage recopié de l'annonce, clôtures de
gabarit…) et `letter-html.test.ts`, fixtures `rejected` et `unconverged` de
`blocks/cover-letter/fixtures/`.

## Juge
Le juge a refusé un cas mauvais connu : run 03c1d189, le 2026-10-23, lettre notée B deux fois.
Motifs : une accroche qui affirme plus que le profil, et le « pourquoi cette entreprise »
absent. Ce refus a fait câbler la ronde de révision de la lettre (`revise_letter_brief`,
`letter2`).

## Run réel
Run 03c1d189, le 2026-10-23, offre réelle (éditeur SaaS), profil réel, modèle réel : lettre
écrite dans `applications/<slug>/application/letter.md` et `letter.html`, jugée en contexte
vierge, refusée, puis reprise par la ronde de révision. Relu par l’opérateur.
