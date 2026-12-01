# Bloc `crm-hygiene`

Statut : voir `blocks/REGISTRY.md`, seule source des statuts (`RULES.md` R3).

Métier : une passe de qualité de données sur un export CRM (CSV d'opportunités), avant une
revue de pipeline, une prévision ou une campagne. Le bloc **ne modifie jamais le CRM** et
**n'appelle aucun modèle** : il rend `hygiene.json` (les constats) et `hygiene.md` (une liste à
cocher, une ligne par fiche à corriger).

```
export.csv ──▶ audit (script) ──▶ hygiene.json + hygiene.md ──▶ check (second script) ──▶ verdict
```

## Ce que l'audit relève (`.shared/crm-checks.ts`)

| Constat | Règle |
|---|---|
| `duplicate` | même domaine d'entreprise (site ou adresse ; jamais un domaine de messagerie grand public) ou même nom une fois accents, ponctuation et forme juridique retirés ; groupes par union-find |
| `missing_field` | champ exigé vide : toujours (`always`), ou à partir d'une étape (`required_by_stage`) |
| `stale` | affaire ouverte sans activité depuis plus de `stale_days` jours |
| `close_date_past` | date de clôture passée sur une affaire ouverte |
| `probability_out_of_range` | probabilité hors de la plage configurée pour l'étape |
| `unknown_stage` | étape absente du pipeline configuré |
| `invalid_email` | adresse mal formée |

La date de référence est `today` des règles, sinon la plus récente date d'activité de
l'export : le même export rend toujours le même rapport.

## Ce que le second script vérifie

`checkHygieneReport` relit l'export sans réutiliser l'audit : chaque constat porte sur une fiche
existante et une colonne existante, et il est vrai sur cette ligne ; aucun champ exigé vide ni
aucune date de clôture passée n'est oublié ; chaque groupe de doublons compte au moins deux fiches
reliées par une clé partagée ; les totaux correspondent aux constats ; la liste nomme chaque fiche.
S'il contredit l'audit, le verdict dit `unconverged` et le rapport n'est pas présenté comme vérifié.

## Entrées / sortie

`export` (obligatoire, chemin du CSV ; `,` ou `;`), `rules` (facultatif, JSON qui remplace les
valeurs par défaut : `columns`, `stages`, `always`, `required_by_stage`, `stale_days`, `today`),
`out` (`hygiene.json`) → verdict typé `{ ok, status: verified|unconverged, summary, problems,
findings, deliverable }`. Exemple sur données fictives : `examples/crm-export.example.csv`.

Les noms de colonnes se changent dans `rules.columns` : l'export d'un autre CRM se branche
sans toucher au code.

## Vérifier

`scripts/verify-block.sh crm-hygiene`.
