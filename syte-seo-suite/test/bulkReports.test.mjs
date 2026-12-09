// Bulk report generation (Monthly Reports board → "Generate in bulk"):
// who can run, how far each run got, which failed and why, the selection
// shortcuts, and the per-kind parallel limit. Also guards the SEO autopilot
// handler, whose body was once lost (it read `state` before defining it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const b = await import(pathToFileURL(path.join(__dirname, '../src/modules/reports/bulkReports.js')).href);

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('PASS', name); pass++; } catch (e) { console.log('FAIL', name, '->', e.message); fail++; } }
function eq(a, b, label) { if (a !== b) throw new Error((label || 'eq') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }
function ok(v, label) { if (!v) throw new Error((label || 'assertion') + ' falsy'); }

const NOW = Date.parse('2026-12-01T10:00:00Z');
const iso = msAgo => new Date(NOW - msAgo).toISOString();
const M = '2026-11';
const good = { id: 'c1', name: 'Good', gsc_property: 'sc-domain:good.co.za', google_account_email: 'seo@syte.co.za' };
const noGsc = { id: 'c2', name: 'No GSC', google_account_email: 'seo@syte.co.za' };
const noAcct = { id: 'c3', name: 'No account', gsc_property: 'sc-domain:x.co.za' };
const aeoOnly = { id: 'c4', name: 'AEO only', does_content: false, does_technical: false };
const st = (over) => runStatusOf({ client: good, kind: 'seo', month: M, ...over });
function runStatusOf(args) { return b.runStatus({ generatedRows: [], now: NOW, ...args }); }

t('eligibility follows the service flags', () => {
  eq(b.eligible(good, 'seo'), true);
  eq(b.eligible(good, 'aeo'), true);
  eq(b.eligible(aeoOnly, 'seo'), false);
  eq(b.eligible({ id: 'x', does_aeo: false }, 'aeo'), false);
  eq(runStatusOf({ client: aeoOnly, kind: 'seo', month: M }).status, 'na');
});

t('missing Search Console set-up is flagged before any run', () => {
  const a = runStatusOf({ client: noGsc, kind: 'seo', month: M });
  eq(a.status, 'missing'); ok(/Search Console property/.test(a.reason));
  const c = runStatusOf({ client: noAcct, kind: 'seo', month: M });
  eq(c.status, 'missing'); ok(/Google account/.test(c.reason));
  eq(runStatusOf({ client: noGsc, kind: 'aeo', month: M }).status, 'pending', 'AEO needs no GSC');
  eq(st({}).status, 'pending');
});

t('a generated report counts, including legacy "full" rows for SEO', () => {
  eq(st({ generatedRows: [{ client_id: 'c1', month: M, report_type: 'full' }] }).status, 'generated');
  eq(st({ generatedRows: [{ client_id: 'c1', month: M, report_type: 'aeo' }] }).status, 'pending');
  eq(st({ generatedRows: [{ client_id: 'c1', month: '2026-10', report_type: 'seo' }] }).status, 'pending', 'other month');
});

t('run states map to statuses, with the reason', () => {
  const blocked = st({ state: { client_id: 'c1', month: M, status: 'blocked', error: 'Search Console check failed: no data', updated_at: iso(1000) } });
  eq(blocked.status, 'blocked'); ok(/Search Console/.test(blocked.reason));
  eq(st({ state: { client_id: 'c1', month: M, status: 'failed', error: 'boom', updated_at: iso(1000) } }).reason, 'boom');
  eq(st({ state: { client_id: 'c1', month: M, status: 'fetching', updated_at: iso(60000), log: ['x Pulling'] } }).status, 'running');
  eq(st({ state: { client_id: 'c1', month: M, status: 'writing', updated_at: iso(b.STALL_MS + 1) } }).status, 'stalled');
  eq(st({ state: { client_id: 'c1', month: M, status: 'done', updated_at: iso(1000) } }).status, 'done');
  // A run for another month says nothing about this one.
  eq(st({ state: { client_id: 'c1', month: '2026-10', status: 'failed', updated_at: iso(1000) } }).status, 'pending');
  // skipped = a report already existed
  eq(st({ state: { client_id: 'c1', month: M, status: 'skipped', updated_at: iso(1000) }, generatedRows: [{ client_id: 'c1', month: M, report_type: 'seo' }] }).status, 'generated');
});

t('a relaunch shows as running until its new state appears, and fails if it never does', () => {
  const old = { client_id: 'c1', month: M, status: 'failed', error: 'boom', updated_at: iso(10 * 60000) };
  eq(st({ state: old, launch: { at: NOW - 5000 } }).status, 'running');
  eq(st({ state: old, launch: { at: NOW - b.LAUNCH_GRACE_MS - 1 } }).status, 'failed');
  const fresh = { client_id: 'c1', month: M, status: 'done', updated_at: iso(1000) };
  eq(st({ state: fresh, launch: { at: NOW - 5000 } }).status, 'done');
  eq(st({ launch: { queued: true } }).status, 'queued');
  eq(st({ launch: { error: 'The server refused the run (401).' } }).status, 'failed');
});

t('selection shortcuts', () => {
  const S = s => ({ status: s, reason: '' });
  const rows = [
    { client: { id: 'a' }, statuses: { seo: S('done') } },
    { client: { id: 'b' }, statuses: { seo: S('blocked') } },
    { client: { id: 'c' }, statuses: { seo: S('pending') } },
    { client: { id: 'd' }, statuses: { seo: S('missing'), aeo: S('stalled') } },
    { client: { id: 'e' }, statuses: { seo: S('generated'), aeo: S('na') } }
  ];
  const ids = w => [...b.pickIds(rows, w)].sort().join(',');
  eq(ids('all'), 'a,b,c,d,e');
  eq(ids('none'), '');
  eq(ids('failed'), 'b,d');
  eq(ids('attention'), 'b,d');
  eq(ids('notGenerated'), 'b,c,d');
});

t('queue respects the per-kind parallel limit, in order', () => {
  const q = [1, 2, 3, 4, 5, 6, 7].map(i => ({ clientId: 's' + i, kind: 'seo' }))
    .concat([1, 2, 3, 4].map(i => ({ clientId: 'a' + i, kind: 'aeo' })));
  const go = b.nextToLaunch(q, { seo: 3, aeo: 0 });
  eq(go.filter(x => x.kind === 'seo').map(x => x.clientId).join(','), 's1,s2');
  eq(go.filter(x => x.kind === 'aeo').length, b.BULK_KINDS.aeo.parallel);
  eq(b.nextToLaunch(q, { seo: 99, aeo: 99 }).length, 0);
});

t('countRunning counts live runs and fresh launches, not stalled or finished ones', () => {
  const states = {
    a: { status: 'fetching', updated_at: iso(1000) },
    b: { status: 'writing', updated_at: iso(b.STALL_MS + 1) },
    c: { status: 'done', updated_at: iso(1000) },
    d: { status: 'failed', updated_at: iso(60000) }
  };
  eq(b.countRunning('seo', states, {}, NOW), 1);
  eq(b.countRunning('seo', states, { d: NOW - 1000, e: NOW - 1000 }, NOW), 3, 'relaunch of d + new e');
  eq(b.countRunning('seo', states, { e: NOW - b.LAUNCH_GRACE_MS - 1 }, NOW), 1, 'launch that never started');
});

t('the SEO autopilot handler defines its run before using it', () => {
  const src = fs.readFileSync(path.join(__dirname, '../netlify/functions/report-run-background.js'), 'utf8');
  const body = src.slice(src.indexOf('export async function handler'));
  ok(body.indexOf('runReportScan(') > 0, 'runs the report scan');
  ok(body.indexOf('let state') < body.indexOf('state && state.status'), 'state declared before use');
  ok(/notify !== false/.test(body), 'bulk runs can skip the email');
});

// A block clears once its cause is fixed, instead of staying red forever.
const gscBlock = { client_id: 'c1', month: M, status: 'blocked', updated_at: iso(3600e3),
  error: 'Search Console check failed: No Search Console property is set for this client. Add it in Edit Client → Google Connections before generating an SEO report.' };
t('blocked for no GSC property clears once the property is set', () => {
  const r = st({ state: gscBlock });            // client `good` now has gsc_property
  eq(r.status, 'pending'); ok(/added since the last run/.test(r.reason));
  eq(b.isFailed(r), false, 'not picked by Select failed');
  const still = runStatusOf({ client: { ...noGsc, id: 'c1' }, kind: 'seo', month: M, state: gscBlock });
  eq(still.status, 'blocked', 'still blocked while the property is missing');
});
t('blocked for a disconnected account stays until re-run', () => {
  const s = { ...gscBlock, error: 'Search Console check failed: GSC: Google account x@y.co.za is disconnected' };
  eq(st({ state: s }).status, 'blocked');
});
t('a report saved after a failed run shows as generated', () => {
  const rows = [{ client_id: 'c1', month: M, report_type: 'seo', generated_at: iso(60e3) }];
  eq(st({ state: gscBlock, generatedRows: rows }).status, 'generated');
  const fail = { ...gscBlock, status: 'failed', error: 'boom' };
  eq(st({ state: fail, generatedRows: rows }).status, 'generated');
  const older = [{ client_id: 'c1', month: M, report_type: 'seo', generated_at: iso(7200e3) }];
  eq(st({ state: fail, generatedRows: older }).status, 'failed', 'older report does not hide a newer failure');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
