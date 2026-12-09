// Unit test for fetchJsonWithRetry — the transient-error retry wrapper the
// AEO engine callers (ChatGPT / Claude / Perplexity) use. This is the fix
// for the "1 of 24 probes failed" flake: a single 504 gateway timeout or
// 429 rate-limit used to fail its whole iteration with no retry.
//
// aeoEngines.js pulls in browser-only modules (settings/auth/http), so we
// load it the same way aeoRunner.test.mjs does: read the source, swap the
// imports for stubs, neutralise the backoff delays, and export the helper.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(__dirname, '../src/modules/reports/aeoEngines.js'), 'utf8');

const PATCHED = SRC
  .replace("import { loadSettings, hasBuiltinEngine } from '../../lib/settings.js';", 'const loadSettings = () => ({}); const hasBuiltinEngine = () => false;')
  .replace("import { getStoredApiKey } from '../../lib/auth.js';", 'const getStoredApiKey = () => null;')
  .replace("import { suiteAuthHeaders } from '../../lib/suiteAuth.js';", 'const suiteAuthHeaders = async () => ({});')
  .replace("import { fetchWithTimeout } from '../../lib/http.js';",
           'const fetchWithTimeout = (...a) => globalThis.__fetchWithTimeout(...a);')
  // Make backoff instant so the retries-exhausted path doesn't take 7s.
  .replace('const RETRY_DELAYS_MS = [1000, 2000, 4000];', 'const RETRY_DELAYS_MS = [0, 0, 0];')
  // engineReadiness + CORE_ENGINE_IDS are already exported by the source;
  // only fetchJsonWithRetry is internal and needs re-exporting for the test.
  + '\nexport { fetchJsonWithRetry };\n';

const tmp = path.join(os.tmpdir(), 'aeoEngines-' + Date.now() + '.mjs');
fs.writeFileSync(tmp, PATCHED);
const mod = await import(pathToFileURL(tmp).href);
fs.unlinkSync(tmp);

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log('PASS', name); pass++; }
  catch (e) { console.log('FAIL', name, '->', e.message); fail++; }
}
function assertEq(a, b, label) {
  if (a !== b) throw new Error((label || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a));
}

// Build a stub fetchWithTimeout that returns queued responses in order. Each
// entry is either a status number (→ a Response-like object) or an Error to
// throw (→ a network/timeout failure). Records the call count.
function stubResponses(entries) {
  let i = 0;
  const calls = { n: 0 };
  globalThis.__fetchWithTimeout = async () => {
    calls.n++;
    const entry = entries[Math.min(i, entries.length - 1)];
    i++;
    if (entry instanceof Error) throw entry;
    return { ok: entry >= 200 && entry < 300, status: entry, text: async () => 'body-' + entry };
  };
  return calls;
}

// ============================================================================
await t('returns immediately on first-try success (no retry)', async () => {
  const calls = stubResponses([200]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 200, 'status');
  assertEq(calls.n, 1, 'called once');
});

await t('non-retryable 4xx returns immediately without retrying', async () => {
  const calls = stubResponses([400, 200]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 400, 'status (no retry to the 200)');
  assertEq(calls.n, 1, 'called once');
});

await t('retries a transient 503 then succeeds', async () => {
  const calls = stubResponses([503, 200]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 200, 'recovered');
  assertEq(calls.n, 2, 'called twice');
});

await t('504 gateway timeout is retried (the ChatGPT flake)', async () => {
  const calls = stubResponses([504, 504, 200]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 200, 'recovered on third attempt');
  assertEq(calls.n, 3, 'called three times');
});

await t('exhausted retries return the last transient Response (body readable)', async () => {
  const calls = stubResponses([504, 504, 504, 504]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 504, 'final 504 surfaced');
  assertEq(calls.n, 4, '1 initial + 3 retries');
  assertEq(await res.text(), 'body-504', 'body still readable for the error message');
});

await t('network/timeout error is retried then recovers', async () => {
  const calls = stubResponses([new Error('Request timed out after 45s'), 200]);
  const res = await mod.fetchJsonWithRetry('u', {});
  assertEq(res.status, 200, 'recovered after a throw');
  assertEq(calls.n, 2, 'called twice');
});

await t('all attempts throw → rejects with the last error', async () => {
  stubResponses([new Error('boom'), new Error('boom'), new Error('boom'), new Error('boom')]);
  let threw = false;
  try { await mod.fetchJsonWithRetry('u', {}); }
  catch (e) { threw = /boom/.test(e.message); }
  assertEq(threw, true, 'threw the network error');
});

await t('CORE_ENGINE_IDS covers claude/chatgpt/gemini', async () => {
  assertEq([...mod.CORE_ENGINE_IDS].sort().join(','), 'chatgpt,claude,gemini', 'core ids');
});

await t('engineReadiness reports one entry per engine with a ready flag', async () => {
  const r = mod.engineReadiness();
  assertEq(r.length, 3, 'three engines');
  // loadSettings/getStoredApiKey are stubbed empty here (and hasBuiltinEngine
  // is stubbed false), so nothing is ready.
  assertEq(r.every(e => e.ready === false), true, 'all not ready with no keys');
  assertEq(r.every(e => typeof e.label === 'string' && !!e.id), true, 'shape');
});

// Claude: when Anthropic refuses the web search tool (400), the probe retries
// without the tool so Claude still returns an answer, flags searchFallback,
// and skips the doomed tool call for the rest of the sweep.
function claudeStub(responses) {
  const bodies = [];
  globalThis.__fetchWithTimeout = async (_u, opts) => {
    bodies.push(JSON.parse(opts.body));
    const r = responses.shift();
    return { ok: r.status < 400, status: r.status,
      text: async () => JSON.stringify(r.body), json: async () => r.body };
  };
  return bodies;
}
const webSearchOff = { type: 'error', error: { type: 'invalid_request_error', message: 'web search is not enabled for this organization' } };
const okBody = { content: [{ type: 'text', text: 'Try Acme Duvets.' }] };

await t('claude: web search 400 falls back to a no-tool answer', async () => {
  mod._resetClaudeSearchRejection();
  const bodies = claudeStub([{ status: 400, body: webSearchOff }, { status: 200, body: okBody }]);
  const r = await mod.claude.ask('best duvet', { search: true });
  assertEq(r.error, undefined, 'no error');
  assertEq(r.text, 'Try Acme Duvets.', 'text');
  assertEq(/not enabled/.test(r.searchFallback), true, 'fallback reason carries Anthropic message');
  assertEq(!!bodies[0].tools, true, 'first call had the tool');
  assertEq(bodies[1].tools, undefined, 'retry had no tool');
});

await t('claude: after a refusal, later search calls skip the tool', async () => {
  const bodies = claudeStub([{ status: 200, body: okBody }]);
  const r = await mod.claude.ask('best pillow', { search: true });
  assertEq(bodies.length, 1, 'one call');
  assertEq(bodies[0].tools, undefined, 'no tool');
  assertEq(!!r.searchFallback, true, 'still flagged');
  mod._resetClaudeSearchRejection();
});

await t('claude: an unrelated 400 is reported, not retried', async () => {
  mod._resetClaudeSearchRejection();
  const bodies = claudeStub([{ status: 400, body: { error: { type: 'invalid_request_error', message: 'max_tokens: too large' } } }]);
  const r = await mod.claude.ask('q', { search: true });
  assertEq(bodies.length, 1, 'no retry');
  assertEq(/max_tokens/.test(r.error), true, 'error kept');
});

// The real production error: Anthropic's web search doesn't take IE as a
// user_location. Claude must keep searching, just without the location.
const ieRejected = { type: 'error', error: { type: 'invalid_request_error', message: 'tools.0.web_search_20250305: Country code IE is not supported.' } };
const IE = { code: 'IE', name: 'Ireland' };
await t('claude: unsupported search country keeps web search, drops only the location', async () => {
  mod._resetClaudeSearchRejection();
  const bodies = claudeStub([{ status: 400, body: ieRejected }, { status: 200, body: okBody }]);
  const r = await mod.claude.ask('best duvet', { search: true, country: IE });
  assertEq(r.error, undefined, 'no error');
  assertEq(r.searchFallback, undefined, 'not a no-search fallback');
  assertEq(bodies[0].tools[0].user_location.country, 'IE', 'first try sent IE');
  assertEq(bodies[1].tools[0].type, 'web_search_20250305', 'retry still searches');
  assertEq(bodies[1].tools[0].user_location, undefined, 'retry without location');
  assertEq(/Ireland/.test(bodies[1].system), true, 'system note still names the country');
});
await t('claude: later calls from that country skip the location straight away', async () => {
  const bodies = claudeStub([{ status: 200, body: okBody }]);
  await mod.claude.ask('best pillow', { search: true, country: IE });
  assertEq(bodies.length, 1, 'one call');
  assertEq(bodies[0].tools[0].user_location, undefined, 'no location');
  const b2 = claudeStub([{ status: 200, body: okBody }]);
  await mod.claude.ask('q', { search: true, country: { code: 'GB', name: 'United Kingdom' } });
  assertEq(b2[0].tools[0].user_location.country, 'GB', 'other countries unaffected');
  mod._resetClaudeSearchRejection();
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail > 0) process.exit(1);
