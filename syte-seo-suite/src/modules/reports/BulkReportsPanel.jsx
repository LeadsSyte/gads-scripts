import React, { useState, useEffect, useMemo, useRef } from 'react';
import { create } from 'zustand';
import { supabase } from '../../lib/supabase.js';
import { proxyAuthHash } from '../cms/proxyAuth.js';
import { monthKeyLabel } from './reportMonths.js';
import {
  BULK_KINDS, runStatus, isFailed, needsAttention, nextToLaunch, countRunning, pickIds, eligible
} from './bulkReports.js';

// "Generate in bulk" on the Monthly Reports board: tick any set of clients
// (select all, untick a few, re-tick the ones that failed …) and the server's
// Report Autopilot builds each one's report, a few at a time. Clients whose
// run was blocked (no Search Console access) or failed are highlighted with
// the reason, and "Select failed" picks exactly those for another go.
// Nothing is sent to the client; reports land in "Generated" for review.

const ACCENT = '#a78bfa';
const POLL_MS = 8000;

// Lives outside the component so the queue keeps going while the operator
// opens a single report and comes back to the board.
const useBulk = create((set, get) => ({
  states: { seo: {}, aeo: {} },     // kind → clientId → run state
  launches: { seo: {}, aeo: {} },   // kind → clientId → { at, month } | { queued, month } | { error, month }
  queue: [],                        // [{ clientId, kind, month, force }]
  loadErr: '',
  timer: null,
  pumping: false,

  async refresh() {
    if (!supabase) return;
    try {
      const states = { seo: {}, aeo: {} };
      await Promise.all(Object.entries(BULK_KINDS).map(async ([kind, K]) => {
        const { data, error } = await supabase.from('syte_suite_settings').select('data').like('id', K.stateId + '%');
        if (error) throw error;
        for (const r of data || []) if (r.data?.client_id) states[kind][r.data.client_id] = r.data;
      }));
      set({ states, loadErr: '' });
    } catch (e) {
      set({ loadErr: 'Could not read run status: ' + (e?.message || String(e)) });
    }
  },

  enqueue(entries) {
    const { queue, launches } = get();
    const key = e => e.kind + ':' + e.clientId;
    const fresh = entries.filter(e => !queue.some(q => key(q) === key(e)));
    const next = { seo: { ...launches.seo }, aeo: { ...launches.aeo } };
    for (const e of fresh) next[e.kind][e.clientId] = { queued: true, month: e.month };
    set({ queue: [...queue, ...fresh], launches: next });
    get().pump();
  },

  // Drop runs that haven't started yet.
  cancelQueued() {
    const { queue, launches } = get();
    const next = { seo: { ...launches.seo }, aeo: { ...launches.aeo } };
    for (const q of queue) delete next[q.kind][q.clientId];
    set({ queue: [], launches: next });
  },

  async pump() {
    if (get().pumping) return;
    set({ pumping: true });
    try {
      await get().refresh();
      const { states, launches, queue } = get();
      const now = Date.now();
      const running = {};
      for (const kind of Object.keys(BULK_KINDS)) {
        const ats = {};
        for (const [id, l] of Object.entries(launches[kind])) if (l?.at) ats[id] = l.at;
        running[kind] = countRunning(kind, states[kind], ats, now);
      }
      const go = nextToLaunch(queue, running);
      if (go.length) {
        const auth = await proxyAuthHash();
        for (const q of go) {
          let outcome;
          try {
            const res = await fetch('/.netlify/functions/' + BULK_KINDS[q.kind].fn, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Suite-Auth': auth },
              body: JSON.stringify({ clientId: q.clientId, month: q.month, force: q.force, notify: false })
            });
            outcome = res.status === 202
              ? { at: Date.now(), month: q.month }
              : { error: 'The server refused the run (' + res.status + ').', month: q.month };
          } catch (e) {
            outcome = { error: 'Could not reach the server: ' + (e?.message || String(e)), month: q.month };
          }
          set(s => ({
            queue: s.queue.filter(x => !(x.kind === q.kind && x.clientId === q.clientId)),
            launches: { ...s.launches, [q.kind]: { ...s.launches[q.kind], [q.clientId]: outcome } }
          }));
        }
      }
    } finally {
      set({ pumping: false });
      get().schedule();
    }
  },

  // Keep polling while anything is queued or running; stop otherwise.
  schedule() {
    const { queue, states, launches, timer } = get();
    const now = Date.now();
    const busy = queue.length > 0 || Object.keys(BULK_KINDS).some(kind => {
      const ats = {};
      for (const [id, l] of Object.entries(launches[kind])) if (l?.at) ats[id] = l.at;
      return countRunning(kind, states[kind], ats, now) > 0;
    });
    if (busy && !timer) set({ timer: setInterval(() => get().pump(), POLL_MS) });
    if (!busy && timer) { clearInterval(timer); set({ timer: null }); }
  }
}));

const COLORS = {
  done: 'var(--green)', generated: 'var(--green)',
  running: ACCENT, queued: 'var(--text-muted)', pending: 'var(--text-muted)', na: 'var(--text-muted)',
  failed: 'var(--red)', blocked: 'var(--red)', stalled: 'var(--red)', missing: 'var(--orange, #e8a33d)'
};
const LABELS = {
  done: 'Built', generated: 'Generated', running: 'Running', queued: 'Queued', pending: 'Not generated',
  na: '—', failed: 'Failed', blocked: 'Blocked', stalled: 'Stopped', missing: 'Needs set-up'
};

export default function BulkReportsPanel({ clients, month, generated, onChanged }) {
  const { states, launches, queue, loadErr } = useBulk();
  const [kinds, setKinds] = useState({ seo: true, aeo: false });
  const [selected, setSelected] = useState(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const [open, setOpen] = useState(true);
  const headerBox = useRef(null);

  useEffect(() => { useBulk.getState().pump(); }, []);
  useEffect(() => { setSelected(new Set()); setConfirming(false); }, [month]);

  const now = Date.now();
  const chosenKinds = Object.keys(BULK_KINDS).filter(k => kinds[k]);
  const rows = useMemo(() => (clients || []).map(client => {
    const statuses = {};
    for (const kind of chosenKinds) {
      const l = launches[kind][client.id];
      statuses[kind] = runStatus({
        client, kind, month, state: states[kind][client.id], generatedRows: generated,
        launch: l && l.month === month ? l : null, now
      });
    }
    return { client, statuses };
  }).filter(r => Object.values(r.statuses).some(s => s.status !== 'na')),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [clients, month, generated, states, launches, kinds.seo, kinds.aeo]);

  // Tell the board when a run finishes, so its cards move to Generated.
  const doneKey = rows.map(r => Object.values(r.statuses).filter(s => s.status === 'done').length).join('');
  const firstDone = useRef(true);
  useEffect(() => { if (firstDone.current) { firstDone.current = false; return; } onChanged?.(); }, [doneKey]);

  const ids = new Set(rows.map(r => r.client.id));
  const sel = new Set([...selected].filter(id => ids.has(id)));
  const allOn = rows.length > 0 && sel.size === rows.length;
  useEffect(() => { if (headerBox.current) headerBox.current.indeterminate = sel.size > 0 && !allOn; });

  const count = st => rows.filter(r => Object.values(r.statuses).some(st)).length;
  const nFailed = count(isFailed);
  const nAttention = count(needsAttention);
  const nRunning = count(s => s.status === 'running' || s.status === 'queued');
  const nBuilt = rows.filter(r => Object.values(r.statuses).every(s => ['na', 'done', 'generated'].includes(s.status))).length;

  function toggle(id) {
    const next = new Set(sel);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }
  const pick = which => setSelected(pickIds(rows, which));

  // What a click on Generate would start: each selected client × each chosen
  // kind it's eligible for and that isn't already queued or running.
  const planned = [];
  for (const r of rows) {
    if (!sel.has(r.client.id)) continue;
    for (const kind of chosenKinds) {
      const st = r.statuses[kind];
      if (!eligible(r.client, kind) || st.status === 'running' || st.status === 'queued') continue;
      planned.push({ clientId: r.client.id, kind, month });
    }
  }
  const plannedAeo = planned.filter(p => p.kind === 'aeo').length;

  function generate(force) {
    setConfirming(false);
    useBulk.getState().enqueue(planned.map(p => ({ ...p, force })));
    setSelected(new Set());
  }

  const btn = { fontSize: 11, padding: '4px 10px' };
  return (
    <div className="card" style={{ borderLeft: '4px solid ' + ACCENT, marginBottom: 20 }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong>Generate in bulk · {monthKeyLabel(month)}</strong>
          <div className="muted" style={{ fontSize: 12 }}>
            Tick the clients to build; the server builds each report ({BULK_KINDS.seo.parallel} SEO / {BULK_KINDS.aeo.parallel} AEO at a time)
            and they land in "Generated" for review. Nothing goes to the client.
          </div>
        </div>
        <button className="ghost" style={btn} onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Show'}</button>
      </div>

      {open && (<>
        <div className="row" style={{ gap: 14, marginTop: 10, flexWrap: 'wrap', fontSize: 12, alignItems: 'center' }}>
          <span className="muted">Reports:</span>
          {Object.entries(BULK_KINDS).map(([k, K]) => (
            <label key={k} style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!kinds[k]} style={{ width: 'auto', margin: 0 }}
                onChange={e => setKinds(v => ({ ...v, [k]: e.target.checked }))} />
              {K.label}{k === 'aeo' && <span className="muted">(30–60 min each, costs API money)</span>}
            </label>
          ))}
          <span className="muted" style={{ marginLeft: 'auto' }}>
            {rows.length} clients · {nBuilt} built · {nRunning} running · <span style={{ color: nAttention ? 'var(--red)' : undefined }}>{nAttention} need attention</span>
          </span>
        </div>

        <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
          <button className="ghost" style={btn} onClick={() => pick('all')}>Select all</button>
          <button className="ghost" style={btn} onClick={() => pick('none')} disabled={sel.size === 0}>Clear</button>
          <button className="ghost" style={btn} onClick={() => pick('notGenerated')}>Select not generated</button>
          <button className="ghost" style={{ ...btn, color: nFailed ? 'var(--red)' : undefined, borderColor: nFailed ? 'var(--red)' : undefined }}
            onClick={() => pick('failed')} disabled={nFailed === 0}>
            Select failed ({nFailed})
          </button>
          <div style={{ marginLeft: 'auto' }} className="row">
            {queue.length > 0 && (
              <button className="ghost" style={btn} onClick={() => useBulk.getState().cancelQueued()}>
                Cancel {queue.length} waiting
              </button>
            )}
            {!confirming && (
              <button className="primary" disabled={planned.length === 0} onClick={() => setConfirming(true)}
                style={{ ...btn, background: ACCENT, borderColor: ACCENT, color: '#0a0a0c' }}>
                Generate {planned.length || ''} selected
              </button>
            )}
          </div>
        </div>

        {confirming && planned.length > 0 && (
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap', fontSize: 12 }}>
            <span>
              Build {planned.length} report{planned.length === 1 ? '' : 's'} for {monthKeyLabel(month)}
              {plannedAeo > 0 && ` (${plannedAeo} AEO — several hundred AI questions each)`}? If a report for that month already exists:
            </span>
            <button className="ghost" style={btn} onClick={() => generate(false)}>Keep it (skip)</button>
            <button className="primary" style={{ ...btn, background: ACCENT, borderColor: ACCENT, color: '#0a0a0c' }} onClick={() => generate(true)}>Replace it</button>
            <button className="ghost" style={btn} onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        )}

        {queue.length > 0 && (
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            {queue.length} waiting to start. Keep the suite open until they've started — runs already started carry on on the server either way.
          </div>
        )}
        {loadErr && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{loadErr}</div>}

        <div style={{ marginTop: 12, maxHeight: 420, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ position: 'sticky', top: 0, background: 'var(--bg-card, var(--bg))', textAlign: 'left' }}>
                <th style={{ padding: '6px 8px', width: 28 }}>
                  <input ref={headerBox} type="checkbox" checked={allOn} style={{ width: 'auto', margin: 0 }}
                    aria-label="Select all clients" onChange={() => pick(allOn ? 'none' : 'all')} />
                </th>
                <th style={{ padding: '6px 8px' }}>Client</th>
                {chosenKinds.map(k => <th key={k} style={{ padding: '6px 8px' }}>{BULK_KINDS[k].label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ client, statuses }) => {
                const bad = Object.values(statuses).some(needsAttention);
                return (
                  <tr key={client.id} onClick={() => toggle(client.id)}
                    style={{ cursor: 'pointer', borderTop: '1px solid var(--border)', background: bad ? 'rgba(239,68,68,.07)' : undefined }}>
                    <td style={{ padding: '6px 8px' }}>
                      <input type="checkbox" checked={sel.has(client.id)} readOnly style={{ width: 'auto', margin: 0 }}
                        aria-label={'Select ' + client.name} />
                    </td>
                    <td style={{ padding: '6px 8px', fontWeight: 500 }}>{client.name}</td>
                    {chosenKinds.map(k => {
                      const st = statuses[k];
                      return (
                        <td key={k} style={{ padding: '6px 8px', verticalAlign: 'top' }}>
                          <span style={{ color: COLORS[st.status], fontWeight: needsAttention(st) ? 600 : 400 }}>{LABELS[st.status]}</span>
                          {st.reason && st.status !== 'na' && (
                            <div style={{ fontSize: 11, color: needsAttention(st) ? COLORS[st.status] : 'var(--text-muted)', maxWidth: 420 }}>{st.reason}</div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={2 + chosenKinds.length} className="muted" style={{ padding: 10 }}>
                  {chosenKinds.length ? 'No clients get these reports.' : 'Choose SEO and/or AEO above.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </>)}
    </div>
  );
}
