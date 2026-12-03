// Monthly "went live" technical fixes download (src/lib/liveFixesExport.js).
// Run: npm test  (from syte-seo-suite/)

import { collectLiveTechFixes, liveFixesCsv, liveFixesFilename } from '../src/lib/liveFixesExport.js';

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log('PASS', name); pass++; }
  catch (e) { console.log('FAIL', name, '->', e.message); fail++; }
}
function eq(a, b, label) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${label}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

const C = 'client-1';
const impl = (o) => ({ client_id: C, module: 'technical', verification_status: 'verified', implemented_at: '2026-08-10T09:00:00Z', ...o });

const implementations = [
  impl({ id: 'i1', title: 'Rewrite meta title', page_url: 'https://a.com/x', change_type: 'meta_title', description: 'Title: "Old" → "New"', implemented_at: '2026-08-12T09:00:00Z', verified_at: '2026-08-12T09:05:00Z' }),
  impl({ id: 'i2', title: 'Add canonical', page_url: 'https://a.com/y', verification_status: 'sent_to_developer', implemented_at: '2026-08-03T09:00:00Z' }),
  impl({ id: 'i3', title: 'Pending one', verification_status: 'pending' }),
  impl({ id: 'i4', title: 'Undone one', verification_status: 'failed' }),
  impl({ id: 'i5', title: 'July fix', implemented_at: '2026-07-31T23:00:00Z' }),
  impl({ id: 'i6', title: 'Content not tech', module: 'content' }),
  impl({ id: 'i7', title: 'Other client', client_id: 'client-2' })
];
const tasks = [
  { id: 't1', client_id: C, status: 'verified', impl_id: 'i1', title: 'Rewrite meta title', page_url: 'https://a.com/x', copy_paste_fix: '<title>New</title>', created_at: '2026-08-01T00:00:00Z' },
  { id: 't2', client_id: C, status: 'verified', title: 'Fix H1', page_url: 'https://a.com/z', fix_type: 'h1', created_at: '2026-08-20T00:00:00Z' },
  { id: 't3', client_id: C, status: 'open', title: 'Open task', created_at: '2026-08-20T00:00:00Z' },
  { id: 't4', client_id: C, status: 'verified', impl_id: 'i5', title: 'July fix', created_at: '2026-08-02T00:00:00Z' }
];

t('only delivered technical fixes for the client and month, oldest first', () => {
  const rows = collectLiveTechFixes({ implementations, tasks, clientId: C, monthKey: '2026-08' });
  eq(rows.map(r => r.change), ['Add canonical', 'Rewrite meta title', 'Fix H1'], 'changes');
});

t('statuses and linked task fix are carried through', () => {
  const rows = collectLiveTechFixes({ implementations, tasks, clientId: C, monthKey: '2026-08' });
  eq(rows[0].status, 'Handed to developer', 'handover');
  eq(rows[1].status, 'Live — verified on page', 'verified');
  eq(rows[1].fix, '<title>New</title>', 'fix from task');
});

t('a verified task whose impl row sits in another month is not double-counted', () => {
  const rows = collectLiveTechFixes({ implementations, tasks, clientId: C, monthKey: '2026-08' });
  eq(rows.some(r => r.change === 'July fix'), false, 'july fix absent in august');
  const july = collectLiveTechFixes({ implementations, tasks, clientId: C, monthKey: '2026-07' });
  eq(july.map(r => r.change), ['July fix'], 'july');
});

t('empty month gives no rows', () => {
  eq(collectLiveTechFixes({ implementations, tasks, clientId: C, monthKey: '2026-05' }).length, 0, 'rows');
});

t('csv quotes, guards formulas, and has a BOM + header', () => {
  const csv = liveFixesCsv([{ date: '2026-08-12T09:00:00Z', page_url: 'https://a.com', change: 'Say "hi", ok', fix_type: 'x', details: '=SUM(A1)', fix: 'a\nb', status: 's', implemented_by: '', verified_at: '' }]);
  if (!csv.startsWith('﻿Date,Page,Change')) throw new Error('header');
  if (!csv.includes('2026-08-12,')) throw new Error('date trimmed');
  if (!csv.includes('"Say ""hi"", ok"')) throw new Error('quotes');
  if (!csv.includes("'=SUM(A1)")) throw new Error('formula guard');
  if (!csv.includes('"a\nb"')) throw new Error('newline quoted');
});

t('filename', () => {
  eq(liveFixesFilename('Acme & Co.', '2026-08'), 'acme-co-technical-fixes-live-2026-08.csv', 'name');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
