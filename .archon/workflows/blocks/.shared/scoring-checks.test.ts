import { describe, expect, test } from 'bun:test';
import { type Account, type Icp, checkScoring, icpProblems, normalize, numbersIn, renderRanking, routeAccount, scoreAccount } from './scoring-checks.ts';

// Comptes fictifs, faits inventés.
const accounts: Account[] = [
  { id: 'ACC-1', name: 'Alpha Analytics (fictive)', country: 'FR', segment: 'mid-market', source: 'B2B SaaS for retail analytics. 120 employees, offices in Lyon. Uses HubSpot as its CRM. Hiring two SDRs this quarter.' },
  { id: 'ACC-2', name: 'Bêta Foods (fictive)', country: 'DE', segment: 'enterprise', source: 'Consumer food brand sold in supermarkets. 2 400 employees. No public information on its sales tools.' },
  { id: 'ACC-3', name: 'Gamma Ops (fictive)', country: 'FR', segment: 'smb', source: 'Workflow software for logistics teams, sold B2B by subscription. 35 employees.' },
];

const icp: Icp = {
  criteria: [
    { id: 'b2b', label: 'Sells B2B', question: 'Does the company sell to businesses?', weight: 40, eliminatory: true },
    { id: 'size', label: '20–500 employees', question: 'Is headcount between 20 and 500?', weight: 30 },
    { id: 'crm', label: 'Uses a CRM', question: 'Is a CRM in use?', weight: 15 },
    { id: 'hiring', label: 'Hiring in sales', question: 'Is the sales team growing?', weight: 15 },
  ],
  tiers: { A: 70, B: 40 },
  min_coverage: 0.5,
  routing: [
    { when: { tier: 'A', country: 'FR' }, queue: 'AE France' },
    { when: { tier: 'A' }, queue: 'AE Europe' },
    { when: { tier: 'out' }, queue: 'none' },
  ],
  default_queue: 'nurture',
};

const good = {
  accounts: [
    {
      id: 'ACC-1',
      criteria: [
        { id: 'b2b', status: 'met', quote: 'B2B SaaS for retail analytics' },
        { id: 'size', status: 'met', quote: '120 employees, offices in Lyon' },
        { id: 'crm', status: 'met', quote: 'Uses HubSpot as its CRM' },
        { id: 'hiring', status: 'met', quote: 'Hiring two SDRs this quarter' },
      ],
      note: 'Sales team growing, 120 employees.',
    },
    {
      id: 'ACC-2',
      criteria: [
        { id: 'b2b', status: 'not_met', quote: 'Consumer food brand sold in supermarkets' },
        { id: 'size', status: 'not_met', quote: '2 400 employees' },
        { id: 'crm', status: 'unknown', quote: '' },
        { id: 'hiring', status: 'unknown', quote: '' },
      ],
    },
    {
      id: 'ACC-3',
      criteria: [
        { id: 'b2b', status: 'met', quote: 'sold B2B by subscription' },
        { id: 'size', status: 'met', quote: 'by subscription. 35 employees' },
        { id: 'crm', status: 'unknown', quote: '' },
        { id: 'hiring', status: 'unknown', quote: '' },
      ],
    },
  ],
};

const run = (doc: unknown, list = accounts, i = icp) => checkScoring(list, i, JSON.stringify(doc));
const clone = () => JSON.parse(JSON.stringify(good)) as typeof good;

describe('helpers', () => {
  test('normalize unifies quotes, dashes and spaces', () => {
    expect(normalize('L’équipe  « vente » — ok')).toBe('l\'équipe "vente" - ok');
  });
  test('numbersIn reads grouped figures as one number', () => {
    expect(numbersIn('2 400 or 2,400 or 2400, and 35')).toEqual(['2400', '2400', '2400', '35']);
  });
  test('icp problems', () => {
    expect(icpProblems(icp)).toEqual([]);
    expect(icpProblems({ ...icp, tiers: { A: 40, B: 70 } })).toContain('icp: tiers need 100 ≥ A > B ≥ 0');
    expect(icpProblems({ ...icp, criteria: [icp.criteria[0]!, icp.criteria[0]!] })).toContain('icp: criterion ids must be unique');
    expect(icpProblems({ ...icp, criteria: [{ ...icp.criteria[0]!, weight: 0 }] }).join()).toContain('positive weight');
  });
});

describe('scoreAccount and routeAccount', () => {
  test('score is the weighted share of met criteria; tier follows thresholds', () => {
    expect(scoreAccount(good.accounts[0]!.criteria as never, icp)).toEqual({ score: 100, coverage: 1, tier: 'A' });
    expect(scoreAccount(good.accounts[2]!.criteria as never, icp)).toEqual({ score: 70, coverage: 0.7, tier: 'A' });
  });
  test('an eliminatory not_met puts the account out, whatever the score', () => {
    expect(scoreAccount(good.accounts[1]!.criteria as never, icp).tier).toBe('out');
  });
  test('too little established puts the account to qualify', () => {
    const answers = [{ id: 'b2b', status: 'unknown', quote: '' }, { id: 'size', status: 'met', quote: 'x' }, { id: 'crm', status: 'unknown', quote: '' }, { id: 'hiring', status: 'unknown', quote: '' }];
    expect(scoreAccount(answers as never, icp).tier).toBe('to-qualify');
  });
  test('routing takes the first rule that holds, else the default queue', () => {
    expect(routeAccount(accounts[0]!, 'A', icp)).toBe('AE France');
    expect(routeAccount(accounts[1]!, 'A', icp)).toBe('AE Europe');
    expect(routeAccount(accounts[1]!, 'out', icp)).toBe('none');
    expect(routeAccount(accounts[2]!, 'B', icp)).toBe('nurture');
  });
});

describe('checkScoring', () => {
  test('grounded answers pass and the code ranks them', () => {
    const r = run(good);
    expect(r.problems).toEqual([]);
    expect(r.ranking.map((x) => `${x.id}:${x.tier}:${x.score}:${x.queue}`)).toEqual(['ACC-1:A:100:AE France', 'ACC-3:A:70:AE France', 'ACC-2:out:0:none']);
    expect(renderRanking(r.ranking)).toContain('`ACC-2`');
  });
  test('missing, malformed or wrongly shaped file', () => {
    expect(checkScoring(accounts, icp, null).ok).toBe(false);
    expect(checkScoring(accounts, icp, '{').ok).toBe(false);
    expect(run({ rows: [] }).ok).toBe(false);
  });
  test('a quote absent from the source is refused, and its origin named', () => {
    const d = clone();
    d.accounts[2]!.criteria[2] = { id: 'crm', status: 'met', quote: 'Uses HubSpot as its CRM' };
    expect(run(d).problems.join('\n')).toContain('ACC-3 / crm: quote not found in this account\'s source (it comes from ACC-1)');
    expect(run(d).ranking).toEqual([]);
  });
  test('a met answer without a quote is refused', () => {
    const d = clone();
    d.accounts[2]!.criteria[3] = { id: 'hiring', status: 'met', quote: '' };
    expect(run(d).problems.join('\n')).toContain('ACC-3 / hiring: met needs a quote');
  });
  test('an unknown answer with a quote is refused', () => {
    const d = clone();
    d.accounts[1]!.criteria[2] = { id: 'crm', status: 'unknown', quote: 'No public information on its sales tools' };
    expect(run(d).problems.join('\n')).toContain('ACC-2 / crm: an unknown answer carries no quote');
  });
  test('every account and every criterion is answered once', () => {
    const d = clone();
    d.accounts.pop();
    d.accounts[0]!.criteria.pop();
    const p = run(d).problems.join('\n');
    expect(p).toContain('account ACC-3 (Gamma Ops (fictive)) has no answer');
    expect(p).toContain('ACC-1 / hiring: criterion not answered');
    const twice = clone();
    twice.accounts.push(twice.accounts[0]!);
    expect(run(twice).problems.join('\n')).toContain('account ACC-1 is answered twice');
  });
  test('unknown accounts, criteria and statuses are refused', () => {
    const d = clone();
    d.accounts.push({ id: 'ACC-9', criteria: [] } as never);
    d.accounts[0]!.criteria.push({ id: 'budget', status: 'met', quote: 'B2B SaaS for retail analytics' });
    d.accounts[1]!.criteria[0]!.status = 'likely';
    const p = run(d).problems.join('\n');
    expect(p).toContain('account "ACC-9" is not in the input list');
    expect(p).toContain('ACC-1 / budget: not a criterion of the ICP');
    expect(p).toContain('status "likely"');
  });
  test('a note with a figure absent from the source is refused', () => {
    const d = clone();
    d.accounts[0]!.note = 'Raised 12 million last year.';
    expect(run(d).problems.join('\n')).toContain('ACC-1: note cites 12');
    d.accounts[0]!.note = 'x'.repeat(241);
    expect(run(d).problems.join('\n')).toContain('note longer than');
  });
  test('an invalid ICP stops the check before any ranking', () => {
    expect(run(good, accounts, { ...icp, default_queue: '' }).problems).toEqual(['icp: default_queue is required']);
  });
});
