import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useClients } from '../../store/useClients.js';
import { claudeComplete, extractJSON } from '../../lib/anthropic.js';
import { previousMonthKey, monthKeyLabel } from './reportMonths.js';
import { listAeoSnapshots, logReportSent, logReportGenerated, getGeneratedReport, getCachedReportData, setCachedReportData, persistAeoRuns, saveAeoSnapshot, latestEarlierAeoProbe, updateClientFields } from '../../lib/supabase.js';
import {
  ALICE_SEO_SYSTEM, MICROSITE_SEO_SYSTEM, QA_SEO_SYSTEM,
  ALICE_AEO_SYSTEM, MICROSITE_AEO_SYSTEM, QA_AEO_SYSTEM,
  buildAlicePayload, getWorkSummary, buildAeoPayload
} from './reportPrompts.js';
import { buildMicrositeHtml, downloadMicrosite, downloadMicrositePdf } from './microsite.js';
import { sanitizeEmail } from './sanitize.js';
import { probeCandidatesFromGSC, groundedProbeSet } from './keywordBuckets.js';
import { parseProbes, migrateClientProbes, addProbes, probesToProbeList } from './aeoProbes.js';
import { buildGoldProbesForClient } from './gridProfile.js';
import { groundClientForAeo } from './grounding.js';

function gscKeywordStrings(reportData) {
  return (reportData?.keywords || [])
    .map(k => (typeof k === 'string' ? k : (k?.query || k?.keyword || '')))
    .map(s => String(s).trim()).filter(Boolean);
}

// Ground a client's probe set in a strategic, buyer-intent GOLD GRID derived
// from their website (LLM extraction) + Search Console + competitors. The
// decision logic (upgrade to gold, retire old junk, never shrink the active
// set) lives in the pure, unit-tested grounding module; here we just wire in the
// browser-coupled builder and a GSC-derived fallback set.
async function groundClientGold(c, reportData) {
  if (!c) return c;
  const kws = gscKeywordStrings(reportData);
  const competitors = (c.competitors || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  const fallbackSet = kws.length
    ? groundedProbeSet(probeCandidatesFromGSC(reportData.keywords, c.name, { limit: 40 }), { geo: c.location || c.market, competitors, limit: 24 })
    : [];
  const res = await groundClientForAeo(c, { gscQueries: kws, buildGold: buildGoldProbesForClient, fallbackSet });
  return res.client;
}
import { runSnapshot, snapshotPreflight } from './aeoRunner.js';
import { CORE_ENGINE_IDS, ALL_ENGINES } from './aeoEngines.js';
import { SETTINGS_EVENT } from '../../lib/settings.js';
import { compareSnapshots, rankBrandWithCompetitors, normalizeSnapshot } from './aeoCompare.js';
import { withoutBrandedPrompts } from './probeRelevance.js';
import { ensureToken, SCOPES, getToken, switchAccount, silentRefresh, getCurrentEmail, getTokenForEmail, TOKEN_EVENT } from '../technical/googleAuth.js';
import { serverAuthEnabled } from '../../lib/googleServerAuth.js';
import { fetchReportData } from './reportData.js';
import { evaluateGscReadiness } from './gscGuard.js';
import { parseAliceOutput, formFromReportData, generateSeoReport, generateAeoReport } from './reportGenerate.js';
import ReportAutopilotPanel from './ReportAutopilotPanel.jsx';
import { REPORT_DATA_VERSION } from './reportDataVersion.js';
import { preserveImportedGsc, GSC_IMPORT_SOURCE } from './gscImport.js';
import GscCsvImport from './GscCsvImport.jsx';
import ReportDashboard from './ReportDashboard.jsx';

const ACCENT = '#a78bfa';

// Cap for the live AEO probe that runs inside "Generate Full Report" when a
// client has no saved snapshot for the month. Each query is swept across
// every engine × iterations as live LLM calls, so an uncapped run over a
// large probe-query list takes many minutes and looks like a frozen tab.
const LIVE_PROBE_MAX_QUERIES = 25;

// Hard ceiling on the HTML we'll inline into the microsite preview iframe.
// A srcDoc iframe renders on the SAME main thread as the app, so a multi-MB
// document locks the whole tab while it parses + lays out. A freshly built
// microsite is well under this, but a persisted microsite_html_override is a
// raw stored blob that bypasses the in-builder row caps — one saved before
// those caps existed can be many MB and freeze the report view on load.
// Above this size we don't inline it; we offer download / rebuild instead.
const MAX_INLINE_REPORT_HTML = 1_800_000;

// Reports always default to the PREVIOUS month (you're reporting on last
// month's work). Shared with the Reports dashboard so the month a report is
// logged under is always the month the dashboard looks for.
const previousMonth = previousMonthKey;
const monthLabel = monthKeyLabel;

// Turn a probe result's per-engine health into human-readable warning lines
// so a timed-out / rate-limited / bad-key engine is visible in the UI instead
// of silently showing up as "0% visibility". Reads the engine_health map that
// runSnapshot returns ({ [id]: { label, runs, errors, sample_error, all_failed } }).
function summarizeProbeIssues(probe) {
  const out = [];
  // Degenerate probe set: too few queries actually ran, which means the
  // strategic grid did not build (site/LLM/GSC signal missing) and the report
  // fell back to a thin set. Flag it up front, independent of engine health.
  const qCount = probe?.per_query?.length || 0;
  if (qCount > 0 && qCount < 12) {
    out.push(`Only ${qCount} probe queries ran — the strategic grid likely did not build. Check the client website URL and Search Console connection, then re-run (expected 20+ queries).`);
  }
  // Engine coverage: which of the core engines actually returned data. A run
  // that only covers Claude (the built-in key) — because ChatGPT/Gemini keys
  // weren't on the device that ran it — is easy to miss, so flag it explicitly.
  const used = new Set(probe?.engines_used || []);
  if (used.size > 0) {
    const missing = CORE_ENGINE_IDS.filter(id => !used.has(id));
    if (missing.length) {
      const labels = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' };
      out.push(`Only ${used.size} of 3 engines returned data (${[...used].join(', ')}). ${missing.map(id => labels[id] || id).join(' and ')} did not run — ${missing.includes('claude') ? 'Claude uses ANTHROPIC_API_KEY from the Netlify environment, so see the Claude line below for the reason; ' : ''}${missing.some(id => id !== 'claude') ? 'for ChatGPT/Gemini either no API key on the device that generated this snapshot or the engine failed (add the key in Suite Settings); ' : ''}re-run the AEO snapshot for a full cross-engine picture.`);
    }
  }
  const health = probe?.engine_health;
  if (!health) return out;
  for (const h of Object.values(health)) {
    if (!h.search_fallback) continue;
    const why = String(h.search_fallback_reason || '').replace(/^Claude 400\s*/, '').slice(0, 220);
    out.push(`${h.label || 'Claude'}: Anthropic refused the web search tool${why ? ` ("${why}")` : ''}, so ${h.search_fallback} answer${h.search_fallback === 1 ? '' : 's'} came from Claude without live search — brand mentions and rankings are counted, but there are no Claude citations. The quoted reason is Anthropic's own; if it says web search is disabled, turn it on for the organisation that owns ANTHROPIC_API_KEY (Anthropic Console → Settings), then re-run.`);
  }
  const engines = Object.values(health);
  const failing = engines.filter(h => h.errors > 0);
  if (!failing.length) return out;

  const withData = engines.filter(h => h.runs > 0 && !h.all_failed).length;
  if (engines.length > 0 && withData === 0) {
    out.push('Every AI engine failed to respond — the AEO numbers below are all zero because no engine returned data, not because visibility is actually zero.');
  }
  for (const h of failing) {
    const sample = (h.sample_error || 'failed').trim();
    const reason = /timed out/i.test(sample) ? 'timed out'
      : /\b(401|403)\b|unauthor|invalid.*key|x-api-key/i.test(sample)
        ? (h.engine === 'claude' || /claude/i.test(h.label || '')
          ? 'auth failed — the ANTHROPIC_API_KEY in the Netlify environment was rejected (rotate it in Netlify → Site configuration → Environment variables, then redeploy)'
          : 'auth failed (check API key in Suite Settings)')
      : /\b429\b|rate.?limit|quota/i.test(sample) ? 'rate limited / quota exhausted'
      : /credit balance|billing|purchase credits/i.test(sample)
        ? (h.engine === 'claude' || /claude/i.test(h.label || '')
          ? 'the Anthropic account behind ANTHROPIC_API_KEY (Netlify env) is out of credit — top it up in the Anthropic Console → Billing, then re-run the AEO snapshot'
          : 'out of credit / billing issue with the provider account')
      : /web.?search/i.test(sample) && /\b400\b/.test(sample)
        ? 'Anthropic rejected the web search tool ("' + sample.replace(/^.*?\b400\b\s*/, '').slice(0, 200) + '") — make sure web search is enabled for the organisation that owns ANTHROPIC_API_KEY (Anthropic Console → Settings), then re-run'
      : /\b400\b/.test(sample) ? 'bad request — ' + sample.replace(/^.*?\b400\b\s*/, '').slice(0, 200)
      : sample.slice(0, 120);
    const label = h.label || 'Engine';
    out.push(`${label}: ${reason}${h.all_failed ? ' — no usable responses' : ` (${h.errors} of ${h.runs} probes failed)`}`);
  }
  return out;
}

function fmtEta(ms) {
  if (!isFinite(ms) || ms <= 0) return '';
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `~${m}m ${s % 60}s left` : `~${s}s left`;
}

// The month's saved SEO and AEO reports. Rows logged before the SEO/AEO
// split carry report_type 'full' and stand in for the SEO report.
async function loadSavedPair(clientId, month) {
  const [seo, full, aeo] = await Promise.all([
    getGeneratedReport(clientId, month, 'seo').catch(() => null),
    getGeneratedReport(clientId, month, 'full').catch(() => null),
    getGeneratedReport(clientId, month, 'aeo').catch(() => null)
  ]);
  return { seo: seo || full || null, aeo: aeo || null };
}

export default function MonthlyReport({ initialMonth }) {
  const client = useClients(s => s.current());
  const saveClient = useClients(s => s.save);
  const loadClients = useClients(s => s.load);
  // Opens on the month the dashboard was showing, so a report generated from
  // a card is logged under the month the operator was looking at.
  const [month, setMonth] = useState(initialMonth || previousMonth());
  // Bumped when the Report Autopilot finishes, to load the report it saved.
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState({});
  const [algContext, setAlgContext] = useState('');
  const [aeoSnap, setAeoSnap] = useState(null);
  const [workSummary, setWorkSummary] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | fetching | alice | micro | qa | review
  const [aeoProgress, setAeoProgress] = useState(null); // { index, total, engine, query, iteration, iterations }
  const [err, setErr] = useState('');
  const [fetchStatus, setFetchStatus] = useState('');
  const [email, setEmail] = useState({ subject: '', body: '' });
  const [microJson, setMicroJson] = useState(null);
  const [qa, setQa] = useState(null);
  const [sent, setSent] = useState(false);
  const [showMicroFull, setShowMicroFull] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [liveAeoProbe, setLiveAeoProbe] = useState(null);
  const [previousAeoSnap, setPreviousAeoSnap] = useState(null);
  const [aeoOnly, setAeoOnly] = useState(false);
  // Bumped on every saved-token change so the Search Console readiness gate
  // re-evaluates after a silent refresh or an explicit sign-in.
  const [tokenVersion, setTokenVersion] = useState(0);
  const [probeWarnings, setProbeWarnings] = useState([]);
  // Set when a generated report could not be written to the shared database.
  // It used to fail silently, so a report the operator had just watched being
  // built simply never appeared on the Reports board.
  const [saveWarning, setSaveWarning] = useState('');
  // Bumped when suite settings change (e.g. remote key hydration lands after
  // this view is already open) so the pre-run engine-coverage notice, which
  // reads engine isConfigured() inline, re-evaluates.
  const [, setSettingsTick] = useState(0);
  useEffect(() => {
    const onSettings = () => setSettingsTick(t => t + 1);
    window.addEventListener(SETTINGS_EVENT, onSettings);
    return () => window.removeEventListener(SETTINGS_EVENT, onSettings);
  }, []);
  // In-place visual editing state. When set, renders verbatim instead of
  // rebuilding from microJson — that's how operator edits to copy/figures
  // survive download / PDF / saved-report reload.
  const [htmlOverride, setHtmlOverride] = useState(null);
  const [editingMicro, setEditingMicro] = useState(false);
  const microIframeRef = useRef(null);
  // Guards autoFetchMetrics against re-entrancy. Auth (ensureToken /
  // silentRefresh) persists tokens, which dispatches TOKEN_EVENT, which the
  // listener below turns back into an autoFetchMetrics(force) call — and the
  // listener reads a stale fetchStatus closure, so that fed back on itself
  // into a loop that re-popped the Google auth tab and froze the report view.
  const fetchInFlightRef = useRef(false);
  const probeStartRef = useRef(0); // wall-clock start of the AEO probe, for ETA

  const [savedReportLoaded, setSavedReportLoaded] = useState(false);
  // This month's saved reports, one per type: { seo, aeo } (rows or null).
  const [savedReports, setSavedReports] = useState({ seo: null, aeo: null });

  // When client / month changes: rehydrate any previously-generated report
  // (so review mode shows up without regenerating), then fetch fresh GA4 +
  // GSC data only if there's nothing saved to render.
  useEffect(() => {
    setEmail({ subject: '', body: '' });
    setMicroJson(null); setQa(null); setSent(false); setPhase('idle'); setErr('');
    setAeoOnly(false);
    setSavedReportLoaded(false);
    setLiveAeoProbe(null); setProbeWarnings([]); setSaveWarning('');
    setHtmlOverride(null); setEditingMicro(false);
    const hasSeo = client?.does_content !== false || client?.does_technical !== false;
    const hasAeo = client?.does_aeo !== false;
    setForm({ hasSeo, hasAeo, industry: client?.industry || '' });
    if (!client?.id) return;
    setWorkSummary(getWorkSummary(client.id, month));

    setSavedReports({ seo: null, aeo: null });
    let cancelled = false;
    (async () => {
      // A month holds an SEO and an AEO report side by side. Load both, so
      // generating (or opening) one never hides the other — the review
      // screen switches between them.
      const both = await loadSavedPair(client.id, month);
      if (cancelled) return;
      setSavedReports(both);
      // Open the one generated most recently, as before.
      const pick = [both.seo, both.aeo].filter(Boolean)
        .sort((a, b) => String(b.generated_at || '').localeCompare(String(a.generated_at || '')))[0];
      if (!applySaved(pick)) autoFetchMetrics(client, month);
      else if (pick === both.aeo) {
        // The AEO report is on screen; the SEO figures are still needed for
        // the SEO report (Generate / switching to it).
        if (both.seo?.report_data) setReportData(both.seo.report_data);
        else autoFetchMetrics(client, month);
      }
    })();
    return () => { cancelled = true; };
  }, [client?.id, month, reloadKey]);

  // Put a saved report on screen. Returns false when it has no microsite to
  // render (review mode needs at least that).
  function applySaved(saved) {
    if (!saved?.microsite_json) return false;
    setMicroJson(saved.microsite_json);
    setEmail({ subject: saved.email_subject || '', body: saved.email_body || '' });
    setQa(saved.qa || null);
    setSent(false);
    setEditingMicro(false);
    // 'full' is the pre-split type; those were SEO-led, so they load into
    // the SEO view.
    const isAeo = saved.report_type === 'aeo';
    setAeoOnly(isAeo);
    setHtmlOverride(saved.microsite_html_override || null);
    if (isAeo) {
      setLiveAeoProbe(saved.aeo_probe || null);
    } else if (saved.report_data) {
      // Saved snapshot of report_data wins over a live fetch — the generated
      // copy was written against this data and the numbers would mismatch
      // otherwise.
      setReportData(saved.report_data);
      setFetchStatus('Loaded saved report from ' + new Date(saved.generated_at || saved.created_at || Date.now()).toLocaleDateString());
    } else {
      autoFetchMetrics(client, month);
    }
    setPhase('review');
    setSavedReportLoaded(true);
    return true;
  }

  // Switch the review screen to the other report type. Re-reads it, so an
  // edit or regenerate made since the page opened is what shows.
  async function showSaved(type) {
    if (!client?.id) return;
    const fresh = await loadSavedPair(client.id, month).catch(() => null);
    if (fresh) setSavedReports(fresh);
    applySaved((fresh || savedReports)[type]);
  }

  useEffect(() => {
    if (!client) { setAeoSnap(null); setPreviousAeoSnap(null); setWorkSummary(null); return; }
    listAeoSnapshots(client.id).then(async rows => {
      // Sort newest-first then find this month + the most recent prior month.
      const sorted = (rows || []).slice().sort((a, b) => (b.month || '').localeCompare(a.month || ''));
      const match = sorted.find(r => r.month === month) || null;
      let prev = sorted.find(r => r.month && r.month < month) || null;
      // No snapshot in AEO History: the previous month's AEO report carries
      // the results it was measured from, which is the same baseline.
      if (!prev) prev = await latestEarlierAeoProbe(client.id, month);
      setAeoSnap(match);
      setPreviousAeoSnap(prev);
    }).catch(() => {});
  }, [client?.id, month, reloadKey]);

  // Re-trigger the data fetch whenever a Google token lands — covers the
  // case where the operator signs in elsewhere (the client modal's picker,
  // a background refresh resolving late, switching accounts) while the
  // Monthly Report is already on screen. Without this they had to navigate
  // away and back, or "reset it in the client part", to see data load.
  // The fetchStatus guard avoids a redundant pull when autoFetchMetrics
  // itself just persisted the token mid-cycle.
  useEffect(() => {
    if (!client?.id) return;
    const onTokenChange = () => {
      if (!getToken()?.access_token) return;
      // Never react to a token change while a fetch/auth cycle is already
      // running — otherwise the token writes that cycle performs feed back
      // into another fetch and the report view locks up.
      if (fetchInFlightRef.current) return;
      // Only react when we're currently in an unconnected / mismatched
      // state. If a fetch is already in progress or data is already
      // loaded, the in-flight cycle will handle it.
      if (
        fetchStatus.includes('Not connected') ||
        fetchStatus.includes('Wrong Google') ||
        fetchStatus.includes('sign-in needed') ||
        fetchStatus.includes('Reconnecting') ||
        fetchStatus === ''
      ) {
        autoFetchMetrics(client, month, true);
      }
    };
    const bumpTokenVersion = () => setTokenVersion(v => v + 1);
    window.addEventListener(TOKEN_EVENT, onTokenChange);
    window.addEventListener(TOKEN_EVENT, bumpTokenVersion);
    return () => {
      window.removeEventListener(TOKEN_EVENT, onTokenChange);
      window.removeEventListener(TOKEN_EVENT, bumpTokenVersion);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?.id, month, fetchStatus]);

  // Pull all report data (GA4 traffic + conversions + GSC keywords) via reportData.js.
  // Re-entrancy guard wrapper: a single fetch/auth cycle can dispatch several
  // TOKEN_EVENTs (each persisted token fires one). Without this guard the
  // token listener re-enters here mid-cycle and the calls pile up until the
  // tab freezes. While one cycle is running, further calls are no-ops; the
  // running cycle already picks up whatever token just landed.
  async function autoFetchMetrics(c, m, forceRefresh = false) {
    if (fetchInFlightRef.current) return;
    fetchInFlightRef.current = true;
    try {
      await runAutoFetchMetrics(c, m, forceRefresh);
    } finally {
      fetchInFlightRef.current = false;
    }
  }

  async function runAutoFetchMetrics(c, m, forceRefresh = false) {
    if (!c) return;

    // Per-API account bindings: a client can have GA4 in one Google account
    // and GSC in another. Each API uses its own binding; both fall back to
    // the legacy single google_account_email if the per-API field isn't set
    // yet (clients created before this split). Computed up front so the cache
    // check below can invalidate when the binding changes, not just the
    // property IDs.
    const ga4Email = c.ga4_account_email || c.google_account_email || null;
    const gscEmail = c.gsc_account_email || c.google_account_email || null;

    // Whatever is already on file for this client/month. Read even on a
    // forced refresh: if it is a Search Console CSV import (gscImport.js) and
    // the live pull comes back without GSC rows, the import is merged back in
    // rather than silently thrown away.
    let cachedRow = null;
    try { cachedRow = await getCachedReportData(c.id, m); } catch {}
    const cachedBlob = cachedRow?.data || null;

    // Check cache first (unless forced refresh).
    if (!forceRefresh) {
      try {
        const cached = cachedRow;
        const isCurrentVersion = cached?.data?.version === REPORT_DATA_VERSION;
        // Cache is also stale if the client's GA4/GSC properties OR the
        // Google account they're bound to have changed since the cached
        // fetch — otherwise fixing a wrong property URL, or re-binding a
        // client to a working Google account after its credentials went
        // stale, leaves the old data / permission error stuck on screen.
        const propsMatch = cached?.data
          && cached.data.ga4_property_id === (c.ga4_property_id || null)
          && cached.data.gsc_property === (c.gsc_property || null)
          && (cached.data.ga4_account_email ?? null) === ga4Email
          && (cached.data.gsc_account_email ?? null) === gscEmail;
        if (cached?.data && isCurrentVersion && propsMatch) {
          setReportData(cached.data);
          setFetchStatus(cached.data.source === GSC_IMPORT_SOURCE
            ? 'Search Console data imported from CSV (' + new Date(cached.data.imported_at || cached.fetched_at).toLocaleDateString() + ') · no GA4 in an import'
            : 'Loaded from cache (fetched ' + new Date(cached.fetched_at).toLocaleDateString() + ') · Click Refresh Data to re-fetch');
          return;
        }
        if (cached?.data && isCurrentVersion && !propsMatch) {
          // Properties or account binding changed on the client — drop the
          // cached result entirely and fall through to a fresh fetch.
          setReportData(null);
          setFetchStatus('GA4/GSC property or Google account changed — refetching…');
        } else if (cached?.data && !isCurrentVersion) {
          // Old-shape cache exists. Show it as a fallback so the page
          // isn't blank, then silently try to refresh in the background
          // ONLY if a token is already present (no popup).
          setReportData(cached.data);
          setFetchStatus('Loaded older cache · Refreshing with new keyword depth…');
          if (!serverAuthEnabled() && !getToken()?.access_token) {
            setFetchStatus('Loaded older cache · Click Refresh Data to pull the latest keyword set');
            return;
          }
        }
      } catch {}
    }

    // ── Auth handling ──
    // ga4Email / gscEmail were resolved above (the per-API bindings, with a
    // fallback to the legacy single google_account_email).
    const needsGa4 = !!c.ga4_property_id;
    const needsGsc = !!c.gsc_property;
    const needsGoogle = needsGa4 || needsGsc;

    // If both APIs already have a valid cached token under the right
    // account, we can fetch silently with zero round-trips. Otherwise we
    // try a silent refresh per missing API; if that fails, defer to an
    // explicit Connect Google CTA (don't auto-pop on mount).
    //
    // Skip this entire browser-auth preflight when server auth is on: the
    // proxy holds the tokens, so there's nothing to sign into here. Running
    // it anyway would pop a pointless browser sign-in AND auto-save the
    // current browser account onto the client (the wrong-credentials bug).
    if (needsGoogle && !serverAuthEnabled()) {
      const ga4Cached = needsGa4 && ga4Email ? !!getTokenForEmail(ga4Email, [SCOPES.ga4]) : !needsGa4;
      const gscCached = needsGsc && gscEmail ? !!getTokenForEmail(gscEmail, [SCOPES.gsc]) : !needsGsc;
      const allCached = ga4Cached && gscCached;

      if (!allCached && !forceRefresh) {
        setFetchStatus('Reconnecting to Google in the background…');
        // Silent refresh whichever API is missing, hinting at its bound
        // account. If both succeed silently we proceed; if either still
        // fails, fall back to the Connect Google CTA.
        const tasks = [];
        if (needsGa4 && !ga4Cached) tasks.push(silentRefresh([SCOPES.ga4], { loginHint: ga4Email }));
        if (needsGsc && !gscCached) tasks.push(silentRefresh([SCOPES.gsc], { loginHint: gscEmail }));
        const results = await Promise.all(tasks);
        const stillMissing =
          (needsGa4 && ga4Email && !getTokenForEmail(ga4Email, [SCOPES.ga4])) ||
          (needsGsc && gscEmail && !getTokenForEmail(gscEmail, [SCOPES.gsc])) ||
          (!ga4Email && !gscEmail && !results.some(t => t?.access_token));
        if (stillMissing) {
          setFetchStatus('Not connected to Google — click Connect Google to fetch fresh SEO data (cached AEO and saved client data still available)');
          return;
        }
      }

      if (!allCached && forceRefresh) {
        setFetchStatus('Connecting to Google — please sign in if prompted…');
        try {
          // Pop the picker for whichever account the user needs to add.
          // GA4 binding takes priority; if GA4 is already cached we'll
          // pop GSC's binding instead.
          if (needsGa4 && ga4Email && !getTokenForEmail(ga4Email, [SCOPES.ga4])) {
            await ensureToken([SCOPES.ga4], { expectedEmail: ga4Email });
          } else if (needsGsc && gscEmail && !getTokenForEmail(gscEmail, [SCOPES.gsc])) {
            await ensureToken([SCOPES.gsc], { expectedEmail: gscEmail });
          } else {
            // No per-API binding saved yet — first-time setup. Pop the
            // combined picker and capture whatever the operator chose.
            await ensureToken([SCOPES.ga4, SCOPES.gsc]);
            try {
              const email = await getCurrentEmail();
              if (email) {
                // Only the account fields, never the whole row: a full save
                // from this copy could revert a property set since it loaded.
                const patch = {};
                if (!c.google_account_email) patch.google_account_email = email;
                if (needsGa4 && !c.ga4_account_email) patch.ga4_account_email = email;
                if (needsGsc && !c.gsc_account_email) patch.gsc_account_email = email;
                if (Object.keys(patch).length) { await updateClientFields(c.id, patch); await loadClients(); }
              }
            } catch {}
          }
        } catch (e) {
          if (e?.accountMismatch) {
            setFetchStatus(`Wrong Google account: signed in as ${e.currentEmail}, but ${c.name} expected ${e.expectedEmail}. Click Switch Google Account.`);
          } else if (e?.requiresInteraction || /popup|denied|interaction/i.test(e?.message || '')) {
            setFetchStatus('Google sign-in needed — click Switch Google Account to continue.');
          } else {
            setFetchStatus('Google auth failed: ' + (e?.message || 'unknown'));
          }
          return;
        }
      }
    }

    const [year, mo] = m.split('-').map(Number);
    setFetchStatus('Pulling GA4 + GSC data for ' + monthLabel(m) + '…');
    try {
      const data = preserveImportedGsc(await fetchReportData(c, year, mo), cachedBlob);
      data.version = REPORT_DATA_VERSION;
      data.ga4_property_id = c.ga4_property_id || null;
      data.gsc_property = c.gsc_property || null;
      // Stamp the account binding this pull used so a later re-bind (after
      // stale credentials are re-added) is detected as a cache miss.
      data.ga4_account_email = ga4Email;
      data.gsc_account_email = gscEmail;
      setReportData(data);
      // Cache for future visits.
      setCachedReportData(c.id, m, data).catch(() => {});

      // Also populate form fields for the Alice email generator (shared
      // mapping — the Report Autopilot uses the same one).
      setForm(prev => ({ ...prev, ...formFromReportData(data) }));

      const parts = [];
      if (data.traffic?.current) parts.push('GA4 ✓');
      if (data.keywords?.length > 0) {
        parts.push((data.source === GSC_IMPORT_SOURCE ? 'GSC (imported CSV) ✓ (' : 'GSC ✓ (') + data.keywords.length + ' keywords)');
      }
      if (data.errors?.length > 0) parts.push(data.errors.join(' · '));
      setFetchStatus(parts.join(' · ') || 'No data available');
    } catch (e) {
      setFetchStatus('Failed: ' + e.message.slice(0, 80));
    }
  }

  const update = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  // Search Console gate. The SEO report is blocked unless GSC is connected
  // AND returning real data for the selected month: every keyword table,
  // position and click figure in it comes from Search Console, so a report
  // built on a broken feed is worse than no report at all.
  const gscReady = useMemo(
    () => evaluateGscReadiness({
      client, reportData, month,
      token: getToken(),
      serverAuth: serverAuthEnabled()
    }),
    [client, reportData, month, tokenVersion]
  );

  const micrositeHtml = useMemo(() => {
    if (!microJson || !client) return '';
    // Only weave AEO into the report when the client is actually on AEO
    // (ticked as an AEO client), or when this is a dedicated AEO-only
    // report. Otherwise a non-AEO client that happens to have an old
    // snapshot on file would still get the full "AI Visibility" sections
    // in its Full Report. `does_aeo !== false` matches the tick convention
    // used across the suite (undefined/true = on, explicit false = off).
    // The SEO report carries no AEO data at all: SEO and AEO are separate
    // deliverables, so AI-visibility sections only render in the AEO report.
    const includeAeo = aeoOnly;
    // Use the live probe if we just ran one; otherwise fall back to the
    // saved snapshot for this month so the report renders even without
    // a fresh probe in the same session. Normalize either way so legacy
    // snapshots get derived visibility / detection / keyword_wins fields.
    // Branded prompts never reach the client, even from a snapshot measured
    // before they were excluded (probeRelevance.js).
    const unbranded = (s) => s ? withoutBrandedPrompts(s, client).snapshot : s;
    const aeoProbe = includeAeo ? normalizeSnapshot(unbranded(liveAeoProbe || aeoSnap || null)) : null;
    const aeoCompare = aeoProbe
      ? compareSnapshots(aeoProbe, normalizeSnapshot(unbranded(previousAeoSnap)))
      : null;
    const aeoRanking = aeoProbe
      ? rankBrandWithCompetitors(aeoProbe, client.name)
      : null;
    return buildMicrositeHtml({
      micro: microJson,
      client,
      monthLabel: monthLabel(month),
      previousMonthLabel: previousAeoSnap ? monthLabel(previousAeoSnap.month) : null,
      rankscale: client.rankscale_url,
      reportData,
      aeoProbe,
      aeoCompare,
      aeoRanking,
      aeoOnly,
      seoOnly: !aeoOnly
    });
  }, [microJson, client, month, reportData, liveAeoProbe, aeoSnap, previousAeoSnap, aeoOnly]);

  // What we actually render / download / print: the operator's visual
  // edits if any, otherwise the freshly built microsite. Override is
  // cleared when client/month change.
  const displayHtml = htmlOverride || micrositeHtml;

  // Guard the inline preview against an oversized HTML blob (almost always a
  // stale microsite_html_override saved before the per-table row caps). If
  // the override is too big to inline safely, preview the freshly built
  // (capped) microsite instead — the original is still downloadable and can
  // be dropped with "Discard edits". previewTooLarge is the final backstop:
  // if even the rebuilt HTML somehow exceeds the ceiling we skip the iframe
  // entirely rather than freeze the tab.
  const overrideTooLarge = !!htmlOverride && htmlOverride.length > MAX_INLINE_REPORT_HTML;
  const previewHtml = overrideTooLarge ? (micrositeHtml || '') : displayHtml;
  const previewTooLarge = previewHtml.length > MAX_INLINE_REPORT_HTML;

  // Generate AEO-only report — skips SEO data, focuses on AI visibility.
  // Auto-save this month's probe as a snapshot so next month has a baseline to
  // compare against (this is what turns "first snapshot" into MoM deltas).
  // Only saves once per client per report-month; the report month is used so the
  // History timeline lines up with the reports.
  async function autoSaveSnapshot(probeResult) {
    if (!client || !probeResult || aeoSnap) return; // already have a snapshot this month
    try {
      const saved = await saveAeoSnapshot({ ...probeResult, client_id: client.id, month });
      setAeoSnap(saved);
    } catch (e) {
      // Non-fatal: the report still works, and next month compares against
      // this report's own saved results. Say so rather than hide it.
      console.warn('[Report] AEO snapshot not saved to AEO History:', e.message);
      setProbeWarnings(w => [...(w || []), 'Not added to AEO History (' + String(e.message || e).slice(0, 120) + '). Next month still compares against this report.']);
    }
  }

  async function generateAeoOnly() {
    if (!client) return;
    setErr(''); setEmail({ subject: '', body: '' }); setMicroJson(null); setQa(null); setSent(false); setLiveAeoProbe(null);
    setAeoOnly(true); setProbeWarnings([]);
    // Hand edits belong to the report they were made on, not this new one.
    setHtmlOverride(null); setEditingMicro(false);

    try {
      // Step 1: Run AEO probe
      const preflight = snapshotPreflight(client);
      if (!preflight.canRun) {
        setErr('Add AEO probe queries to this client first (Edit → AEO Probe Queries → Generate from brand context).');
        return;
      }
      setPhase('aeo-probe');
      // Ground the probe set in a strategic gold grid (website + GSC + competitors).
      const groundedClient = await groundClientGold(client, reportData);
      if (groundedClient !== client && groundedClient.aeo_probes) saveClient(groundedClient).catch(() => {});
      const probeResult = await runSnapshot(groundedClient, {
        retrievalOnly: true, // headline is retrieval-first; skip the parametric pass to halve engine calls
        adaptive: true, // don't repeat a prompt whose first answer clearly leaves the brand out
        expandWinners: true, winnerTarget: 30, maxExpansionQueries: 40, newPrompts: 15, // spider-web long-tail off every winner
        previousSnapshot: previousAeoSnap, // last month's long-tail prompts are this month's starting point
        onRuns: (records, raws) => persistAeoRuns(records, raws).catch(() => {}),
        onProgress: (p) => { if (!p.index) probeStartRef.current = Date.now(); setPhase('aeo-probe'); setAeoProgress(p); }
      });
      setLiveAeoProbe(probeResult);
      setProbeWarnings(summarizeProbeIssues(probeResult));
      autoSaveSnapshot(probeResult);

      // Steps 2-4: email, report page and QA — the same steps the server's
      // AEO Report Autopilot runs (reportGenerate.js).
      const gen = await generateAeoReport({
        client,
        probe: probeResult,
        previousSnap: previousAeoSnap,
        monthLabel: monthLabel(month),
        previousMonthLabel: previousAeoSnap ? monthLabel(previousAeoSnap.month) : null,
        onPhase: setPhase
      });
      setEmail(gen.email);
      setMicroJson(gen.micro);
      if (gen.qa) setQa(gen.qa);

      await persistGenerated({
        client_id: client.id,
        month,
        report_type: 'aeo',
        qa_score: gen.qa?.overallScore || null,
        email_subject: parseAliceOutput(gen.aliceText).subject || '',
        // Full content snapshot so the report can be re-rendered on a
        // future visit without regenerating.
        email_body: parseAliceOutput(gen.aliceText).body || gen.aliceText,
        microsite_json: gen.micro,
        qa: gen.qa || null,
        aeo_probe: probeResult,
        report_data: null,
        // A regenerated report replaces any hand-edited copy of the old one.
        microsite_html_override: null
      });

      setPhase('review');
    } catch (e) {
      setErr(e.message);
      setPhase('idle');
    }
  }

  // Generate the SEO report: organic performance only. No AEO probe, no
  // AI-visibility data, no AEO sections. A client on both services gets
  // this AND a separate AEO report, never one merged document.
  async function generate() {
    if (!client) return;

    // Hard gate: never build an SEO report on a Search Console feed that
    // isn't connected or isn't reading. Every keyword table, position and
    // click figure in the report comes from GSC.
    if (!gscReady.ok) {
      setErr('Search Console check failed: ' + gscReady.blocker.message);
      setPhase('idle');
      return;
    }

    setErr(''); setEmail({ subject: '', body: '' }); setMicroJson(null); setQa(null); setSent(false);
    setAeoOnly(false); setProbeWarnings([]); setLiveAeoProbe(null);
    setHtmlOverride(null); setEditingMicro(false);

    try {
      // Alice email → microsite JSON → QA (advisory), shared with the
      // server-side Report Autopilot (reportGenerate.js).
      // The form's metric fields are only filled after a live pull; data
      // loaded from the cache or from a saved report never reaches them,
      // which sent Alice a payload of dashes. Derive them from the report
      // data on screen, which is what the tables render.
      const seoForm = { ...form, ...formFromReportData(reportData) };
      const { aliceText, email: parsed, micro: microObj, qa: qaObj } = await generateSeoReport({
        client, form: seoForm, workSummary, monthLabel: monthLabel(month), algorithmContext: algContext,
        onPhase: setPhase
      });
      setEmail(parsed);
      setMicroJson(microObj);
      if (qaObj) setQa(qaObj);

      await persistGenerated({
        client_id: client.id,
        month,
        report_type: 'seo',
        qa_score: qaObj?.overallScore || null,
        email_subject: parsed.subject || '',
        // Full content snapshot so the report can be re-rendered on a
        // future visit without regenerating.
        email_body: parsed.body || aliceText,
        microsite_json: microObj,
        qa: qaObj || null,
        report_data: reportData,
        // A regenerated report replaces any hand-edited copy of the old one.
        microsite_html_override: null
      });

      setPhase('review');
    } catch (e) {
      setErr(e.message);
      setPhase('idle');
    }
  }

  async function markSent() {
    if (!client) return;
    try {
      await logReportSent({
        client_id: client.id,
        month,
        sent_date: new Date().toISOString(),
        qa_score: qa?.overallScore || null,
        aeo_snapshot_score: aeoSnap?.overall_score || null,
        email_subject: email.subject || ''
      });
      setSent(true);
    } catch (e) { setErr(e.message); }
  }

  function copyEmail() {
    const text = (email.subject ? 'Subject: ' + email.subject + '\n\n' : '') + email.body;
    navigator.clipboard.writeText(text).catch(() => {});
  }

  function downloadHtml() {
    if (!displayHtml) return;
    const safeName = (client.name || 'client').replace(/[^a-z0-9]+/gi, '-');
    // The two reports are separate files: keep the type in the filename
    // so they never overwrite each other in the downloads folder.
    downloadMicrosite(displayHtml, `${safeName}-${month}-${aeoOnly ? 'AEO' : 'SEO'}-Report.html`);
  }

  // Print to PDF — opens the microsite in a new window with print-
  // friendly CSS injected, then triggers window.print() so the user
  // gets the browser's "Save as PDF" dialog. No server-side renderer
  // needed; works in every modern browser.
  function downloadPdf() {
    if (!displayHtml) return;
    const safeName = (client.name || 'client').replace(/[^a-z0-9]+/gi, '-');
    downloadMicrositePdf(displayHtml, `${safeName}-${month}-${aeoOnly ? 'AEO' : 'SEO'}-Report.pdf`);
  }

  // Toggle in-place visual editing on the microsite preview iframe. Sets
  // body.contentEditable so the operator can click into any rendered
  // text and tweak it. Click Apply Edits to capture the resulting HTML
  // as the override; from then on download / PDF / saved-report reload
  // all reflect the edits.
  function toggleMicroEdit() {
    const iframe = microIframeRef.current;
    const doc = iframe?.contentDocument;
    if (!doc?.body) return;
    if (editingMicro) {
      doc.body.contentEditable = 'false';
      doc.designMode = 'off';
      setEditingMicro(false);
    } else {
      doc.body.contentEditable = 'true';
      // designMode = 'on' makes the whole document editable (richer
      // selection / paste behaviour than per-element contentEditable).
      try { doc.designMode = 'on'; } catch {}
      setEditingMicro(true);
      try { iframe.contentWindow?.focus(); } catch {}
    }
  }

  // Persist a generated report and surface where it actually landed.
  // logReportGenerated never throws: it reports back instead.
  async function persistGenerated(payload) {
    try {
      const res = await logReportGenerated(payload);
      setSaveWarning(res?.save_warning || '');
      // Keep the side-by-side pair current, so the switch on the review
      // screen offers the report just made alongside the other type.
      const type = payload.report_type === 'aeo' ? 'aeo' : 'seo';
      setSavedReports(prev => ({ ...prev, [type]: { ...(prev[type] || {}), ...payload, ...(res || {}) } }));
      return res;
    } catch (e) {
      setSaveWarning('This report could not be saved: ' + (e?.message || String(e)));
      return null;
    }
  }

  async function applyMicroEdits() {
    const iframe = microIframeRef.current;
    const doc = iframe?.contentDocument;
    if (!doc) return;
    // Capture the full document including <head> / <style> so the saved
    // HTML re-renders identically — the microsite's CSS lives in the
    // iframe's <style> block.
    const html = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    setHtmlOverride(html);
    // Persist immediately so a tab close or refresh keeps the edits.
    await persistGenerated({
      client_id: client.id,
      month,
      report_type: aeoOnly ? 'aeo' : 'seo',
      qa_score: qa?.overallScore || null,
      email_subject: email.subject || '',
      email_body: email.body || '',
      microsite_json: microJson,
      microsite_html_override: html,
      qa: qa || null,
      aeo_probe: liveAeoProbe,
      report_data: aeoOnly ? null : reportData
    });
    // Exit edit mode — the iframe will reload from the new srcDoc.
    if (doc.body) {
      doc.body.contentEditable = 'false';
      try { doc.designMode = 'off'; } catch {}
    }
    setEditingMicro(false);
  }

  function discardMicroEdits() {
    setHtmlOverride(null);
    setEditingMicro(false);
  }

  if (!client) return <div className="muted">Select a client first.</div>;

  const hasSnapshot = !!aeoSnap;
  const doesSeo = client.does_content !== false || client.does_technical !== false;
  const doesAeo = client.does_aeo !== false;

  // Drop the AEO Probe step from the pipeline display for clients that
  // aren't ticked as AEO clients — a Full Report for them never probes,
  // so advertising the step is misleading (this is what made Gym Gear,
  // which is not on AEO, still "show AEO probe"). form.hasAeo mirrors the
  // does_aeo !== false tick convention.
  const PHASES = [
    // The SEO run has no probe step; only the AEO run sweeps engines.
    ...(aeoOnly ? [{ key: 'aeo-probe', label: 'AEO Probe' }] : []),
    { key: 'alice', label: 'Alice email' },
    { key: 'micro', label: 'Microsite JSON' },
    { key: 'qa',    label: 'QA check' }
  ];

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Monthly Report</h2>

      <ReportAutopilotPanel client={client} month={month} onFinished={() => setReloadKey(k => k + 1)} />
      {client && client.does_aeo !== false && (
        <ReportAutopilotPanel kind="aeo" client={client} month={month} onFinished={() => setReloadKey(k => k + 1)} />
      )}

      {/* Step 1: client + month */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="grid-2">
          <div>
            <label>Client</label>
            <div style={{ padding: '9px 12px', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              {client.name}
            </div>
          </div>
          <div>
            <label>Report Month</label>
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
          </div>
        </div>
        {/* Two separate deliverables, two separate readiness states. */}
        <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
          {doesSeo && (
            gscReady.ok
              ? <span className="badge green">SEO report: Search Console ready</span>
              : <span className="badge red">SEO report: blocked — {gscReady.blocker.code.replace(/-/g, ' ')}</span>
          )}
          {doesAeo && (
            hasSnapshot
              ? <span className="badge green">AEO report: snapshot {aeoSnap.overall_score}/100</span>
              : <span className="badge orange">AEO report: no snapshot for {month} yet</span>
          )}
        </div>
      </div>

      {/* Data fetch status */}
      {fetchStatus && (
        <div className="card" style={{ marginBottom: 14, padding: '10px 16px', borderColor: fetchStatus.includes('✓') ? 'rgba(52,211,153,.3)' : fetchStatus.includes('403') || fetchStatus.includes('permission') ? 'rgba(255,77,77,.3)' : 'var(--border)' }}>
          <div className="row" style={{ gap: 8, fontSize: 12, flexWrap: 'wrap' }}>
            {fetchStatus.includes('Pulling') && <span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />}
            <span style={{ color: fetchStatus.includes('✓') ? 'var(--green)' : fetchStatus.includes('failed') || fetchStatus.includes('403') ? 'var(--orange)' : 'var(--text-muted)', flex: 1 }}>
              {fetchStatus}
            </span>
            {(fetchStatus.includes('cache') || fetchStatus.includes('Not connected') || fetchStatus.includes('Loaded saved report') || fetchStatus.includes('session expired')) && (
              <button
                onClick={async () => {
                  // Refresh-data path also clears the saved-report-loaded
                  // state so the UI flow doesn't keep flagging stale data.
                  setSavedReportLoaded(false);
                  setReportData(null);
                  await autoFetchMetrics(client, month, true);
                }}
                style={{ fontSize: 11, padding: '4px 12px', borderColor: 'var(--green)', color: 'var(--green)', whiteSpace: 'nowrap' }}
              >
                {fetchStatus.includes('Not connected') ? 'Connect Google' : 'Refresh Data'}
              </button>
            )}
            {(fetchStatus.includes('403') || fetchStatus.includes('permission') || fetchStatus.includes('failed') || fetchStatus.includes('Wrong Google account') || fetchStatus.includes('sign-in needed') || fetchStatus.includes('Not connected') || fetchStatus.includes('session expired')) && (
              <button
                onClick={async () => {
                  try {
                    setFetchStatus('Switching Google account…');
                    // No loginHint here: the operator is hitting Switch
                    // because the bound account is wrong / unavailable.
                    // forcePicker shows the chooser so they can pick any
                    // signed-in account.
                    await switchAccount([SCOPES.ga4, SCOPES.gsc]);
                    // Re-bind to whatever the operator picked. Without this,
                    // the next mount silentRefresh keeps trying the old
                    // email and fails the same way.
                    try {
                      const email = await getCurrentEmail();
                      if (email && email !== client.google_account_email) {
                        // Move only the APIs that were following the old
                        // binding. A client whose GA4 and Search Console are
                        // deliberately bound to different accounts must not
                        // have that collapsed by a generic re-auth.
                        const prev = client.google_account_email || '';
                        const patch = { google_account_email: email };
                        if (!client.ga4_account_email || client.ga4_account_email === prev) {
                          patch.ga4_account_email = email;
                        }
                        if (!client.gsc_account_email || client.gsc_account_email === prev) {
                          patch.gsc_account_email = email;
                        }
                        await updateClientFields(client.id, patch);
                        await loadClients();
                      }
                    } catch {}
                    autoFetchMetrics(client, month, true);
                  } catch (e) {
                    setFetchStatus('Re-auth failed: ' + e.message);
                  }
                }}
                style={{ fontSize: 11, padding: '4px 12px', borderColor: 'var(--blue)', color: 'var(--blue)', whiteSpace: 'nowrap' }}
              >
                {client.google_account_email ? `Switch from ${client.google_account_email}` : 'Switch Google Account'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Step 2: SEO Performance Dashboard (auto-fetched) */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <strong>SEO Performance — {monthLabel(month)}</strong>
          <div className="row" style={{ gap: 8 }}>
            {reportData && <span className="badge green" style={{ fontSize: 9 }}>Auto-populated from GA4 + GSC</span>}
            {client.looker_url && (
              <a href={client.looker_url} target="_blank" rel="noreferrer" style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px',
                borderRadius: 'var(--radius)', background: 'rgba(167,139,250,.1)',
                border: '1px solid rgba(167,139,250,.3)', color: ACCENT, fontSize: 12,
                fontWeight: 600, textDecoration: 'none'
              }}>
                Open Looker Report →
              </a>
            )}
          </div>
        </div>
        <ReportDashboard data={reportData} client={client} monthLabel={monthLabel(month)} />
        {!reportData && (() => {
          // Only show a generic loading note when we're actually loading.
          // If fetchStatus already says "Not connected" / "Click Refresh"
          // / "Loaded older cache" the banner above is the signal — adding
          // "Loading…" underneath it just looks broken.
          const isPulling = fetchStatus.includes('Pulling') || fetchStatus.includes('Reconnecting');
          const isStopped = fetchStatus.includes('Not connected') ||
                            fetchStatus.includes('Click Refresh') ||
                            fetchStatus.includes('Loaded older cache') ||
                            fetchStatus.includes('failed');
          if (isStopped) {
            return (
              <div className="muted" style={{ fontSize: 12 }}>
                SEO performance data unavailable until you reconnect Google. AEO snapshot, work history, and AI tools all still work without it.
              </div>
            );
          }
          if (!isPulling && !client.ga4_property_id && !client.gsc_property) {
            return (
              <div className="muted" style={{ fontSize: 12 }}>
                No GA4 or GSC configured — set up in Edit Client → Google Connections.
              </div>
            );
          }
          if (isPulling) {
            return <div className="muted" style={{ fontSize: 12 }}>Loading…</div>;
          }
          return null;
        })()}
      </div>

      {/* Step 3: AEO manual override (only shown if snapshot missing) */}
      {form.hasAeo && !hasSnapshot && (
        <div className="card" style={{ marginBottom: 14 }}>
          <strong>AEO Summary (manual — no snapshot for this month)</strong>
          <div className="grid-2" style={{ marginTop: 10 }}>
            <div><label>Score</label><input value={form.aeoScoreManual || ''} onChange={e => update('aeoScoreManual', e.target.value)} /></div>
            <div><label>Share of mentions</label><input value={form.aeoSomManual || ''} onChange={e => update('aeoSomManual', e.target.value)} /></div>
            <div><label>Citations</label><input value={form.aeoCitationsManual || ''} onChange={e => update('aeoCitationsManual', e.target.value)} /></div>
            <div><label>Sentiment</label><input value={form.aeoSentimentManual || ''} onChange={e => update('aeoSentimentManual', e.target.value)} /></div>
            <div style={{ gridColumn: 'span 2' }}><label>Engines covered</label><input value={form.aeoEnginesManual || ''} onChange={e => update('aeoEnginesManual', e.target.value)} /></div>
          </div>
        </div>
      )}
      {form.hasAeo && hasSnapshot && (
        <div className="card" style={{ marginBottom: 14 }}>
          <strong>AEO Summary</strong>
          <span className="badge green" style={{ marginLeft: 10 }}>Auto-populated from AEO Snapshot ✓</span>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            Score {aeoSnap.overall_score}/100 · {aeoSnap.sentiment} · engines {(aeoSnap.engines_used || []).join(', ')}
          </div>
        </div>
      )}

      {/* What Syte Did This Month (auto-pulled) */}
      {workSummary && (
        <div className="card" style={{ marginBottom: 14 }}>
          <strong>What Syte Did This Month</strong>
          <span className="badge green" style={{ marginLeft: 10, fontSize: 9 }}>Auto-pulled from suite</span>
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {workSummary.content.summary && (
              <div className="row" style={{ gap: 8 }}>
                <span style={{ color: 'var(--mod-content)', fontSize: 11, fontWeight: 600, minWidth: 80 }}>Content</span>
                <span style={{ fontSize: 13 }}>{workSummary.content.summary}</span>
                {workSummary.content.topics?.length > 0 && (
                  <span className="muted" style={{ fontSize: 11 }}>({workSummary.content.topics.slice(0, 3).join(', ')})</span>
                )}
              </div>
            )}
            {workSummary.technical.summary && (
              <div className="row" style={{ gap: 8 }}>
                <span style={{ color: 'var(--mod-technical)', fontSize: 11, fontWeight: 600, minWidth: 80 }}>Technical</span>
                <span style={{ fontSize: 13 }}>{workSummary.technical.summary}</span>
              </div>
            )}
            {workSummary.aeo.summary && (
              <div className="row" style={{ gap: 8 }}>
                <span style={{ color: 'var(--mod-aeo)', fontSize: 11, fontWeight: 600, minWidth: 80 }}>AEO</span>
                <span style={{ fontSize: 13 }}>{workSummary.aeo.summary}</span>
              </div>
            )}
            {workSummary.implementations.summary && (
              <div className="row" style={{ gap: 8 }}>
                <span style={{ color: 'var(--green)', fontSize: 11, fontWeight: 600, minWidth: 80 }}>Verified</span>
                <span style={{ fontSize: 13 }}>{workSummary.implementations.summary}</span>
              </div>
            )}
            {!workSummary.content.summary && !workSummary.technical.summary && !workSummary.aeo.summary && (
              <div className="muted" style={{ fontSize: 12 }}>No tracked work for this month yet. Generate articles, run scans, or run AEO optimizations first.</div>
            )}
          </div>
          <div style={{ marginTop: 10 }}>
            <label>Additional work (not tracked in suite)</label>
            <textarea
              value={form.additionalWork || ''}
              onChange={e => update('additionalWork', e.target.value)}
              rows={2}
              placeholder="e.g. Migrated blog to new CMS, set up Google Business Profile, manual link building…"
            />
          </div>
        </div>
      )}

      {/* Looker + context */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <strong>Report Settings</strong>
          {client.looker_url && (
            <a href={client.looker_url} target="_blank" rel="noreferrer" style={{ color: ACCENT, fontSize: 12 }}>
              Open Looker Dashboard →
            </a>
          )}
        </div>
        <div>
          <label>Tone</label>
          <div className="muted" style={{ fontSize: 12, padding: '6px 0' }}>
            Auto-detect: always positive-first. Dips acknowledged with action plan.
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          <label>Algorithm / market context (optional)</label>
          <textarea value={algContext} onChange={e => setAlgContext(e.target.value)} rows={2} placeholder="e.g. Google March 2025 core update rolled out mid-month…" />
        </div>

        {/* Generate CTAs — two independent deliverables. A client on both
            services gets two separate reports, produced one at a time. */}
        <div style={{ marginTop: 18, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          {doesSeo && (
            <div style={{
              padding: 18,
              background: 'linear-gradient(135deg, rgba(167,139,250,.08), rgba(167,139,250,.02))',
              border: '1px solid rgba(167,139,250,.25)',
              borderRadius: 12
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>SEO Report</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                Organic traffic, keyword rankings, top pages and technical work. Contains no AEO data.
              </div>

              {/* Search Console gate */}
              <div style={{
                padding: 12, borderRadius: 10, marginBottom: 12,
                background: gscReady.ok ? 'rgba(52,211,153,.06)' : 'rgba(255,77,77,.06)',
                border: '1px solid ' + (gscReady.ok ? 'rgba(52,211,153,.3)' : 'rgba(255,77,77,.3)')
              }}>
                <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: gscReady.ok ? 0 : 8 }}>
                  <span style={{ color: gscReady.ok ? 'var(--green)' : 'var(--red)', fontWeight: 600, fontSize: 12 }}>
                    {gscReady.ok ? '✓ Search Console connected & reading' : '✗ Search Console not ready'}
                  </span>
                </div>
                {!gscReady.ok && (
                  <>
                    <div style={{ fontSize: 12, marginBottom: 8 }}>{gscReady.blocker.message}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 10 }}>
                      {gscReady.checks.map(c => (
                        <div key={c.key} className="row" style={{ gap: 6, fontSize: 11 }}>
                          <span style={{ color: c.pass ? 'var(--green)' : 'var(--red)' }}>{c.pass ? '✓' : '✗'}</span>
                          <span style={{ color: c.pass ? 'var(--text-muted)' : 'var(--text)' }}>{c.label}</span>
                          {c.note && <span className="muted" style={{ fontSize: 10 }}>— {c.note}</span>}
                        </div>
                      ))}
                    </div>
                    {(gscReady.blocker.action === 'connect' || gscReady.blocker.action === 'refresh') && (
                      <button
                        onClick={() => autoFetchMetrics(client, month, true)}
                        style={{ fontSize: 11, padding: '5px 12px', borderColor: 'var(--green)', color: 'var(--green)' }}
                      >
                        {gscReady.blocker.action === 'connect' ? 'Connect Google' : 'Refresh Search Console Data'}
                      </button>
                    )}
                  </>
                )}
              </div>

              <button
                className="primary"
                onClick={generate}
                disabled={!gscReady.ok || (phase !== 'idle' && phase !== 'review')}
                title={gscReady.ok ? '' : gscReady.blocker.message}
                style={{
                  background: gscReady.ok ? ACCENT : 'transparent',
                  borderColor: gscReady.ok ? ACCENT : 'var(--border)',
                  color: gscReady.ok ? '#0a0a0c' : 'var(--text-muted)',
                  cursor: gscReady.ok ? 'pointer' : 'not-allowed',
                  padding: '12px 22px', fontSize: 14, fontWeight: 600, width: '100%'
                }}
              >
                {phase !== 'idle' && phase !== 'review' ? 'Working…'
                  : gscReady.ok ? '▶ Generate SEO Report'
                  : 'Blocked — fix Search Console first'}
              </button>
            </div>
          )}

          {doesAeo && (
            <div style={{
              padding: 18,
              background: 'linear-gradient(135deg, rgba(167,139,250,.08), rgba(167,139,250,.02))',
              border: '1px solid rgba(167,139,250,.25)',
              borderRadius: 12
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>AEO Report</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                AI search visibility across the configured answer engines. Contains no SEO data.
              </div>
              <div style={{
                padding: 12, borderRadius: 10, marginBottom: 12,
                background: 'rgba(167,139,250,.06)', border: '1px solid rgba(167,139,250,.25)',
                fontSize: 12, color: 'var(--text-muted)'
              }}>
                Runs a live probe against the client's AEO queries — independent of Google Search Console.
                {reportData?.keywords?.length
                  ? ' Probe grid grounded on ' + reportData.keywords.length + ' Search Console head-terms' +
                    (reportData.source === GSC_IMPORT_SOURCE ? ' (imported CSV).' : '.')
                  : ' No Search Console head-terms on file for this month, so the probe grid is built from the website and industry alone.'}
              </div>

              {/* Clients we don't have Search Console access to still have a
                  Performance export. Feeding it in grounds the probe grid the
                  same way a live connection would, without connecting
                  anything or loosening the SEO report's gate. */}
              {!reportData?.keywords?.length && (
                <GscCsvImport
                  client={client}
                  month={month}
                  onImported={(data) => {
                    setReportData(data);
                    setFetchStatus('Search Console data imported from CSV · ' + (data.keywords?.length || 0) + ' keywords');
                  }}
                />
              )}

              <button
                onClick={generateAeoOnly}
                disabled={phase !== 'idle' && phase !== 'review'}
                style={{
                  borderColor: 'var(--mod-aeo)', color: 'var(--mod-aeo)',
                  padding: '12px 22px', fontSize: 14, fontWeight: 600, width: '100%'
                }}
              >
                {phase === 'idle' || phase === 'review' ? '▶ Generate AEO Report' : 'Working…'}
              </button>
            </div>
          )}
        </div>

        {/* Phase indicators — moved below the CTA so the buttons lead. */}
        <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Pipeline:</span>
          <div className="row" style={{ gap: 6 }}>
            {PHASES.map(p => (
              <span key={p.key} style={{
                fontSize: 11, padding: '4px 10px', borderRadius: 999,
                border: '1px solid var(--border)',
                background: phase.startsWith(p.key) ? ACCENT : 'transparent',
                color: phase.startsWith(p.key) ? '#0a0a0c'
                       : (phase === 'review' || (phase === 'micro' && p.key === 'alice') || (phase === 'qa' && p.key !== 'qa')) ? 'var(--green)' : 'var(--text-muted)'
              }}>{p.label}</span>
            ))}
          </div>
        </div>

        {/* Pre-run engine coverage — the AEO probe only queries engines that
            have an API key. Claude ships with a built-in key so it always
            runs; ChatGPT / Perplexity / Gemini need keys entered in Suite
            Settings. With key sync those keys now follow the operator across
            devices, but surface any gap BEFORE a run so a missing key is fixed
            up front instead of discovered after a Claude-only report. */}
        {form.hasAeo && (() => {
          const missing = ALL_ENGINES.filter(e => !e.isConfigured());
          if (!missing.length) return null;
          const running = ALL_ENGINES.filter(e => e.isConfigured()).map(e => e.label);
          return (
            <div style={{
              marginTop: 10, padding: '8px 14px', borderRadius: 10,
              background: 'rgba(255,159,67,.08)', border: '1px solid rgba(255,159,67,.3)',
              fontSize: 12, color: 'var(--text-muted)'
            }}>
              <strong style={{ color: 'var(--orange)' }}>AEO will query {running.length} of {ALL_ENGINES.length} engines.</strong>{' '}
              {missing.map(e => e.label).join(', ')} {missing.length > 1 ? 'have' : 'has'} no API key — add {missing.length > 1 ? 'them' : 'it'} in Suite Settings (gear icon) to include {missing.length > 1 ? 'them' : 'it'}. Running: {running.join(', ') || 'none'}.
            </div>
          );
        })()}
        {/* Live progress while the AEO probe sweeps the engines — the long
            phase. Shows it's working, not frozen. */}
        {phase === 'aeo-probe' && aeoProgress && aeoProgress.total > 0 && (
          <div style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, gap: 8 }}>
              <span>
                Probing AI engines… {aeoProgress.index} / {aeoProgress.total} responses
                {(() => {
                  if (!probeStartRef.current || !aeoProgress.index) return '';
                  const per = (Date.now() - probeStartRef.current) / aeoProgress.index;
                  const eta = fmtEta((aeoProgress.total - aeoProgress.index) * per);
                  return eta ? ' · ' + eta : '';
                })()}
              </span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '55%' }}>
                {aeoProgress.engine}{aeoProgress.query ? ' · ' + aeoProgress.query.slice(0, 48) : ''}
              </span>
            </div>
            <div style={{ height: 7, background: 'var(--surface-2)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: Math.round((aeoProgress.index / aeoProgress.total) * 100) + '%', height: '100%', background: ACCENT, transition: 'width .3s' }} />
            </div>
            <div className="muted" style={{ fontSize: 10, marginTop: 4 }}>
              This is the slow step (live calls to every AI engine). Leave it running — it does not hang.
            </div>
          </div>
        )}
        {err && <div style={{ color: 'var(--red)', marginTop: 10 }}>{err}</div>}

        {/* AEO probe health — explains why the probe was thin/zeroed
            (timeout, bad key, rate limit) instead of failing silently. */}
        {probeWarnings.length > 0 && (
          <div style={{
            marginTop: 12, padding: '10px 14px', borderRadius: 10,
            background: 'rgba(255,159,67,.08)', border: '1px solid rgba(255,159,67,.3)'
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--orange)', marginBottom: 6 }}>
              ⚠ AEO probe ran with issues
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--text-muted)' }}>
              {probeWarnings.map((w, i) => <li key={i} style={{ marginBottom: 2 }}>{w}</li>)}
            </ul>
          </div>
        )}
      </div>

      {/* Review section */}
      {phase === 'review' && (
        <>
          <div className="card" style={{ marginBottom: 14, borderColor: aeoOnly ? 'var(--mod-aeo)' : ACCENT }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong>Reviewing: {aeoOnly ? 'AEO Report' : 'SEO Report'} — {monthLabel(month)}</strong>
              {/* Both reports are kept for the month; switch between them. */}
              <div className="row" style={{ gap: 6 }} role="group" aria-label="Report type">
                {[['seo', 'SEO report'], ['aeo', 'AEO report']].map(([type, label]) => {
                  const current = (type === 'aeo') === aeoOnly;
                  const has = !!savedReports[type]?.microsite_json;
                  return (
                    <button key={type} type="button"
                      className={current ? 'primary' : 'ghost'}
                      aria-pressed={current}
                      disabled={current || !has}
                      title={has ? '' : 'No ' + label + ' generated for ' + monthLabel(month) + ' yet'}
                      onClick={() => showSaved(type)}
                      style={{ fontSize: 11, padding: '4px 10px' }}>
                      {label}{!has && !current ? ' — not generated' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {aeoOnly
                ? 'AI visibility only. Generate the SEO report separately for organic performance.'
                : 'Organic performance only. Generate the AEO report separately for AI visibility.'}
            </div>
          </div>

          {saveWarning && (
            <div className="card" style={{ marginBottom: 14, padding: '10px 16px', borderColor: 'var(--orange)', background: 'rgba(255,159,67,.06)' }}>
              <div style={{ fontSize: 13 }}>
                <strong style={{ color: 'var(--orange)' }}>Not saved to the shared database.</strong>{' '}
                <span className="muted">{saveWarning}</span>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                The report still opens on this device, but it will not appear under
                “Generated” for anyone else until this is fixed.
              </div>
            </div>
          )}

          {savedReportLoaded && (
            <div className="card" style={{ marginBottom: 14, padding: '10px 16px', borderColor: 'rgba(167,139,250,.4)', background: 'rgba(167,139,250,.06)' }}>
              <div className="row" style={{ gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13 }}>
                  <strong style={{ color: ACCENT }}>Saved report loaded.</strong>{' '}
                  <span className="muted">Showing the report generated for {monthLabel(month)}. Refresh data to pull live GA4 + GSC, or Regenerate to rewrite the email + microsite from scratch.</span>
                </span>
                <button
                  onClick={async () => {
                    // Discard the frozen reportData snapshot and pull live
                    // GA4 + GSC. Useful when the saved report was generated
                    // before the operator wired up the client's properties
                    // (or when the operator just wants the latest numbers
                    // without regenerating the email + microsite copy).
                    setSavedReportLoaded(false);
                    setReportData(null);
                    await autoFetchMetrics(client, month, true);
                  }}
                  style={{ fontSize: 11, padding: '4px 12px', borderColor: 'var(--green)', color: 'var(--green)', whiteSpace: 'nowrap' }}
                >
                  Refresh data
                </button>
              </div>
            </div>
          )}
          {qa && (
            <div className="card" style={{ marginBottom: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <strong>QA Review</strong>
                <div className="row" style={{ gap: 10 }}>
                  <span className="badge" style={{
                    background: qa.overallScore >= 8 ? 'rgba(52,211,153,.1)'
                              : qa.overallScore >= 6 ? 'rgba(255,159,67,.1)'
                              : 'rgba(255,77,77,.1)',
                    color: qa.overallScore >= 8 ? 'var(--green)' : qa.overallScore >= 6 ? 'var(--orange)' : 'var(--red)',
                    borderColor: 'transparent'
                  }}>
                    {qa.overallScore}/10
                  </span>
                  {qa.readyToSend
                    ? <span className="badge green">Ready to send</span>
                    : <span className="badge red">Revise before sending</span>}
                </div>
              </div>
              {qa.independent_check && (
                <div style={{ marginBottom: 10, padding: 10, borderRadius: 8, background: 'var(--surface-2)', fontSize: 13 }}>
                  <strong>Accuracy check</strong> (every figure against the Google data, by a second AI):{' '}
                  <b style={{ color: qa.independent_check.verdict === 'accurate' ? 'var(--green)' : 'var(--red)' }}>
                    {qa.independent_check.verdict === 'accurate' ? 'all figures match' : 'issues found'}
                  </b>
                  {(qa.independent_check.issues || []).map((i, k) => (
                    <div key={k} style={{ fontSize: 12, marginTop: 4, color: i.severity === 'error' ? 'var(--red)' : 'var(--orange, #e8a33d)' }}>• {i.issue}</div>
                  ))}
                </div>
              )}
              {(qa.checks || []).map((c, i) => (
                <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 13 }}>
                    <span style={{ color: c.pass ? 'var(--green)' : 'var(--red)', marginRight: 8 }}>
                      {c.pass ? '✓' : '✗'}
                    </span>
                    {c.label}
                  </span>
                  {c.note && <span className="muted" style={{ fontSize: 11 }}>{c.note}</span>}
                </div>
              ))}
              {qa.suggestion && (
                <div style={{ marginTop: 10, padding: 10, background: 'var(--surface-2)', borderRadius: 8, fontSize: 13 }}>
                  <strong>Suggestion:</strong> {qa.suggestion}
                  <div style={{ marginTop: 8 }}>
                    {/* Regenerate the report you're actually looking at. */}
                    <button onClick={aeoOnly ? generateAeoOnly : generate}>Regenerate</button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="card" style={{ marginBottom: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <strong>Alice Email</strong>
              <button onClick={copyEmail}>Copy to clipboard</button>
            </div>
            <label>Subject</label>
            <input value={email.subject} onChange={e => setEmail(prev => ({ ...prev, subject: e.target.value }))} />
            <label style={{ marginTop: 10 }}>Body</label>
            <textarea value={email.body} onChange={e => setEmail(prev => ({ ...prev, body: e.target.value }))} rows={12} style={{ fontFamily: 'DM Sans, sans-serif', fontSize: 14 }} />
          </div>

          {displayHtml && (
            <div className="card" style={{ marginBottom: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{aeoOnly ? 'AEO' : 'SEO'} Microsite Preview</strong>
                  {htmlOverride && !editingMicro && (
                    <span className="badge" style={{ fontSize: 9, background: 'rgba(167,139,250,.15)', color: ACCENT, borderColor: ACCENT }}>EDITED</span>
                  )}
                  {editingMicro && (
                    <span className="badge" style={{ fontSize: 9, background: 'rgba(255,159,67,.15)', color: 'var(--orange)', borderColor: 'var(--orange)' }}>EDITING — click into the preview to change text</span>
                  )}
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {!editingMicro && (
                    <button onClick={toggleMicroEdit} style={{ borderColor: ACCENT, color: ACCENT }}>
                      {htmlOverride ? 'Edit again' : 'Edit visually'}
                    </button>
                  )}
                  {editingMicro && (
                    <>
                      <button onClick={applyMicroEdits} className="primary" style={{ background: ACCENT, borderColor: ACCENT, color: '#0a0a0c' }}>Apply edits</button>
                      <button onClick={toggleMicroEdit}>Cancel</button>
                    </>
                  )}
                  {htmlOverride && !editingMicro && (
                    <button onClick={discardMicroEdits} style={{ color: 'var(--red)' }}>Discard edits</button>
                  )}
                  <button onClick={downloadHtml} disabled={editingMicro}>Download .html</button>
                  <button onClick={downloadPdf} className="primary" disabled={editingMicro}>Download PDF</button>
                  <button onClick={() => setShowMicroFull(v => !v)}>{showMicroFull ? 'Collapse' : 'Open full screen'}</button>
                </div>
              </div>
              {overrideTooLarge && (
                <div className="muted" style={{ fontSize: 12, marginBottom: 10, padding: '8px 10px', border: '1px solid var(--orange)', borderRadius: 8, color: 'var(--orange)' }}>
                  This report has large saved manual edits ({Math.round(htmlOverride.length / 1024)} KB). Previewing the freshly built version instead to keep the page responsive — the saved edits are still in your downloads, or click <strong>Discard edits</strong> to drop them.
                </div>
              )}
              {previewTooLarge ? (
                <div style={{ padding: 24, border: '1px dashed var(--border)', borderRadius: 'var(--radius)', textAlign: 'center', background: 'var(--bg)' }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Preview skipped — report too large to render inline</div>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 14 }}>
                    This report is {Math.round(previewHtml.length / 1024)} KB, which would lock the page if rendered here. Use the buttons above to download the .html or PDF, where it opens in its own window.
                  </div>
                  {htmlOverride && (
                    <button onClick={discardMicroEdits} style={{ color: 'var(--red)' }}>Discard manual edits and rebuild</button>
                  )}
                </div>
              ) : (
                <iframe
                  ref={microIframeRef}
                  title="microsite"
                  srcDoc={previewHtml}
                  style={{
                    width: '100%',
                    height: showMicroFull ? '80vh' : 520,
                    border: editingMicro ? '2px solid ' + ACCENT : '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    background: 'var(--bg)'
                  }}
                />
              )}
            </div>
          )}

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong>{sent ? 'Sent ✓' : 'Approve & Mark Sent'}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Logs the {aeoOnly ? 'AEO' : 'SEO'} report to history for {client.name} — {monthLabel(month)}.
                </div>
              </div>
              <button
                className="primary"
                onClick={markSent}
                disabled={sent}
                style={{ background: ACCENT, borderColor: ACCENT, color: '#0a0a0c' }}
              >
                {sent ? 'Logged' : 'Approve & Mark Sent'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
