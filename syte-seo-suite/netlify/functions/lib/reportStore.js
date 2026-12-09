// Persistence and Google access for the Report Autopilot, on the tables the
// Monthly Report page uses — so a server-built report opens there as the
// month's generated report.
import { REPORT_STATE_PREFIX } from './reportScan.js';
import { slimReportData } from '../../../src/modules/reports/keywordBuckets.js';
import { accessTokenFor } from './serverGsc.js';

// Direct Google API calls with a token minted from the stored refresh token.
// Installed as globalThis.__SYTE_GOOGLE_FETCH so src/modules/reports/
// reportData.js (and gsc.js) run unchanged on the server
// (see src/lib/googleServerAuth.js).
export function installServerGoogleFetch(supabase) {
  const tokens = new Map();
  globalThis.__SYTE_GOOGLE_FETCH = async (url, { method = 'GET', body = null } = {}, email) => {
    if (!tokens.has(email)) tokens.set(email, accessTokenFor(supabase, email));
    const token = await tokens.get(email);
    return fetch(url, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      signal: AbortSignal.timeout(45000)
    });
  };
}

// The month's work, from Supabase (the page reads the browser's copies).
export async function loadWork(supabase, client) {
  const [articles, tasks, aeo, impls] = await Promise.all([
    supabase.from('syte_suite_content_blogs').select('client_id, topic, keyword, output, generated_at, created_at').eq('client_id', client.id),
    supabase.from('syte_suite_tseo_tasks').select('client_id, status, priority, created_at').eq('client_id', client.id),
    supabase.from('syte_suite_aeo_results').select('client_id, url, optimizations, generated_at').eq('client_id', client.id),
    supabase.from('syte_suite_implementations').select('client_id, verification_status, implemented_at, created_at').eq('client_id', client.id)
  ]);
  return {
    // Only articles with content count as written.
    articles: (articles.data || []).filter(a => String(a.output || '').trim()).map(({ output, ...a }) => a),
    tasks: tasks.data || [], aeoResults: aeo.data || [], impls: impls.data || []
  };
}

export async function loadExistingReport(supabase, client, month) {
  const { data } = await supabase.from('syte_suite_report_generated_log')
    .select('id, generated_at').eq('client_id', client.id).eq('month', month).eq('report_type', 'seo').limit(1);
  return data?.[0] || null;
}

// Same upsert as dbUpsertGenerated in src/lib/supabase.js: one row per
// (client, month, report_type).
export async function saveGeneratedReport(supabase, row) {
  // Stored slim — the full keyword list made the write time out.
  const payload = { ...row, report_data: slimReportData(row.report_data), generated_at: new Date().toISOString() };
  await saveReportRowInParts(supabase, payload, () => loadExistingReport(supabase, { id: row.client_id }, row.month));
}

// The big JSON columns, written one statement each after the rest of the row.
export const LARGE_REPORT_COLUMNS = ['report_data', 'aeo_probe', 'microsite_json'];

// One report row in several small writes instead of one large one. A single
// statement carrying the email, the report page JSON and the report data (or
// the AEO results) together ran past Supabase's statement timeout when a few
// bulk runs saved at once, even after trimming and retrying. Now the row is
// written first with the large columns cleared (so an old report's data is
// never left next to a new email), then each large column on its own, each
// write retried on a timeout. findExisting() → { id } | null.
export async function saveReportRowInParts(supabase, payload, findExisting, opts = {}) {
  const table = () => supabase.from('syte_suite_report_generated_log');
  const large = LARGE_REPORT_COLUMNS.filter(c => payload[c] !== undefined && payload[c] !== null);
  const core = { ...payload };
  for (const c of large) core[c] = null;
  let id = null;
  let error = await withTimeoutRetry(async () => {
    const existing = await findExisting();
    if (existing) { id = existing.id; return (await table().update(core).eq('id', existing.id)).error; }
    const res = await table().insert(core).select('id').single();
    if (res.data?.id) id = res.data.id;
    return res.error;
  }, opts);
  if (error) throw new Error('Could not save the report: ' + error.message);
  if (!id) { const again = await findExisting(); id = again?.id || null; }
  if (!id) throw new Error('Could not save the report: the saved row could not be found again.');
  for (const c of large) {
    error = await withTimeoutRetry(async () => (await table().update({ [c]: payload[c] }).eq('id', id)).error, opts);
    if (error) throw new Error('Could not save the report (' + c.replace(/_/g, ' ') + '): ' + error.message);
  }
}

// A statement timeout is usually load (several reports saving at once), so
// it's worth another go or two after a pause. write() returns the
// Supabase error or null. Returns the last error, or null on success.
export async function withTimeoutRetry(write, { tries = 3, waitMs = 4000, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  let error = null;
  for (let i = 0; i < tries; i++) {
    error = await write();
    if (!error || !/statement timeout|timed out|timeout/i.test(error.message || '')) return error;
    if (i < tries - 1) await sleep(waitMs * (i + 1));
  }
  return error;
}

export async function saveReportCache(supabase, client, month, data) {
  const { data: rows } = await supabase.from('syte_suite_report_cache').select('id').eq('client_id', client.id).eq('month', month).limit(1);
  const payload = { client_id: client.id, month, data: slimReportData(data), fetched_at: new Date().toISOString() };
  if (rows?.[0]) await supabase.from('syte_suite_report_cache').update(payload).eq('id', rows[0].id);
  else await supabase.from('syte_suite_report_cache').insert(payload);
}

export async function loadReportState(supabase, clientId) {
  const { data } = await supabase.from('syte_suite_settings').select('data').eq('id', REPORT_STATE_PREFIX + clientId).maybeSingle();
  return data?.data?.client_id ? data.data : null;
}

export async function saveReportState(supabase, state) {
  const { error } = await supabase.from('syte_suite_settings')
    .upsert({ id: REPORT_STATE_PREFIX + state.client_id, data: state, updated_at: new Date().toISOString() });
  if (error) throw new Error('Could not save Report Autopilot state: ' + error.message);
}
