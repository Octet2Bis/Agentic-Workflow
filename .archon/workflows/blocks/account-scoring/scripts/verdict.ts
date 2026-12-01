/**
 * Dérive l'issue du bloc des deux faits certifiés en amont : les réponses tiennent face au
 * code (citations, complétude) et le juge les approuve. Trois issues :
 * - `unconverged` : au plafond de tours, des réponses ne tiennent pas ; pas de classement ;
 * - `rejected` : réponses vérifiées, juge défavorable ; le classement est rendu pour lecture,
 *   ok: false dit qu'il ne doit pas servir tel quel ;
 * - `verified` : réponses vérifiées et approuvées.
 * Liaisons : INPUTS_PRODUCED, INPUTS_APPROVED, INPUTS_REASON, INPUTS_FINDINGS ("null" si juge sauté).
 */

import { emit, fail, flag, nullableJson, text } from '../../.shared/io.ts';

interface Produced {
  ok: boolean;
  problems: string[];
  summary: string;
  ranking: string;
  deliverable: { type: 'archon_artifact'; run_id: string; path: string };
  tries: number;
}

const produced = nullableJson(process.env.INPUTS_PRODUCED) as Produced | null;
if (produced === null) {
  fail('verdict: the produce loop returned no output');
} else if (!produced.ok) {
  emit({
    ok: false,
    status: 'unconverged',
    summary: `Answers still failing the checks after ${produced.tries} round(s); the judge did not run and no ranking is given. ${produced.summary}`,
    problems: produced.problems,
    ranking: '',
    findings: [],
    deliverable: produced.deliverable,
  });
} else {
  const ok = flag(process.env.INPUTS_APPROVED);
  emit({
    ok,
    status: ok ? 'verified' : 'rejected',
    summary: `${produced.summary} Judge: ${text(process.env.INPUTS_REASON)}`,
    problems: produced.problems,
    ranking: produced.ranking,
    findings: (nullableJson(process.env.INPUTS_FINDINGS) as unknown[] | null) ?? [],
    deliverable: produced.deliverable,
  });
}
