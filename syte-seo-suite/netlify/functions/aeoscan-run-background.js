// AEO Autopilot run for ONE client (background function, ~15 min).
// POST { clientId, restart? } with X-Suite-Auth. See lib/aeoScan.js.
// Saves the checked optimisations to the AEO Engine. Then either emails the
// summary, or — when the client has publishing_profile.aeofix_auto on —
// hands over to aeofix-background, which adds them and emails what it did.

import { runAeoScan, newAeoState } from './lib/aeoScan.js';
import { installDomParser } from './lib/techScan.js';
import { claudeCompleteServer, openaiJson } from './lib/serverAi.js';
import { getServerSupabase } from './lib/serverSupabase.js';
import { installServerAuthGlobals, authorize, fromEvent, internalHeaders } from './lib/requireAuth.js';
import { fetchGscPages } from './lib/serverGsc.js';
import { loadClient } from './lib/autopilotStore.js';
import { fetchLiveHtml } from './lib/techStore.js';
import { loadAeoPrior, saveAeoRow, loadAeoState, saveAeoState, trafficFromGsc } from './lib/aeoStore.js';
import { emailAeoSummary, startAutoFixes } from './lib/runNotify.js';
import { autoSendToBot } from './lib/grokQueue.js';
import { loadAeoFixes } from './lib/aeoStore.js';
import { fixKey } from './lib/aeoFix.js';
import { hasWordPress } from './lib/wpClient.js';
import { hasShopify } from './lib/shopifyClient.js';
import { getPublishingProfile } from '../../src/modules/cms/publishingProfile.js';
import { discoverSiteUrls } from '../../src/modules/aeo/sitemap.js';

const BUDGET_MS = 14 * 60 * 1000;
const MAX_HOPS = 6;
const STALE_MS = 20 * 60 * 1000;

export async function handler(event) {
  const auth = await authorize(fromEvent(event));
  if (!auth.ok) { console.error('[aeoscan-run-background] unauthorized call'); return { statusCode: auth.status }; }
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return { statusCode: 400 }; }
  const { clientId, hop = 0 } = body;
  if (!clientId) return { statusCode: 400 };

  const started = Date.now();
  const supabase = getServerSupabase();
  const base = (process.env.URL || 'https://syte-seo-suite.netlify.app').replace(/\/+$/, '');
  globalThis.__SYTE_FN_BASE = base; // sitemap discovery calls page-proxy by URL
  installServerAuthGlobals();
  installDomParser();
  let state = null;
  let client = null;
  try {
    client = await loadClient(supabase, clientId);
    state = await loadAeoState(supabase, clientId);
    const running = state && ['queued', 'discovering', 'generating', 'checking', 'saving'].includes(state.status);
    const fresh = state && Date.now() - new Date(state.updated_at).getTime() < STALE_MS;
    if (hop === 0 && running && fresh) return { statusCode: 202 };
    if (hop === 0 || !state) state = newAeoState(client);
    state.hops = hop;
    state.error = null;
    await saveAeoState(supabase, state);

    const { more } = await runAeoScan(client, state, {
      discover: c => discoverSiteUrls(c, { maxPages: 500 }),
      trafficRows: async c => trafficFromGsc(await fetchGscPages(supabase, c)),
      loadPrior: c => loadAeoPrior(supabase, c),
      complete: claudeCompleteServer,
      fetchHtml: fetchLiveHtml,
      checkOpt: ({ system, user }) => openaiJson({ system, user, max_tokens: 400 }),
      saveRow: (row, existing) => saveAeoRow(supabase, row, existing),
      saveState: s => saveAeoState(supabase, s),
      timeLeftMs: () => BUDGET_MS - (Date.now() - started)
    });

    if (more) {
      if (hop + 1 > MAX_HOPS) throw new Error('Stopped after ' + MAX_HOPS + ' continuations');
      await fetch(base + '/.netlify/functions/aeoscan-run-background', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...internalHeaders() },
        body: JSON.stringify({ clientId, hop: hop + 1 })
      });
    } else {
      const auto = state.status === 'done' && getPublishingProfile(client).aeofix_auto;
      if (!auto || !(await startAutoFixes('aeofix-background', clientId, base))) {
        if (await autoSendToBot(supabase, client, 'aeo', state, { getPublishingProfile, loadFixes: loadAeoFixes, keyOf: fixKey, hasSite: c => hasWordPress(c) || hasShopify(c) })) await saveAeoState(supabase, state).catch(() => {});
        await emailAeoSummary(supabase, client, state, base);
      }
    }
  } catch (e) {
    console.error('[aeoscan] failed:', e.message);
    if (state) {
      state.status = 'failed';
      state.error = String(e.message || e).slice(0, 400);
      state.updated_at = new Date().toISOString();
      try { await saveAeoState(supabase, state); } catch { /* nothing more */ }
      await emailAeoSummary(supabase, client || { id: clientId, name: state.client_name || 'Client' }, state, base);
    }
  }
  return { statusCode: 202 };
}
