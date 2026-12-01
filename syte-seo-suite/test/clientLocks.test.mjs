// A client's saved Search Console / GA4 connection is locked: whole-row saves
// from stale in-memory copies (AEO snapshot, report generation, AutoWrite,
// Content Engine, CMS push) used to write the old, empty value back, so the
// property "unsaved itself" every month. Only the client editor changes these
// fields, and it confirms before clearing or replacing a saved property.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const L = await import(pathToFileURL(path.join(__dirname, '../src/lib/clientLocks.js')).href);
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('PASS', name); pass++; } catch (e) { console.log('FAIL', name, '->', e.message); fail++; } }
function eq(a, b, label) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((label || 'eq') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }
function ok(v, label) { if (!v) throw new Error((label || 'assertion') + ' falsy'); }

t('a whole-row save from a stale copy cannot touch the Google fields', () => {
  const stale = { id: 'c1', name: 'Acme', aeo_probes: [1], gsc_property: '', gsc_account_email: '', ga4_property_id: '', ga4_account_email: null, google_account_email: '' };
  const out = L.lockGoogleFields(stale);
  eq(Object.keys(out).sort(), ['aeo_probes', 'id', 'name']);
  ok(stale.gsc_property === '', 'input not mutated');
});

t('the client editor opts in', () => {
  const p = { id: 'c1', gsc_property: 'sc-domain:acme.co.za' };
  eq(L.lockGoogleFields(p, { googleFields: true }), p);
});

t('the editor writes only the Google fields it changed', () => {
  const initial = { gsc_property: 'sc-domain:acme.co.za', gsc_account_email: 'a@syte.co.za', ga4_property_id: '123' };
  eq(L.changedGoogleFields(initial, { ...initial }), {});
  eq(L.changedGoogleFields(initial, { ...initial, gsc_account_email: 'b@syte.co.za' }), { gsc_account_email: 'b@syte.co.za' });
  eq(L.changedGoogleFields({}, { gsc_property: 'sc-domain:new.co.za' }), { gsc_property: 'sc-domain:new.co.za' });
  eq(L.changedGoogleFields(initial, { ...initial, gsc_property: '' }), { gsc_property: '' });
});

t('clearing or replacing a saved property asks first; setting a new one does not', () => {
  const initial = { gsc_property: 'sc-domain:acme.co.za', ga4_property_id: '' };
  ok(/Remove the saved Search Console property/.test(L.lockedPropertyChange(initial, { gsc_property: '' })));
  ok(/Replace the saved Search Console property sc-domain:acme\.co\.za with https:\/\/acme\.co\.za\//.test(L.lockedPropertyChange(initial, { gsc_property: 'https://acme.co.za/' })));
  eq(L.lockedPropertyChange(initial, { ga4_property_id: '999' }), null, 'first GA4 pick');
  eq(L.lockedPropertyChange(initial, { gsc_account_email: 'x@y' }), null, 'account change');
});

t('upsertClient applies the lock on updates; the store and editor pass the opt-in', () => {
  const sb = read('src/lib/supabase.js');
  ok(/\.update\(lockGoogleFields\(payload, opts\)\)/.test(sb), 'supabase update path');
  ok(/lockGoogleFields\(client, opts\)/.test(sb), 'localStorage update path');
  ok(/async save\(client, opts\)[\s\S]{0,80}upsertClient\(client, opts\)/.test(read('src/store/useClients.js')), 'store forwards opts');
  ok(/save\(payload, \{ googleFields: true \}\)/.test(read('src/components/ClientModal.jsx')), 'editor opts in');
});

t('account binding in the report flow writes only its own fields', () => {
  const mr = read('src/modules/reports/MonthlyReport.jsx');
  ok(!/const patch = \{ \.\.\.(c|client)\b/.test(mr), 'no whole-row patch');
  ok((mr.match(/updateClientFields\(/g) || []).length >= 2);
});

t('the bot API cannot blank a saved property', () => {
  ok(/is locked once set/.test(read('netlify/functions/lib/apiRouter.js')));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
