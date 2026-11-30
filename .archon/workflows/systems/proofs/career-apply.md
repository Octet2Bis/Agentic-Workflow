# Preuve — career-apply

## Contrôles
Chaque issue est rejouée sans modèle : 14 fixtures dans `systems/career-apply/fixtures/`
(CV refusé une ou deux fois, lettre révisée ou refusée deux fois, annonce expirée, agrégateur
résolu, envoi refusé au go…), scripts testés dans `systems/.shared/` (`career.test.ts`,
`pending.test.ts`).

## Juge
Les juges de la chaîne ont refusé des cas mauvais connus en conditions réelles : CV noté B
(phrase de l'annonce que le profil ne porte pas) le 2026-10-22, lettre notée B deux fois le
2026-10-23, CV refusé deux fois (B-) pour un poste d'achat média que le profil ne couvre pas.
Aucun de ces dossiers n'est parti.

## Run réel
Premier run le 2026-10-22 sur le PC du candidat (`mode=confirm`), puis runs 03c1d189 (2026-10-23,
environ 4 min 40 de bout en bout) et e3c8d2f3 (2026-10-24, lancé depuis le cockpit) : offre
réelle, CV A- après révision, lettre, PDF vérifié, route chez l'employeur, arrêt au go humain.
