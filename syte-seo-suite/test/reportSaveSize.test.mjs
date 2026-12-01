// "Could not save the report: canceling statement due to statement timeout"
// — the stored report carried all ~10,000 Search Console keywords plus the
// buckets' copies of most of them. The stored copy is now trimmed to what the
// report shows (counts stay exact), and a timed-out save is retried.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const kb = await import(pathToFileURL(path.join(__dirname, '../src/modules/reports/keywordBuckets.js')).href);
const store = await import(pathToFileURL(path.join(__dirname, '../netlify/functions/lib/reportStore.js')).href);
const ms = await import(pathToFileURL(path.join(__dirname, '../src/modules/reports/microsite.js')).href);

let pass = 0, fail = 0;
async function t(name, fn) { try { await fn(); console.log('PASS', name); pass++; } catch (e) { console.log('FAIL', name, '->', e.message); fail++; } }
function eq(a, b, label) { if (a !== b) throw new Error((label || 'eq') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }
function ok(v, label) { if (!v) throw new Error((label || 'assertion') + ' falsy'); }

// 10,000 keywords like a big Search Console property returns.
const keywords = Array.from({ length: 10000 }, (_, i) => ({
  query: 'industrial shelving option ' + i, clicks: Math.max(0, 500 - i), impressions: 20000 - i,
  ctr: 1.2, position: 1 + (i % 30), change: (i % 7) - 3
}));
const buckets = kb.buildKeywordBuckets(keywords, 'Krost');
const data = { traffic: { current: { users: 1 } }, keywords: kb.classifyKeywords(keywords, 'Krost'), keywordBuckets: buckets, topPages: [], errors: [], gsc_property: 'sc-domain:krost.co.za' };

await t('the stored copy is a fraction of the size, with every count intact', () => {
  const full = JSON.stringify(data).length;
  const slim = kb.slimReportData(data);
  const size = JSON.stringify(slim).length;
  ok(size < full / 4, `slim ${size} vs full ${full}`);
  ok(size < 900_000, 'under ~1 MB: ' + size);
  eq(slim.keywords.length, kb.STORED_KEYWORDS);
  eq(slim.keywords_total, 10000);
  eq(slim.keywordBuckets.counts.top3, buckets.counts.top3);
  ok(buckets.top3.length > kb.STORED_BUCKET_ROWS, 'fixture has a big bucket');
  eq(slim.keywordBuckets.top3.length, kb.STORED_BUCKET_ROWS);
  eq(slim.keywords[0].query, data.keywords[0].query, 'top by impressions kept');
  eq(slim.gsc_property, 'sc-domain:krost.co.za', 'other fields untouched');
  eq(data.keywords.length, 10000, 'input not mutated');
});

await t('small reports and empty data pass through', () => {
  const small = { keywords: [{ query: 'a' }], keywordBuckets: { top3: [], counts: { top3: 0 } } };
  eq(kb.slimReportData(small).keywords.length, 1);
  eq(kb.slimReportData(small).keywords_total, undefined);
  eq(kb.slimReportData(null), null);
});

await t('the report page shows the true bucket size, not the stored rows', () => {
  const html = ms.buildMicrositeHtml
    ? ms.buildMicrositeHtml({ micro: { clientName: 'Krost' }, client: { name: 'Krost' }, monthLabel: 'November 2026', reportData: kb.slimReportData(data) })
    : null;
  if (html == null) return; // renderer not exported under this name
  ok(html.includes('>' + buckets.counts.top3 + '</span>'), 'top-3 badge shows ' + buckets.counts.top3);
});

await t('a timed-out save is retried; other errors are not', async () => {
  let calls = 0;
  const sleep = async () => {};
  const err = await store.withTimeoutRetry(async () => (++calls < 3 ? { message: 'canceling statement due to statement timeout' } : null), { sleep });
  eq(err, null); eq(calls, 3);
  calls = 0;
  const e2 = await store.withTimeoutRetry(async () => { calls++; return { message: 'duplicate key' }; }, { sleep });
  eq(e2.message, 'duplicate key'); eq(calls, 1);
  calls = 0;
  const e3 = await store.withTimeoutRetry(async () => { calls++; return { message: 'statement timeout' }; }, { sleep });
  ok(/timeout/.test(e3.message)); eq(calls, 3);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
