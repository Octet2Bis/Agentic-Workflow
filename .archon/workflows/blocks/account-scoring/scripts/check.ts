/**
 * Contrôle des réponses de l'agent puis classement par le code : `checkScoring`
 * (`.shared/scoring-checks.ts`). Le classement (tableau Markdown) n'est rendu que si chaque
 * réponse tient ; il est aussi écrit dans les artefacts (`ranking.md`).
 * Liaisons : INPUTS_ACCOUNTS, INPUTS_ICP, INPUTS_OUT, INPUTS_SUMMARY, INPUTS_DELIVERABLE, INPUTS_TRIES.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Account, type Icp, checkScoring, renderRanking } from '../../.shared/scoring-checks.ts';
import { artifactsDir, emit, nextTry, nullableJson, text } from '../../.shared/io.ts';

const readJson = (p: string): unknown => (p && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const accounts = readJson(text(process.env.INPUTS_ACCOUNTS).trim()) as Account[] | null;
const icp = readJson(text(process.env.INPUTS_ICP).trim()) as Icp | null;
const answers = join(artifactsDir(), text(process.env.INPUTS_OUT).trim() || 'scoring.json');

const result = !Array.isArray(accounts) || accounts.length === 0
  ? { ok: false, problems: ['accounts: the input list is missing or empty'], ranking: [] }
  : icp === null
    ? { ok: false, problems: ['icp: the ICP file is missing'], ranking: [] }
    : checkScoring(accounts, icp, existsSync(answers) ? readFileSync(answers, 'utf8') : null);

const ranking = result.ok ? renderRanking(result.ranking) : '';
if (ranking) writeFileSync(join(artifactsDir(), 'ranking.md'), ranking);

emit({
  ok: result.ok,
  problems: result.problems,
  summary: text(process.env.INPUTS_SUMMARY),
  ranking,
  deliverable: nullableJson(process.env.INPUTS_DELIVERABLE),
  tries: nextTry(process.env.INPUTS_TRIES),
});
