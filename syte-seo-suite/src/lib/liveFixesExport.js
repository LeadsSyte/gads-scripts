// "What went live this month" — the technical SEO changes for one client in
// one month that were approved and are live on the site, as a download.
//
// Source of truth is the permanent implementations log
// (syte_suite_implementations, module 'technical'): Tech Autopilot writes a
// row when it applies a fix, and the task board writes one when a fix is
// marked done/verified. Only DELIVERED rows count (verified on the live page,
// or handed to the client's developer — see deliveryStatus.js); pending,
// failed and undone changes are left out.
//
// The task board's "Verify" writes its impl row best-effort, so a task can be
// verified with no row behind it. Those tasks are added too, the same way
// technicalPipelineStatus counts them, so the download matches the month's
// "Verified on Site" figure.
//
// Months are UTC YYYY-MM on implemented_at (falling back to created_at) —
// the same bucketing the Technical SEO and Approvals dashboards use.
//
// Pure and dependency-free so it runs under plain node (test/liveFixesExport.test.mjs).

import { isDelivered, isHandoverStatus } from './deliveryStatus.js';

const monthOf = v => String(v || '').slice(0, 7);
const norm = s => String(s || '').trim().toLowerCase().replace(/\/+$/, '');

export function collectLiveTechFixes({ implementations = [], tasks = [], clientId, monthKey }) {
  const clientTasks = (tasks || []).filter(t => t.client_id === clientId);
  const taskByImpl = new Map(clientTasks.filter(t => t.impl_id).map(t => [t.impl_id, t]));

  const rows = [];
  const seen = new Set();
  for (const i of implementations || []) {
    if (i.client_id !== clientId || i.module !== 'technical') continue;
    if (!isDelivered(i.verification_status)) continue;
    const when = i.implemented_at || i.created_at;
    if (monthOf(when) !== monthKey) continue;
    const task = taskByImpl.get(i.id) ||
      clientTasks.find(t => norm(t.page_url) === norm(i.page_url) && norm(t.title) === norm(i.title));
    if (task) seen.add(task.id);
    rows.push({
      date: when || '',
      page_url: i.page_url || task?.page_url || '',
      change: i.title || task?.title || '',
      fix_type: i.change_type || task?.fix_type || '',
      details: i.description || '',
      fix: task?.copy_paste_fix || '',
      status: isHandoverStatus(i.verification_status) ? 'Handed to developer' : 'Live — verified on page',
      implemented_by: i.implemented_by || '',
      verified_at: i.verified_at || ''
    });
  }

  for (const t of clientTasks) {
    if (t.status !== 'verified' || seen.has(t.id)) continue;
    if (t.impl_id && (implementations || []).some(i => i.id === t.impl_id)) continue; // its row exists, just not delivered/this month
    if (monthOf(t.created_at) !== monthKey) continue;
    rows.push({
      date: t.created_at || '',
      page_url: t.page_url || '',
      change: t.title || '',
      fix_type: t.fix_type || '',
      details: t.description || '',
      fix: t.copy_paste_fix || '',
      status: 'Live — verified on page',
      implemented_by: t.assignee || '',
      verified_at: ''
    });
  }

  return rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

const COLUMNS = [
  ['date', 'Date'],
  ['page_url', 'Page'],
  ['change', 'Change'],
  ['fix_type', 'Type'],
  ['details', 'Details (before → after)'],
  ['fix', 'Fix applied'],
  ['status', 'Status'],
  ['implemented_by', 'Implemented by'],
  ['verified_at', 'Verified on']
];

function csvCell(v) {
  let s = String(v ?? '');
  // Keep spreadsheet apps from treating page text as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const day = v => (v ? String(v).slice(0, 10) : '');

// CSV with a BOM so Excel opens the → and accented characters correctly.
export function liveFixesCsv(rows) {
  const lines = [COLUMNS.map(c => c[1]).join(',')];
  for (const r of rows) {
    lines.push(COLUMNS.map(([k]) => csvCell(k === 'date' || k === 'verified_at' ? day(r[k]) : r[k])).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export function liveFixesFilename(clientName, monthKey) {
  const slug = String(clientName || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'client';
  return `${slug}-technical-fixes-live-${monthKey}.csv`;
}
