/**
 * Verdict du bloc `crm-hygiene` : pas de juge, le fait certifié est la sortie du contrôle.
 * - `verified` : chaque constat du rapport a été refait et tient, rien d'exigé n'est oublié ;
 * - `unconverged` : le contrôle contredit le rapport ; ok: false avec ses problèmes.
 * Liaison : INPUTS_PRODUCED (sortie finale de la boucle, celle du nœud `check`).
 */

import { emit, fail, nullableJson } from '../../.shared/io.ts';

interface Produced {
  ok: boolean;
  problems: string[];
  summary: string;
  deliverable: { type: 'archon_artifact'; run_id: string; path: string };
  tries: number;
}

const produced = nullableJson(process.env.INPUTS_PRODUCED) as Produced | null;
if (produced === null) {
  fail('verdict: the produce loop returned no output');
} else {
  emit({
    ok: produced.ok,
    status: produced.ok ? 'verified' : 'unconverged',
    summary: produced.ok
      ? `${produced.summary} Every finding re-checked against the export.`
      : `The re-check contradicts the report (${produced.problems.length} problem(s)). ${produced.summary}`,
    problems: produced.problems,
    findings: [],
    deliverable: produced.deliverable,
  });
}
