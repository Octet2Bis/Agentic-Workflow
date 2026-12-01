/**
 * Hygiène d'un export CRM, sans modèle : règles pures, testées (`crm-checks.test.ts`).
 *
 * Deux faces :
 * - `auditCrm` lit l'export (CSV) et rend les constats : doublons, champs exigés vides,
 *   opportunités sans activité récente, date de clôture passée sur une affaire ouverte,
 *   probabilité hors de la plage de l'étape, étape inconnue, e-mail mal formé ;
 * - `checkHygieneReport` relit l'export et le rapport et vérifie, indépendamment de l'audit,
 *   que chaque constat est vrai (la cellule citée est bien vide, la date bien dépassée…), que
 *   les champs exigés vides et les dates passées sont tous signalés, et que les totaux
 *   tombent juste. L'audit ne se note pas lui-même : le contrôle refait les constats.
 *
 * Les noms de colonnes, les étapes et les seuils sont une configuration (`CrmRules`), jamais
 * codés en dur dans la logique : l'export d'un autre CRM se branche en changeant `columns`.
 */

export type FindingKind =
  | 'duplicate'
  | 'missing_field'
  | 'stale'
  | 'close_date_past'
  | 'probability_out_of_range'
  | 'unknown_stage'
  | 'invalid_email';

export const FINDING_KINDS: readonly FindingKind[] = [
  'duplicate',
  'missing_field',
  'stale',
  'close_date_past',
  'probability_out_of_range',
  'unknown_stage',
  'invalid_email',
];

export interface Finding {
  record_id: string;
  kind: FindingKind;
  field?: string;
  detail: string;
  related?: string[];
}

export interface HygieneReport {
  today: string;
  records: number;
  findings: Finding[];
  duplicates: string[][];
  summary: Record<FindingKind, number>;
}

export interface CrmColumns {
  id: string;
  company: string;
  domain: string;
  email: string;
  stage: string;
  amount: string;
  probability: string;
  close_date: string;
  last_activity: string;
  owner: string;
}

export interface StageRule {
  open: boolean;
  /** Plage de probabilité attendue, en pourcentage, bornes comprises. */
  probability: [number, number];
}

export interface CrmRules {
  columns: CrmColumns;
  stages: Record<string, StageRule>;
  /** Champs (clés de `columns`) exigés pour toute ligne. */
  always: (keyof CrmColumns)[];
  /** Champs exigés en plus, par étape. */
  required_by_stage: Record<string, (keyof CrmColumns)[]>;
  /** Une affaire ouverte sans activité depuis plus de N jours est signalée. */
  stale_days: number;
  /** Date de référence AAAA-MM-JJ ; vide : la date la plus récente de l'export. */
  today: string;
}

export const DEFAULT_CRM_RULES: CrmRules = {
  columns: {
    id: 'id',
    company: 'company',
    domain: 'domain',
    email: 'contact_email',
    stage: 'stage',
    amount: 'amount',
    probability: 'probability',
    close_date: 'close_date',
    last_activity: 'last_activity',
    owner: 'owner',
  },
  stages: {
    Discovery: { open: true, probability: [5, 20] },
    Qualified: { open: true, probability: [15, 40] },
    Proposal: { open: true, probability: [35, 70] },
    Negotiation: { open: true, probability: [60, 90] },
    'Closed Won': { open: false, probability: [100, 100] },
    'Closed Lost': { open: false, probability: [0, 0] },
  },
  always: ['id', 'company', 'stage', 'owner'],
  required_by_stage: {
    Qualified: ['email'],
    Proposal: ['email', 'amount', 'close_date'],
    Negotiation: ['email', 'amount', 'close_date'],
    'Closed Won': ['amount', 'close_date'],
  },
  stale_days: 30,
  today: '',
};

/** Fusionne une configuration partielle (JSON lu sur disque) avec les valeurs par défaut. */
export function mergeRules(partial: unknown): CrmRules {
  const p = (partial && typeof partial === 'object' ? partial : {}) as Partial<CrmRules>;
  return {
    columns: { ...DEFAULT_CRM_RULES.columns, ...(p.columns ?? {}) },
    stages: p.stages ?? DEFAULT_CRM_RULES.stages,
    always: p.always ?? DEFAULT_CRM_RULES.always,
    required_by_stage: p.required_by_stage ?? DEFAULT_CRM_RULES.required_by_stage,
    stale_days: Number.isFinite(Number(p.stale_days)) && Number(p.stale_days) > 0 ? Number(p.stale_days) : DEFAULT_CRM_RULES.stale_days,
    today: typeof p.today === 'string' ? p.today : DEFAULT_CRM_RULES.today,
  };
}

// ── CSV ────────────────────────────────────────────────────────────────────────────

export interface Table {
  header: string[];
  rows: Record<string, string>[];
}

/** CSV RFC 4180 : guillemets, guillemets doublés, retours à la ligne dans un champ ; séparateur `,` ou `;` (lu sur l'en-tête). */
export function parseCsv(source: string): Table {
  const textIn = source.replace(/^﻿/, '');
  const firstLine = textIn.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const records: string[][] = [];
  let field = '';
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < textIn.length; i++) {
    const c = textIn[i]!;
    if (quoted) {
      if (c === '"' && textIn[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && textIn[i + 1] === '\n') i++;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    records.push(row);
  }
  const nonEmpty = records.filter((r) => r.some((v) => v.trim() !== ''));
  const header = (nonEmpty.shift() ?? []).map((h) => h.trim());
  const rows = nonEmpty.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
  return { header, rows };
}

// ── Normalisations ─────────────────────────────────────────────────────────────────

const LEGAL_FORMS = /\b(sas|sasu|sarl|sa|eurl|sci|gmbh|ag|ltd|limited|llc|inc|corp|bv|nv|srl|spa|plc|oy|ab|as)\b\.?/g;

/** Nom d'entreprise comparable : minuscules, sans accents, sans forme juridique ni ponctuation. */
export function normalizeCompany(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(LEGAL_FORMS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Domaine comparable : sans schéma, `www.`, chemin ni port ; tiré d'une URL, d'un domaine nu ou d'une adresse e-mail. */
export function normalizeDomain(value: string): string {
  const v = value.trim().toLowerCase();
  if (v === '') return '';
  const host = v.includes('@') ? v.split('@').pop()! : v.replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0]!;
  return host.replace(/^www\./, '').replace(/\.$/, '');
}

/** Domaines de messagerie grand public : jamais une preuve que deux lignes sont la même entreprise. */
export const FREE_MAIL = new Set(['gmail.com', 'outlook.com', 'hotmail.com', 'hotmail.fr', 'yahoo.com', 'yahoo.fr', 'icloud.com', 'proton.me', 'protonmail.com', 'orange.fr', 'free.fr', 'gmx.de', 'web.de', 'live.com']);

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** Date ISO AAAA-MM-JJ (ou JJ/MM/AAAA) en nombre de jours depuis l'époque ; null si illisible. */
export function dayNumber(value: string): number | null {
  const v = value.trim();
  let y: number, m: number, d: number;
  let match = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else return null;
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return Math.round(t / 86_400_000);
}

function isoOf(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** Pourcentage lu dans « 40 », « 40 % », « 0,4 » ou « 0.4 » ; null si vide ou illisible. */
export function percent(value: string): number | null {
  const v = value.trim().replace('%', '').replace(',', '.').trim();
  if (v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return n > 0 && n <= 1 && v.includes('.') ? Math.round(n * 100) : n;
}

/** La date de référence : celle des règles, sinon la plus récente des dates d'activité de l'export. */
export function referenceDay(table: Table, rules: CrmRules): number | null {
  if (rules.today) return dayNumber(rules.today);
  const days = table.rows
    .flatMap((r) => [r[rules.columns.last_activity] ?? ''])
    .map(dayNumber)
    .filter((d): d is number => d !== null);
  return days.length ? Math.max(...days) : null;
}

// ── Audit ──────────────────────────────────────────────────────────────────────────

/** Groupes de doublons : même domaine (hors messagerie grand public) ou même nom normalisé. Union-find, ordre de l'export. */
export function duplicateClusters(table: Table, rules: CrmRules): string[][] {
  const c = rules.columns;
  const ids = table.rows.map((r) => r[c.id] ?? '');
  const parent = ids.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const union = (a: number, b: number): void => {
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  const byKey = new Map<string, number>();
  table.rows.forEach((r, i) => {
    const domain = normalizeDomain(r[c.domain] ?? '') || normalizeDomain(r[c.email] ?? '');
    const keys = [domain && !FREE_MAIL.has(domain) ? `d:${domain}` : '', normalizeCompany(r[c.company] ?? '') ? `n:${normalizeCompany(r[c.company] ?? '')}` : ''];
    for (const k of keys.filter(Boolean)) {
      const seen = byKey.get(k);
      if (seen === undefined) byKey.set(k, i);
      else union(seen, i);
    }
  });
  const groups = new Map<number, string[]>();
  ids.forEach((id, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), id]));
  return [...groups.values()].filter((g) => g.length > 1);
}

export function emptySummary(): Record<FindingKind, number> {
  return Object.fromEntries(FINDING_KINDS.map((k) => [k, 0])) as Record<FindingKind, number>;
}

export function auditCrm(source: string, rules: CrmRules = DEFAULT_CRM_RULES): HygieneReport {
  const table = parseCsv(source);
  const c = rules.columns;
  const today = referenceDay(table, rules);
  const findings: Finding[] = [];

  const duplicates = duplicateClusters(table, rules);
  for (const group of duplicates) {
    for (const id of group) {
      findings.push({ record_id: id, kind: 'duplicate', detail: `same company as ${group.filter((g) => g !== id).join(', ')}`, related: group.filter((g) => g !== id) });
    }
  }

  for (const r of table.rows) {
    const id = r[c.id] ?? '';
    const stageName = r[c.stage] ?? '';
    const stage = rules.stages[stageName];
    if (stageName !== '' && !stage) findings.push({ record_id: id, kind: 'unknown_stage', field: c.stage, detail: `stage "${stageName}" is not in the configured pipeline` });

    const required = [...new Set([...rules.always, ...(rules.required_by_stage[stageName] ?? [])])];
    for (const key of required) {
      const col = c[key];
      if ((r[col] ?? '') === '') findings.push({ record_id: id, kind: 'missing_field', field: col, detail: `${col} is empty${rules.always.includes(key) ? '' : ` (required at stage ${stageName})`}` });
    }

    const email = r[c.email] ?? '';
    if (email !== '' && !EMAIL.test(email)) findings.push({ record_id: id, kind: 'invalid_email', field: c.email, detail: `"${email}" is not a valid address` });

    if (stage) {
      const p = percent(r[c.probability] ?? '');
      if (p !== null && (p < stage.probability[0] || p > stage.probability[1])) {
        findings.push({ record_id: id, kind: 'probability_out_of_range', field: c.probability, detail: `${p} % is outside ${stage.probability[0]}–${stage.probability[1]} % expected at stage ${stageName}` });
      }
    }

    if (stage?.open && today !== null) {
      const close = dayNumber(r[c.close_date] ?? '');
      if (close !== null && close < today) findings.push({ record_id: id, kind: 'close_date_past', field: c.close_date, detail: `close date ${isoOf(close)} is before ${isoOf(today)} on an open deal` });
      const last = dayNumber(r[c.last_activity] ?? '');
      if (last !== null && today - last > rules.stale_days) findings.push({ record_id: id, kind: 'stale', field: c.last_activity, detail: `no activity for ${today - last} days (limit ${rules.stale_days})` });
    }
  }

  const summary = emptySummary();
  for (const f of findings) summary[f.kind]++;
  return { today: today === null ? '' : isoOf(today), records: table.rows.length, findings, duplicates, summary };
}

/** Le rapport lisible : une liste à cocher par type de constat, chaque ligne nomme la fiche. */
export function renderHygiene(report: HygieneReport): string {
  const labels: Record<FindingKind, string> = {
    duplicate: 'Duplicates to merge',
    missing_field: 'Required fields left empty',
    stale: 'Open deals with no recent activity',
    close_date_past: 'Close date already past on an open deal',
    probability_out_of_range: 'Probability inconsistent with the stage',
    unknown_stage: 'Stage outside the configured pipeline',
    invalid_email: 'Malformed e-mail addresses',
  };
  const lines = [`# CRM hygiene — ${report.records} records, reference date ${report.today || 'unknown'}`, ''];
  const total = report.findings.length;
  lines.push(total === 0 ? 'No finding.' : `${total} finding(s). Each line names the record to fix; nothing was changed in the CRM.`, '');
  for (const kind of FINDING_KINDS) {
    const items = report.findings.filter((f) => f.kind === kind);
    if (!items.length) continue;
    lines.push(`## ${labels[kind]} (${items.length})`, '');
    for (const f of items) lines.push(`- [ ] \`${f.record_id}\` — ${f.detail}`);
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// ── Contrôle indépendant du rapport ────────────────────────────────────────────────

export interface ReportCheck {
  ok: boolean;
  problems: string[];
}

/**
 * Relit l'export et vérifie le rapport sans réutiliser `auditCrm` : forme, chaque constat
 * vrai sur la ligne citée, exhaustivité des champs exigés vides et des dates de clôture
 * passées, doublons cohérents, totaux justes, et la page lisible qui nomme chaque fiche.
 */
export function checkHygieneReport(source: string, reportJson: string | null, markdown: string | null, rules: CrmRules = DEFAULT_CRM_RULES): ReportCheck {
  const problems: string[] = [];
  if (reportJson === null) return { ok: false, problems: ['hygiene.json is missing'] };
  let report: HygieneReport;
  try {
    report = JSON.parse(reportJson) as HygieneReport;
  } catch {
    return { ok: false, problems: ['hygiene.json is not valid JSON'] };
  }
  if (!report || !Array.isArray(report.findings) || !Array.isArray(report.duplicates) || typeof report.summary !== 'object') {
    return { ok: false, problems: ['hygiene.json must carry findings[], duplicates[] and summary{}'] };
  }
  const table = parseCsv(source);
  const c = rules.columns;
  const byId = new Map(table.rows.map((r) => [r[c.id] ?? '', r]));
  if (byId.size !== table.rows.length) problems.push('the export has repeated record ids: findings cannot name a single record');
  if (report.records !== table.rows.length) problems.push(`records says ${report.records}, the export has ${table.rows.length} rows`);
  const today = referenceDay(table, rules);
  if (report.today !== (today === null ? '' : isoOf(today))) problems.push(`reference date ${report.today || 'empty'} differs from the one the rules give (${today === null ? 'none' : isoOf(today)})`);

  const seen = new Set<string>();
  for (const f of report.findings) {
    const key = `${f.record_id}|${f.kind}|${f.field ?? ''}`;
    if (seen.has(key)) problems.push(`finding listed twice: ${key}`);
    seen.add(key);
    const row = byId.get(f.record_id);
    if (!row) {
      problems.push(`finding on "${f.record_id}", which is not a record of the export`);
      continue;
    }
    if (!FINDING_KINDS.includes(f.kind)) {
      problems.push(`unknown finding kind "${String(f.kind)}" on ${f.record_id}`);
      continue;
    }
    if (f.field !== undefined && !table.header.includes(f.field)) problems.push(`finding on ${f.record_id} cites column "${f.field}", absent from the export`);
    const cell = f.field !== undefined ? (row[f.field] ?? '') : '';
    const stage = rules.stages[row[c.stage] ?? ''];
    switch (f.kind) {
      case 'missing_field':
        if (cell !== '') problems.push(`${f.record_id}: ${f.field} is reported empty but holds "${cell}"`);
        break;
      case 'close_date_past': {
        const d = dayNumber(cell);
        if (!stage?.open || d === null || today === null || d >= today) problems.push(`${f.record_id}: close date "${cell}" is reported past on an open deal, which the export does not show`);
        break;
      }
      case 'stale': {
        const d = dayNumber(cell);
        if (!stage?.open || d === null || today === null || today - d <= rules.stale_days) problems.push(`${f.record_id}: reported stale, last activity "${cell}" is within ${rules.stale_days} days or the deal is closed`);
        break;
      }
      case 'probability_out_of_range': {
        const p = percent(cell);
        if (!stage || p === null || (p >= stage.probability[0] && p <= stage.probability[1])) problems.push(`${f.record_id}: probability "${cell}" is within the stage's range`);
        break;
      }
      case 'unknown_stage':
        if (stage || cell === '') problems.push(`${f.record_id}: stage "${cell}" is reported unknown but is configured`);
        break;
      case 'invalid_email':
        if (cell === '' || EMAIL.test(cell)) problems.push(`${f.record_id}: e-mail "${cell}" is reported malformed but is valid or empty`);
        break;
      case 'duplicate': {
        const others = (f.related ?? []).map((id) => byId.get(id));
        if (others.length === 0 || others.some((o) => !o)) problems.push(`${f.record_id}: duplicate finding without existing related records`);
        break;
      }
    }
  }

  // Exhaustivité : chaque champ exigé vide et chaque date de clôture passée est signalé.
  for (const r of table.rows) {
    const id = r[c.id] ?? '';
    const stageName = r[c.stage] ?? '';
    for (const key of new Set([...rules.always, ...(rules.required_by_stage[stageName] ?? [])])) {
      if ((r[c[key]] ?? '') === '' && !seen.has(`${id}|missing_field|${c[key]}`)) problems.push(`${id}: ${c[key]} is empty and required, but not reported`);
    }
    const stage = rules.stages[stageName];
    const close = dayNumber(r[c.close_date] ?? '');
    if (stage?.open && today !== null && close !== null && close < today && !seen.has(`${id}|close_date_past|${c.close_date}`)) problems.push(`${id}: close date ${r[c.close_date]} is past on an open deal, but not reported`);
  }

  // Doublons : chaque groupe a au moins deux fiches existantes, chacune avec son constat, et
  // un même domaine d'entreprise (hors messagerie grand public) ou un même nom normalisé les relie.
  const inGroup = new Set<string>();
  for (const group of report.duplicates) {
    if (!Array.isArray(group) || new Set(group).size < 2) {
      problems.push(`duplicate group ${JSON.stringify(group)} must hold at least two distinct records`);
      continue;
    }
    for (const id of group) {
      inGroup.add(id);
      if (!byId.has(id)) problems.push(`duplicate group cites "${id}", not a record of the export`);
      else if (!seen.has(`${id}|duplicate|`)) problems.push(`${id} is in a duplicate group without its duplicate finding`);
    }
    const keyOf = (id: string): string[] => {
      const r = byId.get(id);
      if (!r) return [];
      const d = normalizeDomain(r[c.domain] ?? '') || normalizeDomain(r[c.email] ?? '');
      return [d && !FREE_MAIL.has(d) ? `d:${d}` : '', `n:${normalizeCompany(r[c.company] ?? '')}`].filter((k) => k !== '' && k !== 'n:');
    };
    // Le groupe est connexe par clés partagées.
    const reached = new Set([group[0]!]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const id of group) {
        if (reached.has(id)) continue;
        if ([...reached].some((r) => keyOf(r).some((k) => keyOf(id).includes(k)))) {
          reached.add(id);
          grew = true;
        }
      }
    }
    if (reached.size !== new Set(group).size) problems.push(`duplicate group ${group.join(', ')}: some records share neither domain nor normalised name with the others`);
  }
  for (const f of report.findings.filter((x) => x.kind === 'duplicate')) {
    if (!inGroup.has(f.record_id)) problems.push(`${f.record_id} has a duplicate finding but is in no duplicate group`);
  }

  // Totaux.
  const counted = emptySummary();
  for (const f of report.findings) if (FINDING_KINDS.includes(f.kind)) counted[f.kind]++;
  for (const kind of FINDING_KINDS) {
    if (Number(report.summary[kind] ?? 0) !== counted[kind]) problems.push(`summary.${kind} says ${report.summary[kind] ?? 0}, the findings hold ${counted[kind]}`);
  }

  // La page lisible nomme chaque fiche signalée.
  if (markdown === null) problems.push('hygiene.md is missing');
  else {
    for (const id of new Set(report.findings.map((f) => f.record_id))) {
      if (!markdown.includes(`\`${id}\``)) problems.push(`hygiene.md does not name record ${id}`);
    }
  }
  return { ok: problems.length === 0, problems };
}
