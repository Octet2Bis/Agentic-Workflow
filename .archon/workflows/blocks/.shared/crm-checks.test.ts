import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_CRM_RULES,
  auditCrm,
  checkHygieneReport,
  dayNumber,
  duplicateClusters,
  mergeRules,
  normalizeCompany,
  normalizeDomain,
  parseCsv,
  percent,
  renderHygiene,
} from './crm-checks.ts';

const rules = { ...DEFAULT_CRM_RULES, today: '2026-11-30' };

// Données fictives : sociétés « (fictive) », domaines réservés .example.
const csv = [
  'id,company,domain,contact_email,stage,amount,probability,close_date,last_activity,owner',
  'OPP-1,Alpha Analytics (fictive),alpha.example,lea.m@alpha.example,Proposal,12000,50,2026-12-20,2026-11-25,Rep A',
  'OPP-2,"Alpha Analytics SAS",https://www.alpha.example/,,Discovery,,10,,2026-11-20,Rep B',
  'OPP-3,Bêta SaaS (fictive),beta.example,tom.r@beta.example,Negotiation,8000,95,2026-11-10,2026-09-15,Rep A',
  'OPP-4,Gamma Retail (fictive),gamma.example,not-an-email,Qualified,,30,,2026-11-28,',
  'OPP-5,Delta Labs (fictive),delta.example,ana@gmail.com,Closed Won,5000,100,2026-10-01,2026-10-01,Rep C',
  'OPP-6,Epsilon Studio (fictive),epsilon.example,joe@gmail.com,Pilot,3000,40,2026-12-01,2026-11-29,Rep C',
].join('\n');

describe('parsing and normalising', () => {
  test('CSV with quotes, doubled quotes, newlines and semicolons', () => {
    const t = parseCsv('a;b\n"x;1";"say ""hi""\nthere"\n');
    expect(t.header).toEqual(['a', 'b']);
    expect(t.rows).toEqual([{ a: 'x;1', b: 'say "hi"\nthere' }]);
  });
  test('company names compare without legal form, accents or punctuation', () => {
    expect(normalizeCompany('Alpha Analytics SAS')).toBe(normalizeCompany('alpha-analytics'));
    expect(normalizeCompany('Bêta SaaS (fictive)')).toBe('beta saas');
    expect(normalizeCompany('Alpha')).not.toBe(normalizeCompany('Alpha Analytics'));
  });
  test('domains compare from URL, bare host or address', () => {
    expect(normalizeDomain('https://www.alpha.example/path?q=1')).toBe('alpha.example');
    expect(normalizeDomain('lea@Alpha.example')).toBe('alpha.example');
    expect(normalizeDomain('')).toBe('');
  });
  test('dates and percentages', () => {
    expect(dayNumber('2026-11-30')! - dayNumber('2026-11-01')!).toBe(29);
    expect(dayNumber('30/11/2026')).toBe(dayNumber('2026-11-30'));
    expect(dayNumber('2026-02-30')).toBeNull();
    expect(percent('40 %')).toBe(40);
    expect(percent('0,4')).toBe(40);
    expect(percent('')).toBeNull();
  });
  test('partial rules keep the defaults they do not override', () => {
    const r = mergeRules({ columns: { id: 'Deal ID' }, stale_days: 14 });
    expect(r.columns.id).toBe('Deal ID');
    expect(r.columns.stage).toBe('stage');
    expect(r.stale_days).toBe(14);
    expect(mergeRules({ stale_days: -3 }).stale_days).toBe(DEFAULT_CRM_RULES.stale_days);
  });
});

describe('auditCrm', () => {
  const report = auditCrm(csv, rules);
  const kinds = (id: string) => report.findings.filter((f) => f.record_id === id).map((f) => `${f.kind}:${f.field ?? ''}`).sort();

  test('duplicates join by domain or name, never by a free-mail domain', () => {
    expect(report.duplicates).toEqual([['OPP-1', 'OPP-2']]);
    expect(duplicateClusters(parseCsv(csv), rules).flat()).not.toContain('OPP-5');
  });
  test('each rule fires on its record and only there', () => {
    expect(kinds('OPP-1')).toEqual(['duplicate:']);
    expect(kinds('OPP-3')).toEqual(['close_date_past:close_date', 'probability_out_of_range:probability', 'stale:last_activity']);
    expect(kinds('OPP-4')).toEqual(['invalid_email:contact_email', 'missing_field:owner']);
    expect(kinds('OPP-5')).toEqual([]);
    expect(kinds('OPP-6')).toEqual(['unknown_stage:stage']);
  });
  test('a closed deal is never stale nor past due', () => {
    const closed = auditCrm(csv.replace('Negotiation,8000,95', 'Closed Lost,8000,0'), rules);
    expect(closed.findings.filter((f) => f.record_id === 'OPP-3')).toEqual([]);
  });
  test('reference date defaults to the latest activity of the export', () => {
    expect(auditCrm(csv, { ...rules, today: '' }).today).toBe('2026-11-29');
  });
  test('summary counts the findings', () => {
    expect(report.summary.duplicate).toBe(2);
    expect(Object.values(report.summary).reduce((a, b) => a + b, 0)).toBe(report.findings.length);
  });
  test('the page names every flagged record', () => {
    const md = renderHygiene(report);
    for (const f of report.findings) expect(md).toContain(`\`${f.record_id}\``);
    expect(renderHygiene(auditCrm(csv.split('\n').slice(0, 1).join('\n'), rules))).toContain('No finding.');
  });
});

describe('checkHygieneReport', () => {
  const report = auditCrm(csv, rules);
  const md = renderHygiene(report);
  const check = (r: unknown, page = md) => checkHygieneReport(csv, JSON.stringify(r), page, rules);

  test('the audit report passes', () => {
    expect(check(report)).toEqual({ ok: true, problems: [] });
  });
  test('missing or malformed report', () => {
    expect(checkHygieneReport(csv, null, md, rules).ok).toBe(false);
    expect(checkHygieneReport(csv, '{', md, rules).ok).toBe(false);
    expect(check({ findings: [] }).ok).toBe(false);
  });
  test('a false finding is refused', () => {
    const lie = { ...report, findings: [...report.findings, { record_id: 'OPP-1', kind: 'missing_field', field: 'amount', detail: 'x' }] };
    lie.summary = { ...report.summary, missing_field: report.summary.missing_field + 1 };
    expect(check(lie).problems.join('\n')).toContain('reported empty but holds');
  });
  test('a finding on a record that does not exist is refused', () => {
    const r = { ...report, findings: [...report.findings, { record_id: 'OPP-99', kind: 'stale', field: 'last_activity', detail: 'x' }] };
    expect(check(r).problems.join('\n')).toContain('not a record of the export');
  });
  test('an omitted empty required field is caught', () => {
    const r = { ...report, findings: report.findings.filter((f) => !(f.record_id === 'OPP-4' && f.kind === 'missing_field')) };
    r.summary = { ...report.summary, missing_field: report.summary.missing_field - 1 };
    expect(check(r).problems.join('\n')).toContain('OPP-4: owner is empty and required, but not reported');
  });
  test('an omitted past close date is caught', () => {
    const r = { ...report, findings: report.findings.filter((f) => f.kind !== 'close_date_past') };
    r.summary = { ...report.summary, close_date_past: 0 };
    expect(check(r).problems.join('\n')).toContain('but not reported');
  });
  test('a stale claim inside the limit is refused', () => {
    const r = { ...report, findings: [...report.findings, { record_id: 'OPP-1', kind: 'stale', field: 'last_activity', detail: 'x' }] };
    r.summary = { ...report.summary, stale: report.summary.stale + 1 };
    expect(check(r).problems.join('\n')).toContain('OPP-1: reported stale');
  });
  test('a duplicate group of unrelated records is refused', () => {
    const r = { ...report, duplicates: [['OPP-1', 'OPP-2', 'OPP-5']], findings: [...report.findings, { record_id: 'OPP-5', kind: 'duplicate', detail: 'x', related: ['OPP-1'] }] };
    r.summary = { ...report.summary, duplicate: 3 };
    expect(check(r).problems.join('\n')).toContain('share neither domain nor normalised name');
  });
  test('wrong totals are refused', () => {
    expect(check({ ...report, summary: { ...report.summary, stale: 7 } }).problems.join('\n')).toContain('summary.stale');
    expect(check({ ...report, records: 2 }).problems.join('\n')).toContain('records says 2');
  });
  test('a page that leaves a record out is refused', () => {
    expect(check(report, md.replace('`OPP-6`', 'OPP-6')).problems.join('\n')).toContain('does not name record OPP-6');
  });
});
