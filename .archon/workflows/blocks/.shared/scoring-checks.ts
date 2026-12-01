/**
 * Scoring de comptes contre un ICP : règles pures, testées (`scoring-checks.test.ts`).
 *
 * Partage des rôles :
 * - l'agent lit la fiche publique de chaque compte et répond à chaque critère de l'ICP par
 *   `met`, `not_met` ou `unknown`, avec la phrase de la fiche qui le montre ;
 * - le code vérifie que chaque phrase citée est bien dans la fiche de CE compte, puis calcule
 *   seul le score, la couverture, le tier et la file de routage. L'agent ne donne jamais de
 *   note : il établit des faits, le code décide.
 */

export type Status = 'met' | 'not_met' | 'unknown';
export type Tier = 'A' | 'B' | 'C' | 'to-qualify' | 'out';

export interface Account {
  id: string;
  name: string;
  /** Faits publics sur le compte, en texte libre : la seule source des citations. */
  source: string;
  [field: string]: unknown;
}

export interface Criterion {
  id: string;
  label: string;
  question: string;
  weight: number;
  /** Un `not_met` établi sur ce critère sort le compte de l'ICP, quel que soit le score. */
  eliminatory?: boolean;
}

export interface RoutingRule {
  /** Égalités exactes sur `tier` ou sur un champ du compte (`country`, `segment`…). */
  when: Record<string, string>;
  queue: string;
}

export interface Icp {
  criteria: Criterion[];
  tiers: { A: number; B: number };
  /** Part minimale du poids total qui doit être établie (met ou not_met) pour classer un compte. */
  min_coverage: number;
  routing: RoutingRule[];
  default_queue: string;
}

export interface Answer {
  id: string;
  status: Status;
  quote: string;
}

export interface ScoredAccount {
  id: string;
  criteria: Answer[];
  note?: string;
}

export interface Ranked {
  id: string;
  name: string;
  score: number;
  coverage: number;
  tier: Tier;
  queue: string;
  met: string[];
  not_met: string[];
  unknown: string[];
}

export interface ScoringCheck {
  ok: boolean;
  problems: string[];
  ranking: Ranked[];
}

const STATUSES: readonly Status[] = ['met', 'not_met', 'unknown'];
const TIER_ORDER: readonly Tier[] = ['A', 'B', 'C', 'to-qualify', 'out'];
export const MIN_QUOTE_CHARS = 12;
export const MAX_NOTE_CHARS = 240;

/** Texte comparable : minuscules, apostrophes et guillemets unifiés, espaces réduits. */
export function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/«[\s  ]*|[\s  ]*»/g, '"')
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/ | /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Les nombres d'un texte, sous forme comparable (« 1 200 », « 1,200 » et « 1200 » sont égaux). */
export function numbersIn(value: string): string[] {
  return [...value.matchAll(/\d[\d\s., ]*\d|\d/g)].map((m) => m[0].replace(/[\s., ]/g, ''));
}

/** Les problèmes d'un ICP : poids positifs, ids uniques, seuils cohérents, couverture entre 0 et 1. */
export function icpProblems(icp: Icp): string[] {
  const problems: string[] = [];
  if (!Array.isArray(icp?.criteria) || icp.criteria.length === 0) return ['icp: criteria[] is empty'];
  const ids = icp.criteria.map((c) => c.id);
  if (new Set(ids).size !== ids.length) problems.push('icp: criterion ids must be unique');
  for (const c of icp.criteria) {
    if (!(typeof c.weight === 'number' && c.weight > 0)) problems.push(`icp: criterion ${c.id} needs a positive weight`);
  }
  if (!(icp.tiers && icp.tiers.A > icp.tiers.B && icp.tiers.B >= 0 && icp.tiers.A <= 100)) problems.push('icp: tiers need 100 ≥ A > B ≥ 0');
  if (!(icp.min_coverage >= 0 && icp.min_coverage <= 1)) problems.push('icp: min_coverage must be between 0 and 1');
  if (typeof icp.default_queue !== 'string' || icp.default_queue.trim() === '') problems.push('icp: default_queue is required');
  return problems;
}

/** Score, couverture et tier, calculés par le code seul à partir des statuts établis. */
export function scoreAccount(answers: Answer[], icp: Icp): { score: number; coverage: number; tier: Tier } {
  const total = icp.criteria.reduce((s, c) => s + c.weight, 0);
  const status = new Map(answers.map((a) => [a.id, a.status]));
  const sum = (pred: (s: Status | undefined) => boolean) => icp.criteria.filter((c) => pred(status.get(c.id))).reduce((s, c) => s + c.weight, 0);
  const score = Math.round((100 * sum((s) => s === 'met')) / total);
  const coverage = Math.round((100 * sum((s) => s === 'met' || s === 'not_met')) / total) / 100;
  let tier: Tier;
  if (icp.criteria.some((c) => c.eliminatory && status.get(c.id) === 'not_met')) tier = 'out';
  else if (coverage < icp.min_coverage) tier = 'to-qualify';
  else if (score >= icp.tiers.A) tier = 'A';
  else if (score >= icp.tiers.B) tier = 'B';
  else tier = 'C';
  return { score, coverage, tier };
}

/** La première règle dont chaque égalité tient ; sinon la file par défaut. */
export function routeAccount(account: Account, tier: Tier, icp: Icp): string {
  for (const rule of icp.routing ?? []) {
    const holds = Object.entries(rule.when ?? {}).every(([k, v]) => (k === 'tier' ? tier === v : String(account[k] ?? '') === v));
    if (holds) return rule.queue;
  }
  return icp.default_queue;
}

/**
 * Vérifie `scoring.json` contre les comptes et l'ICP, puis calcule le classement. Le
 * classement n'est rendu que pour des réponses qui tiennent : un compte dont une citation est
 * introuvable n'est pas classé sur un fait inventé.
 */
export function checkScoring(accounts: Account[], icp: Icp, scoringJson: string | null): ScoringCheck {
  const problems = icpProblems(icp);
  if (problems.length) return { ok: false, problems, ranking: [] };
  if (scoringJson === null) return { ok: false, problems: ['scoring.json is missing'], ranking: [] };
  let doc: { accounts?: ScoredAccount[] };
  try {
    doc = JSON.parse(scoringJson) as { accounts?: ScoredAccount[] };
  } catch {
    return { ok: false, problems: ['scoring.json is not valid JSON'], ranking: [] };
  }
  if (!doc || !Array.isArray(doc.accounts)) return { ok: false, problems: ['scoring.json must hold accounts[]'], ranking: [] };

  const byId = new Map(accounts.map((a) => [a.id, a]));
  const answered = new Map<string, ScoredAccount>();
  for (const entry of doc.accounts) {
    if (!byId.has(entry?.id)) problems.push(`account "${String(entry?.id)}" is not in the input list`);
    else if (answered.has(entry.id)) problems.push(`account ${entry.id} is answered twice`);
    else answered.set(entry.id, entry);
  }
  for (const a of accounts) if (!answered.has(a.id)) problems.push(`account ${a.id} (${a.name}) has no answer`);

  const criterionIds = new Set(icp.criteria.map((c) => c.id));
  for (const [id, entry] of answered) {
    const source = normalize(byId.get(id)!.source ?? '');
    const answers = Array.isArray(entry.criteria) ? entry.criteria : [];
    const seen = new Set<string>();
    for (const ans of answers) {
      const where = `${id} / ${String(ans?.id)}`;
      if (!criterionIds.has(ans?.id)) {
        problems.push(`${where}: not a criterion of the ICP`);
        continue;
      }
      if (seen.has(ans.id)) problems.push(`${where}: answered twice`);
      seen.add(ans.id);
      if (!STATUSES.includes(ans.status)) {
        problems.push(`${where}: status "${String(ans.status)}" must be met, not_met or unknown`);
        continue;
      }
      const quote = typeof ans.quote === 'string' ? ans.quote.trim() : '';
      if (ans.status === 'unknown') {
        if (quote !== '') problems.push(`${where}: an unknown answer carries no quote (a quote would establish it as met or not_met)`);
      } else if (quote.length < MIN_QUOTE_CHARS) {
        problems.push(`${where}: ${ans.status} needs a quote of at least ${MIN_QUOTE_CHARS} characters from the account's source`);
      } else if (!source.includes(normalize(quote))) {
        const elsewhere = accounts.find((a) => a.id !== id && normalize(a.source ?? '').includes(normalize(quote)));
        problems.push(`${where}: quote not found in this account's source${elsewhere ? ` (it comes from ${elsewhere.id})` : ''}: "${quote.slice(0, 80)}"`);
      }
    }
    for (const c of icp.criteria) if (!seen.has(c.id)) problems.push(`${id} / ${c.id}: criterion not answered`);
    if (entry.note !== undefined) {
      const note = String(entry.note);
      if (note.length > MAX_NOTE_CHARS) problems.push(`${id}: note longer than ${MAX_NOTE_CHARS} characters`);
      const known = new Set(numbersIn(byId.get(id)!.source ?? ''));
      const invented = numbersIn(note).filter((n) => !known.has(n));
      if (invented.length) problems.push(`${id}: note cites ${invented.join(', ')}, absent from the account's source`);
    }
  }

  if (problems.length) return { ok: false, problems, ranking: [] };
  const ranking = accounts.map((a): Ranked => {
    const answers = answered.get(a.id)!.criteria;
    const { score, coverage, tier } = scoreAccount(answers, icp);
    const pick = (s: Status) => answers.filter((x) => x.status === s).map((x) => x.id);
    return { id: a.id, name: a.name, score, coverage, tier, queue: routeAccount(a, tier, icp), met: pick('met'), not_met: pick('not_met'), unknown: pick('unknown') };
  });
  ranking.sort((x, y) => TIER_ORDER.indexOf(x.tier) - TIER_ORDER.indexOf(y.tier) || y.score - x.score || x.id.localeCompare(y.id));
  return { ok: true, problems: [], ranking };
}

/** Le classement lisible, une ligne par compte. */
export function renderRanking(ranking: Ranked[]): string {
  const lines = ['| Account | Tier | Score | Coverage | Queue | Unknown |', '|---|---|---|---|---|---|'];
  for (const r of ranking) lines.push(`| ${r.name} (\`${r.id}\`) | ${r.tier} | ${r.score} | ${Math.round(r.coverage * 100)} % | ${r.queue} | ${r.unknown.join(', ') || '—'} |`);
  return `${lines.join('\n')}\n`;
}
