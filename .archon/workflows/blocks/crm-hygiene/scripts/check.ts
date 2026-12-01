/**
 * Contrôle du rapport d'hygiène : `checkHygieneReport` (`.shared/crm-checks.ts`) relit
 * l'export et refait chaque constat, sans réutiliser l'audit.
 * Liaisons : INPUTS_EXPORT, INPUTS_RULES, INPUTS_OUT, INPUTS_SUMMARY, INPUTS_DELIVERABLE, INPUTS_TRIES.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkHygieneReport, mergeRules } from '../../.shared/crm-checks.ts';
import { artifactsDir, emit, nextTry, nullableJson, text } from '../../.shared/io.ts';

const exportPath = text(process.env.INPUTS_EXPORT).trim();
const rulesPath = text(process.env.INPUTS_RULES).trim();
const out = text(process.env.INPUTS_OUT).trim() || 'hygiene.json';
const read = (p: string): string | null => (existsSync(p) ? readFileSync(p, 'utf8') : null);

const source = exportPath ? read(exportPath) : null;
const rules = mergeRules(rulesPath && existsSync(rulesPath) ? JSON.parse(readFileSync(rulesPath, 'utf8')) : {});
const result = source === null
  ? { ok: false, problems: [`export not found: ${exportPath || '(empty)'}`] }
  : checkHygieneReport(source, read(join(artifactsDir(), out)), read(join(artifactsDir(), out.replace(/\.json$/, '') + '.md')), rules);

emit({
  ok: result.ok,
  problems: result.problems,
  summary: text(process.env.INPUTS_SUMMARY),
  deliverable: nullableJson(process.env.INPUTS_DELIVERABLE),
  tries: nextTry(process.env.INPUTS_TRIES),
});
