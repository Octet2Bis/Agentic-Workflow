/**
 * Audit de l'export CRM : règles pures de `.shared/crm-checks.ts`. Écrit `hygiene.json`
 * (constats) et `hygiene.md` (liste à cocher) dans les artefacts du run ; ne touche à rien d'autre.
 * Liaisons : INPUTS_EXPORT, INPUTS_RULES, INPUTS_OUT.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditCrm, mergeRules, renderHygiene } from '../../.shared/crm-checks.ts';
import { artifactPointer, artifactsDir, emit, fail, text } from '../../.shared/io.ts';

const exportPath = text(process.env.INPUTS_EXPORT).trim();
const rulesPath = text(process.env.INPUTS_RULES).trim();
const out = text(process.env.INPUTS_OUT).trim() || 'hygiene.json';

if (!exportPath || !existsSync(exportPath)) {
  fail(`audit: export not found: ${exportPath || '(empty)'}`);
} else {
  const rules = mergeRules(rulesPath && existsSync(rulesPath) ? JSON.parse(readFileSync(rulesPath, 'utf8')) : {});
  const report = auditCrm(readFileSync(exportPath, 'utf8'), rules);
  writeFileSync(join(artifactsDir(), out), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(artifactsDir(), out.replace(/\.json$/, '') + '.md'), renderHygiene(report));
  const counts = Object.entries(report.summary).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ');
  emit({
    summary: `${report.records} records audited (reference date ${report.today || 'unknown'}): ${report.findings.length} finding(s)${counts ? ` (${counts})` : ''}.`,
    records: report.records,
    findings: report.findings.length,
    deliverable: artifactPointer(out),
  });
}
