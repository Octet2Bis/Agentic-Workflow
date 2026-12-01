# Bloc `account-scoring`

Statut : voir `blocks/REGISTRY.md`, seule source des statuts (`RULES.md` R3).

Métier : prioriser et router une liste de comptes avant toute prospection, contre un ICP
pondéré. L'agent **établit des faits** ; le code **décide**. Le bloc n'écrit dans aucun CRM et
ne contacte personne.

```
comptes + ICP ──▶ work (agent : met / not_met / unknown + citation) ──▶ check (code) ──▶ judge ──▶ verdict
                                                                          │
                                       citations vérifiées, puis score, tier et file calculés par le code
```

## Ce que l'agent fait, et ce qu'il ne fait pas

Pour chaque compte et chaque critère, il répond `met`, `not_met` ou `unknown`, avec la phrase de
la fiche du compte qui le montre. Il ne donne ni note, ni tier, ni file : un modèle qui note
dérive d'un run à l'autre, un calcul non.

## Ce que le code vérifie et calcule (`.shared/scoring-checks.ts`)

- L'ICP lui-même : ids uniques, poids positifs, seuils 100 ≥ A > B ≥ 0, couverture entre 0 et 1.
- Chaque compte de la liste a une seule réponse, chaque critère une seule réponse par compte ;
  aucun compte ni critère inconnu.
- `met` / `not_met` : la citation est dans la fiche de **ce** compte, à la typographie près
  (apostrophes, guillemets, espaces) ; une citation prise à un autre compte est nommée.
- `unknown` ne cite rien. La note ne cite aucun chiffre absent de la fiche.
- Puis : score = part pondérée des critères `met` ; couverture = part pondérée des critères
  établis ; tier `out` sur un critère éliminatoire `not_met`, `to-qualify` sous `min_coverage`,
  sinon A, B ou C selon les seuils ; file = première règle de routage dont chaque égalité tient
  (`tier` ou un champ du compte), sinon `default_queue`. Le classement va dans `ranking.md` et
  dans la sortie du bloc.

## Ce que le juge tranche

Ce que le code ne peut pas lire : une citation exacte qui répond à une autre question (un
bureau cité pour un effectif, une intention citée comme un fait), un `unknown` alors que la
fiche répond, un `not_met` éliminatoire douteux. Il pèse chaque erreur par son effet sur le tier
ou la file.

## Entrées / sortie

`accounts` (chemin d'un JSON : `id`, `name`, `source`, champs de routage), `icp` (chemin d'un
JSON), `out` (`scoring.json`) → verdict typé `{ ok, status, summary, problems, ranking,
findings, deliverable }`. Exemple sur données fictives : `examples/`.

Coût : un appel d'agent par tour (trois au plus) et un juge, en modèle `medium`. À lancer à la
demande, sur une liste ; il ne tourne sur aucun chemin récurrent.

## Vérifier

`scripts/verify-block.sh account-scoring`.
