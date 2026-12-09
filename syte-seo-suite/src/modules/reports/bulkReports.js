// Bulk report generation — the pure rules behind the "Generate in bulk"
// panel on the Monthly Reports board. Each client's report is still built by
// the server's Report Autopilot (report-run-background / aeoreport-run-
// background), one run per client; this decides who can run, how far each
// run got, which ones failed and why, and which queued run starts next.
// No network, no DOM — test/bulkReports.test.mjs.

export const BULK_KINDS = {
  seo: {
    label: 'SEO', stateId: 'reportscan:', fn: 'report-run-background',
    active: ['queued', 'fetching', 'writing', 'checking'],
    // Google API quotas; each run takes a couple of minutes.
    parallel: 5
  },
  aeo: {
    label: 'AEO', stateId: 'aeoreport:', fn: 'aeoreport-run-background',
    active: ['queued', 'preparing', 'probing', 'writing', 'checking'],
    // Each run asks three AI engines several hundred questions for 30–60
    // minutes; more at once runs into their rate limits.
    parallel: 3
  }
};

// A run that hasn't written its state for this long has stopped.
export const STALL_MS = 25 * 60 * 1000;
// Netlify answers 202 before a background function starts; a launched run
// counts as running until its state shows up, for at most this long.
export const LAUNCH_GRACE_MS = 3 * 60 * 1000;

export const FAILED = ['failed', 'blocked', 'stalled'];

// Does this client get this report at all?
export function eligible(client, kind) {
  if (!client) return false;
  if (kind === 'aeo') return client.does_aeo !== false;
  return client.does_content !== false || client.does_technical !== false;
}

// What's known to be missing before a run starts — a run would only come
// back 'blocked'. null when nothing is obviously missing. Mirrors the first
// two checks of gscGuard.evaluateGscReadiness in server-auth mode, which is
// how the server runs.
export function preflight(client, kind) {
  if (kind !== 'seo') return null;
  if (!client?.gsc_property) return 'No Search Console property set (Edit Client → Google Connections)';
  if (!(client.gsc_account_email || client.google_account_email)) return 'No Google account connected for Search Console (Edit Client → Google Connections)';
  return null;
}

// Was a report of this kind generated for the month? Rows logged before the
// SEO/AEO split carry report_type 'full' and count as SEO.
export function hasGenerated(generatedRows, clientId, kind, month) {
  return (generatedRows || []).some(r =>
    r.client_id === clientId && r.month === month &&
    ((r.report_type || 'full') === kind || (kind === 'seo' && (r.report_type || 'full') === 'full')));
}

// Was a report of this kind for the month saved after `sinceMs`? Rows with
// no timestamp count, since they can't be shown to be older.
export function generatedAfter(generatedRows, clientId, kind, month, sinceMs) {
  return (generatedRows || []).some(r => {
    if (!hasGenerated([r], clientId, kind, month)) return false;
    const t = new Date(r.generated_at || r.created_at || r.updated_at || 0).getTime();
    return !t || t > sinceMs;
  });
}

// A run was blocked for something missing from the client record that has
// since been filled in (Search Console property or Google account added in
// Edit Client). Returns the note to show instead, or null if it still stands.
// Problems outside the client record (a Google account that needs
// reconnecting, an API error) aren't re-checked here: re-run to clear them.
export function blockerResolved(client, kind, error) {
  if (kind !== 'seo' || !error) return null;
  const msg = String(error);
  const noProperty = /no search console property/i.test(msg);
  const noAccount = /no google account (connected|bound)/i.test(msg);
  if (!noProperty && !noAccount) return null;
  if (preflight(client, kind)) return null;   // still missing something
  return (noProperty ? 'Search Console property' : 'Google account') + ' added since the last run — ready to generate';
}

// One client's status for one kind and month.
//   state     the client's run state row (or null)
//   launch    { at } when this page launched a run, { queued: true } while it
//             waits in the queue, { error } when the server refused the launch
// Returns { status, reason } where status is one of:
//   'na'        client doesn't get this report
//   'queued'    waiting in this page's queue for a free slot
//   'running'   a server run is in progress
//   'done'      the run built the report
//   'generated' a report exists (from any route) and no run says otherwise
//   'failed' | 'blocked' | 'stalled'   the run didn't produce a report
//   'missing'   nothing run yet and something it needs is missing
//   'pending'   nothing run yet
export function runStatus({ client, kind, month, state, generatedRows, launch, now = Date.now() }) {
  if (!eligible(client, kind)) return { status: 'na', reason: '' };
  if (launch?.queued) return { status: 'queued', reason: 'Waiting for a free slot' };
  if (launch?.error) return { status: 'failed', reason: launch.error };
  const K = BULK_KINDS[kind];
  const s = state && state.client_id === client.id && state.month === month ? state : null;
  const updated = s ? new Date(s.updated_at || s.started_at || 0).getTime() : 0;
  // A run this page just launched whose state hasn't been written yet.
  if (launch?.at && (!s || updated < launch.at)) {
    if (now - launch.at < LAUNCH_GRACE_MS) return { status: 'running', reason: 'Starting…' };
    return { status: 'failed', reason: 'The server never started the run.' };
  }
  if (s) {
    if (K.active.includes(s.status)) {
      if (now - updated >= STALL_MS) return { status: 'stalled', reason: 'The run stopped part-way' + (s.log?.length ? ' — last step: ' + s.log[s.log.length - 1] : '') };
      return { status: 'running', reason: s.log?.length ? s.log[s.log.length - 1] : s.status };
    }
    if (s.status === 'done') return { status: 'done', reason: '' };
    if (FAILED.includes(s.status) || K.active.includes(s.status)) {
      // A report built after this run went wrong (e.g. by hand from the
      // report page) settles it: the failure is history, not a to-do.
      if (generatedAfter(generatedRows, client.id, kind, month, updated)) return { status: 'generated', reason: '' };
    }
    if (s.status === 'blocked' || s.status === 'failed') {
      const fixed = blockerResolved(client, kind, s.error);
      if (fixed) return { status: 'pending', reason: fixed };
    }
    if (s.status === 'blocked') return { status: 'blocked', reason: s.error || 'Blocked' };
    if (s.status === 'failed') return { status: 'failed', reason: s.error || 'Stopped with an error' };
    // 'skipped' means a report already existed — fall through to that.
  }
  if (hasGenerated(generatedRows, client.id, kind, month)) return { status: 'generated', reason: '' };
  const missing = preflight(client, kind);
  if (missing) return { status: 'missing', reason: missing };
  return { status: 'pending', reason: '' };
}

export const isFailed = st => FAILED.includes(st?.status);
export const needsAttention = st => isFailed(st) || st?.status === 'missing';

// Which queued runs to start now: per kind, as many as fit under the
// parallel limit given how many are running. queue: [{ clientId, kind }],
// running: { seo: n, aeo: n }. Returns the entries to launch, queue order.
export function nextToLaunch(queue, running) {
  const free = {};
  for (const k of Object.keys(BULK_KINDS)) free[k] = Math.max(0, BULK_KINDS[k].parallel - (running?.[k] || 0));
  const out = [];
  for (const q of queue || []) {
    if (free[q.kind] > 0) { out.push(q); free[q.kind]--; }
  }
  return out;
}

// The clients a selection shortcut picks. rows: [{ client, statuses: { seo, aeo } }]
// for the kinds currently chosen.
export function pickIds(rows, which) {
  const pick = {
    all: r => Object.values(r.statuses).some(s => s.status !== 'na'),
    none: () => false,
    failed: r => Object.values(r.statuses).some(isFailed),
    attention: r => Object.values(r.statuses).some(needsAttention),
    notGenerated: r => Object.values(r.statuses).some(s => !['na', 'done', 'generated'].includes(s.status))
  }[which] || (() => false);
  return new Set(rows.filter(pick).map(r => r.client.id));
}

// How many runs of a kind are in progress on the server, counting runs this
// page launched whose state hasn't appeared yet. states: { clientId: state },
// launches: { clientId: launchedAtMs }.
export function countRunning(kind, states, launches, now = Date.now()) {
  const K = BULK_KINDS[kind];
  const ids = new Set([...Object.keys(states || {}), ...Object.keys(launches || {})]);
  let n = 0;
  for (const id of ids) {
    const s = states?.[id];
    const at = launches?.[id];
    const updated = s ? new Date(s.updated_at || s.started_at || 0).getTime() : 0;
    if (at && (!s || updated < at)) { if (now - at < LAUNCH_GRACE_MS) n++; continue; }
    if (s && K.active.includes(s.status) && now - updated < STALL_MS) n++;
  }
  return n;
}
