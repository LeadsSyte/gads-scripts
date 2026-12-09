// Direct-from-browser callers for the four AI engines used by the AEO
// Snapshot module. Each engine exports `isConfigured()` and `ask(query)`.
// `ask()` always resolves — on error it returns `{ error }` instead of
// throwing, so one broken engine never stops a full sweep.
//
// Built-in Claude uses the suite's sessionStorage key. The three others use
// user-provided keys from localStorage (lib/settings.js).
//
// On the server (AEO Report Autopilot) there is no browser storage and no
// need for the proxies: globalThis.__SYTE_AEO_KEYS = { openai, google,
// anthropic } makes every engine call its provider directly with the
// deployment's keys. Same requests, same parsing — so a server snapshot is
// comparable with one run from the page.

import { loadSettings, hasBuiltinEngine } from '../../lib/settings.js';
import { getStoredApiKey } from '../../lib/auth.js';
import { fetchWithTimeout } from '../../lib/http.js';
import { suiteAuthHeaders } from '../../lib/suiteAuth.js';

const MAX_TOKENS = 500;

// Where the census searches from (searchCountry.js). `country` is
// { code: 'GB', name: 'United Kingdom' } or null. With a country, each engine
// gets it twice: as the web search tool's approximate user location (so the
// search itself is run from that market) and as a one-line system note (the
// consumer apps know roughly where their user is; the bare API does not).
// With no country, the request is exactly what it was before.
export function locationNote(country) {
  return country?.name ? `The user is located in ${country.name}.` : '';
}
function userLocation(country) {
  return country?.code ? { type: 'approximate', country: country.code } : null;
}

const serverKeys = () => globalThis.__SYTE_AEO_KEYS || null;

// Per-engine request timeout. A single stalled provider must not hang the
// whole probe sweep — on timeout ask() returns { error } and the sweep
// carries on, exactly like any other engine error.
const ENGINE_TIMEOUT_MS = 45000;

// Transient statuses worth retrying with backoff before giving up:
//   429           per-minute rate limit — usually clears within seconds
//   500/502/503   upstream server hiccups
//   504           gateway timeout (e.g. the openai-proxy Netlify function
//                 returning an "Inactivity Timeout" HTML page when OpenAI's
//                 web_search_preview call runs long) — occasional and
//                 per-call, so a retry typically lands on a faster response
//   529           Anthropic "overloaded"
// A single stalled/timed-out probe used to fail its whole iteration with no
// retry (ChatGPT, Claude and Perplexity all called fetch once). That is the
// "1 of 24 probes failed" flake. Retrying transient errors here recovers
// most of them. If the FINAL attempt is still 429, the caller flags it as a
// rate-limit so the runner disables the engine for the rest of the sweep.
// (Gemini keeps its own bespoke fast-fail path below: its 429 is per-project
// daily quota that will not recover mid-run, so retrying it just burns time.)
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504, 529]);
const RETRY_DELAYS_MS = [1000, 2000, 4000];

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

// POST with transient-error retry + backoff. Retries on a network/timeout
// error or a retryable status, then returns the final Response (whatever its
// status) so the caller can read the body and classify the error itself.
// Throws only if every attempt threw before producing a Response.
async function fetchJsonWithRetry(url, options, timeoutMs = ENGINE_TIMEOUT_MS) {
  let lastRes = null, lastErr = null;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const res = await fetchWithTimeout(url, options, timeoutMs);
      // Success or a non-retryable failure (4xx auth/bad-request): done.
      if (res.ok || !RETRYABLE_STATUS.has(res.status)) return res;
      lastRes = res; // transient — remember it in case we run out of retries
    } catch (e) {
      lastErr = e;   // network / timeout — worth another attempt
    }
    if (attempt < RETRY_DELAYS_MS.length) await wait(RETRY_DELAYS_MS[attempt]);
  }
  if (lastRes) return lastRes; // exhausted retries on a transient status
  throw lastErr || new Error('request failed after retries');
}

// ------- ChatGPT / OpenAI --------------------------------------------------
// Uses the Responses API (not Chat Completions) with the web_search_preview
// tool enabled. Without web search, gpt-4o relies on stale training data
// and reliably refuses to recommend specific brands or hallucinates ones
// that don't exist — the result is "ChatGPT 0% on every query" because
// no SA brand name ever appears. Web search makes ChatGPT actually look
// at current pages, so brand mentions track real visibility.
export const chatgpt = {
  id: 'chatgpt',
  label: 'ChatGPT',
  model: 'gpt-4o',
  // Dual-mode capable: search_on enables the web_search_preview tool
  // (retrieval visibility); search_off omits it (parametric visibility).
  retrievalNative: false,
  supportsSearchOff: true,
  // A personal OpenAI key OR the deployment's built-in key (served by the
  // openai-proxy from OPENAI_API_KEY) makes ChatGPT available to everyone.
  isConfigured: () => serverKeys() ? !!serverKeys().openai : (!!loadSettings().openaiKey || hasBuiltinEngine('chatgpt')),
  // One web-search attempt at a given retrieval depth. Deeper context =
  // ChatGPT reads more pages = it names more brands (closer to what you see
  // manually on chatgpt.com), but takes longer. Returns a normalised
  // { text, raw } on success or { error, status, rateLimited } on failure so
  // the caller can decide whether to retry shallower.
  async _searchAt(query, contextSize, openaiKey, country = null) {
    const reqBody = { model: 'gpt-4o', input: query, max_output_tokens: MAX_TOKENS };
    if (country?.name) reqBody.instructions = locationNote(country);
    if (contextSize) {
      const tool = { type: 'web_search_preview', search_context_size: contextSize };
      const loc = userLocation(country);
      if (loc) tool.user_location = loc;
      reqBody.tools = [tool];
    }
    const direct = serverKeys();
    const res = direct
      ? await fetchJsonWithRetry('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + direct.openai },
        body: JSON.stringify(reqBody)
      })
      : await fetchJsonWithRetry('/.netlify/functions/openai-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await suiteAuthHeaders()) },
        body: JSON.stringify({ apiKey: openaiKey, endpoint: 'responses', body: reqBody })
      });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { error: 'OpenAI ' + res.status + ' ' + txt.slice(0, 200), status: res.status, rateLimited: res.status === 429 };
    }
    const data = await res.json();
    // Responses API returns output[].content[].text + structured URL
    // citations in annotations. We collapse text parts into one string
    // for the brand detector — the citations get appended so the detector
    // also picks up domain mentions that only appear in the citation list.
    const parts = [];
    for (const item of data.output || []) {
      for (const c of item.content || []) {
        if (typeof c.text === 'string') parts.push(c.text);
        for (const a of c.annotations || []) {
          if (a.type === 'url_citation' && a.url) parts.push(a.url);
        }
      }
    }
    return { text: parts.join('\n').trim(), raw: data };
  },
  async ask(query, { search = true, country = null } = {}) {
    const { openaiKey } = serverKeys() ? {} : loadSettings();
    const searchMode = search ? 'search_on' : 'search_off';
    // A 401/403 is a bad / expired / forbidden key (or a project without
    // access to gpt-4o or the web_search tool). Retrying or falling back to a
    // no-search call is futile — the key is the problem — so flag it as a
    // configError. The runner then benches ChatGPT for good AND the coverage
    // warning says "check the key" instead of the engine silently cooldown-
    // looping a doomed call across every prompt (a "Claude-only" report with
    // no obvious reason). Mirrors Gemini's existing configError handling.
    const isAuth = (x) => x.error && (x.status === 401 || x.status === 403);
    try {
      if (!search) {
        // Parametric: no web search, straight to the model.
        const r = await this._searchAt(query, null, openaiKey, country);
        if (r.error) return { ...r, configError: isAuth(r) || undefined, searchMode };
        return { text: r.text, raw: r.raw, model: 'gpt-4o', searchMode };
      }
      // Retrieval: reliability first. A 'low' web search finishes inside
      // Netlify's 10s function limit far more often than 'medium' — and a
      // 'medium' 504 storm was benching ChatGPT out of the whole report (the
      // "only Claude showed up" symptom). So try 'low' web search first; if it
      // fails for ANY reason other than a bad key or a sustained rate-limit,
      // fall back to a parametric (no-search) call — that covers Netlify 504
      // timeouts AND non-timeout failures (e.g. the web_search tool being
      // rejected for the model/project), so ChatGPT returns SOMETHING instead
      // of erroring to zero across the whole run.
      let usedMode = searchMode;
      let r = await this._searchAt(query, 'low', openaiKey, country);
      if (r.error && !r.rateLimited && !isAuth(r)) {
        const p = await this._searchAt(query, null, openaiKey, country);
        if (!p.error) { r = p; usedMode = 'search_off'; }   // parametric fallback succeeded
      }
      if (r.error) {
        // A 429 that survived retries is a sustained rate-limit — flag it so
        // the runner cools ChatGPT down (not permanently benched). A 401/403
        // is a bad key — flag it as configError so it's benched + surfaced.
        return { error: r.error, rateLimited: r.rateLimited, configError: isAuth(r) || undefined, searchMode };
      }
      return { text: r.text, raw: r.raw, model: 'gpt-4o', searchMode: usedMode };
    } catch (e) { return { error: e.message, searchMode }; }
  }
};

// ------- Gemini ------------------------------------------------------------
// History: gemini-1.5-flash was retired mid-2025 (404 for new calls),
// gemini-2.5-flash is current but its shared / free tier 503s under
// load with "high demand" messaging. That zeroed ~30/45 iterations on
// recent snapshots.
//
// Strategy: each ask() tries a chain of model IDs, with exponential
// backoff per model. We start with the cheap fast model the suite is
// configured for, then fall back to alternates. Anything 4xx that isn't
// a quota issue is treated as permanent and bails immediately so we
// don't burn the snapshot waiting on a misconfigured key.
//
// `model` exported below is the primary; fallbacks are tried in order.
const GEMINI_PRIMARY = 'gemini-2.5-flash';
const GEMINI_FALLBACKS = ['gemini-2.0-flash', 'gemini-flash-latest'];
// 429 is deliberately NOT here. A 429 is quota/rate-limit exhaustion, not a
// transient server blip — retrying it (and fanning across sibling models that
// draw on the *same* project quota) just burns ~21s of backoff per call and
// never succeeds. We treat 429 as a fast-fail rate-limit signal instead, so
// the runner can disable the engine for the rest of the sweep. 5xx codes are
// genuine server overload where a short retry/fallback is worthwhile.
const RETRYABLE_GEMINI_STATUS = new Set([500, 502, 503, 504]);
const GEMINI_RETRY_DELAYS_MS = [1000, 2000, 4000];

async function geminiCall(model, body, apiKey) {
  // Route through the gemini-proxy Netlify function so the API key stays
  // server-side. A personal key (apiKey) is forwarded as an override; when it's
  // blank the proxy uses the built-in GOOGLE_AI_KEY env var. `body` is the
  // generateContent payload (JSON string); the proxy forwards it to Google.
  let lastErr = null;
  for (let attempt = 0; attempt <= GEMINI_RETRY_DELAYS_MS.length; attempt++) {
    try {
      const direct = serverKeys();
      const res = direct
        ? await fetchWithTimeout('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(direct.google), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body
        }, ENGINE_TIMEOUT_MS)
        : await fetchWithTimeout('/.netlify/functions/gemini-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await suiteAuthHeaders()) },
          body: JSON.stringify({ apiKey, model, payload: body })
        }, ENGINE_TIMEOUT_MS);
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
        return { ok: true, text, model, data };
      }
      const txt = await res.text().catch(() => '');
      // Quota/rate-limit: bail immediately and flag it. Sibling models share
      // the same project quota, so trying them is futile — the runner uses
      // rateLimited to disable Gemini for the remainder of the sweep.
      if (res.status === 429) {
        return { ok: false, permanent: true, rateLimited: true, status: 429, error: 'Gemini 429 ' + txt.slice(0, 200) };
      }
      // Auth / bad-request / not-found: permanent — caller should try next model
      // (404 typically means "this model id is retired", which is exactly what
      // the fallback chain is for).
      if (!RETRYABLE_GEMINI_STATUS.has(res.status)) {
        return { ok: false, permanent: true, status: res.status, error: 'Gemini ' + res.status + ' ' + txt.slice(0, 200) };
      }
      lastErr = 'Gemini ' + res.status + ' ' + txt.slice(0, 200);
    } catch (e) {
      lastErr = e.message;
    }
    if (attempt < GEMINI_RETRY_DELAYS_MS.length) {
      await wait(GEMINI_RETRY_DELAYS_MS[attempt]);
    }
  }
  return { ok: false, permanent: false, error: lastErr || 'Gemini retries exhausted' };
}

export const gemini = {
  id: 'gemini',
  label: 'Gemini',
  model: GEMINI_PRIMARY,
  retrievalNative: true,      // always search_on (retrieval-native)
  supportsSearchOff: false,
  // A personal Google AI key OR the deployment's built-in key (served by the
  // gemini-proxy from GOOGLE_AI_KEY) makes Gemini available to everyone.
  isConfigured: () => serverKeys() ? !!serverKeys().google : (!!loadSettings().googleAiKey || hasBuiltinEngine('gemini')),
  async ask(query, { country = null } = {}) {
    const { googleAiKey } = serverKeys() ? {} : loadSettings();
    const payload = { contents: [{ parts: [{ text: query }] }] };
    // Gemini's API takes no search location, so the country rides as a
    // system instruction only.
    if (country?.name) payload.systemInstruction = { parts: [{ text: locationNote(country) }] };
    const body = JSON.stringify(payload);
    const chain = [GEMINI_PRIMARY, ...GEMINI_FALLBACKS];
    let lastErr = null;
    for (const model of chain) {
      const r = await geminiCall(model, body, googleAiKey);
      if (r.ok) return { text: r.text, raw: r.data, model: r.model, searchMode: 'search_on' };
      lastErr = r.error;
      // Quota 429: every model shares the project quota, so don't try the
      // rest — surface the rate-limit flag so the runner stops calling Gemini.
      if (r.rateLimited) {
        return { error: r.error, rateLimited: true };
      }
      // 4xx auth/billing errors will be permanent on every model — bail.
      // (401, 403 etc.) 404 means *this* model is retired/unavailable; the
      // next model in the chain might still work, so don't bail on 404.
      if (r.permanent && r.status !== 404) {
        // 400/401/403 = bad/wrong-type key or auth — won't recover this run,
        // so flag it so the runner disables the engine (e.g. a Vertex "AQ."
        // key on the AI Studio endpoint returns 400 on every call).
        const configError = r.status === 400 || r.status === 401 || r.status === 403;
        return { error: r.error, configError };
      }
    }
    return { error: lastErr || 'Gemini failed across all fallback models' };
  }
};

// ------- Claude (built-in) -------------------------------------------------
// Anthropic error bodies are JSON ({ type, error: { type, message } }); keep
// the message itself so the stored sample_error says WHY (credit balance,
// web search disabled, bad parameter …) instead of 200 chars of raw JSON.
export function anthropicErrorText(txt) {
  const raw = String(txt || '');
  try {
    const j = JSON.parse(raw);
    const e = j?.error;
    const msg = (e && typeof e === 'object' ? [e.type, e.message].filter(Boolean).join(': ') : (typeof e === 'string' ? e : '')) || j?.message;
    if (msg) return String(msg).slice(0, 300);
  } catch {}
  return raw.slice(0, 200);
}

// A 400 that names the web search tool (org setting off, tool not available
// to this key/model …). Matched on the whole error so either Anthropic's
// message or our 'Claude 400 …' prefix form is recognised.
export function isWebSearchRejection(status, msg) {
  return status === 400 && /web.?search|server.?tool|tools?\.\d|tool type/i.test(String(msg || ''));
}

// Set the first time Anthropic rejects the web search tool in this sweep, so
// later calls go straight to the no-tool request instead of failing first.
let claudeSearchRejected = null;
// Countries Anthropic's web search won't take as a user_location (it answers
// 400 "tools.0.web_search_20250305: Country code IE is not supported."). For
// those Claude still searches, just without the location parameter; the
// system note still says where the user is.
const claudeNoLocation = new Set();
export function _resetClaudeSearchRejection() { claudeSearchRejected = null; claudeNoLocation.clear(); }
export function isLocationRejection(status, msg) {
  return status === 400 && /country code|user_location|country.*not supported/i.test(String(msg || ''));
}

export const claude = {
  id: 'claude',
  label: 'Claude',
  model: 'claude-haiku-4-5-20251001',
  // Dual-mode capable: search_on enables the web_search tool (retrieval);
  // search_off is parametric (default for Claude).
  retrievalNative: false,
  supportsSearchOff: true,
  isConfigured: () => serverKeys() ? !!serverKeys().anthropic : !!getStoredApiKey(),
  async ask(query, { search = false, country = null, maxTokens = MAX_TOKENS } = {}) {
    const key = serverKeys() ? serverKeys().anthropic : '';
    const searchMode = search ? 'search_on' : 'search_off';
    const body = {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: query }]
    };
    if (country?.name) body.system = locationNote(country);
    if (search && !claudeSearchRejected) {
      const tool = { type: 'web_search_20250305', name: 'web_search', max_uses: 3 };
      const loc = userLocation(country);
      if (loc && !claudeNoLocation.has(loc.country)) tool.user_location = loc;
      body.tools = [tool];
    }
    // Server (AEO Report Autopilot) calls Anthropic with its own key; the
    // browser goes through anthropic-proxy so no provider key is needed.
    const send = async (b) => key
      ? fetchJsonWithRetry('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
          'x-api-key': key
        },
        body: JSON.stringify(b)
      })
      : fetchJsonWithRetry('/.netlify/functions/anthropic-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await suiteAuthHeaders()) },
        body: JSON.stringify(b)
      });
    const done = (data, extra = {}) => ({
      text: (data.content || []).map(b => b.text || '').join(''), raw: data, model: body.model, searchMode, ...extra
    });
    try {
      // Web search already refused this sweep: answer without the tool so
      // Claude still contributes (brand mentions / ranking, no citations).
      if (search && claudeSearchRejected) {
        const res = await send(body);
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          return { error: 'Claude ' + res.status + ' ' + anthropicErrorText(txt), rateLimited: res.status === 429, searchMode };
        }
        return done(await res.json(), { searchFallback: claudeSearchRejected });
      }
      // A failed response's error text (its body can only be read once).
      const errOf = async r => ({ status: r.status, msg: anthropicErrorText(await r.text().catch(() => '')) });
      let res = await send(body);
      let err = res.ok ? null : await errOf(res);
      if (err && body.tools?.[0]?.user_location && isLocationRejection(err.status, err.msg)) {
        // Search from this country isn't supported: search without the
        // location (for the rest of the sweep) instead of dropping search.
        claudeNoLocation.add(body.tools[0].user_location.country);
        const { user_location, ...tool } = body.tools[0];
        body.tools = [tool];
        res = await send(body);
        err = res.ok ? null : await errOf(res);
      }
      if (err) {
        const { status, msg } = err;
        if (search && isWebSearchRejection(status, msg)) {
          // Anthropic refused the web search tool. Remember why, then retry
          // the same question without it rather than losing Claude entirely.
          claudeSearchRejected = 'Claude 400 ' + msg;
          const { tools, ...plain } = body;
          const res2 = await send(plain);
          if (res2.ok) return done(await res2.json(), { searchFallback: claudeSearchRejected });
          const e2 = await errOf(res2);
          return { error: 'Claude ' + e2.status + ' ' + e2.msg + ' (web search was also refused: ' + msg + ')', rateLimited: e2.status === 429, searchMode };
        }
        return { error: 'Claude ' + status + ' ' + msg, rateLimited: status === 429, searchMode };
      }
      return done(await res.json());
    } catch (e) { return { error: e.message, searchMode }; }
  }
};

export const ALL_ENGINES = [chatgpt, gemini, claude];

export function activeEngines() {
  return ALL_ENGINES.filter(e => e.isConfigured());
}

// Per-device engine readiness for the UI: which engines have a key on THIS
// device and will therefore run. Keys live in localStorage (per browser), so a
// fresh device / profile silently drops ChatGPT + Gemini and runs Claude only —
// this makes that visible before a run instead of after the PDF.
export function engineReadiness() {
  return ALL_ENGINES.map(e => ({ id: e.id, label: e.label, ready: !!e.isConfigured() }));
}

// The engines a full cross-engine snapshot is expected to cover — the complete
// set now that Perplexity has been retired from the probe.
export const CORE_ENGINE_IDS = ['claude', 'chatgpt', 'gemini'];

// Resolve which run modes a probe runs on an engine (Requirement 5).
// Retrieval-native engines are hard-coded to search_on regardless of the probe.
export function resolveRunModes(probeRunMode, engine) {
  if (engine.retrievalNative || !engine.supportsSearchOff) return ['search_on'];
  if (probeRunMode === 'search_off') return ['search_off'];
  if (probeRunMode === 'search_on') return ['search_on'];
  return ['search_off', 'search_on']; // 'both'
}
