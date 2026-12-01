// Google connection fields are locked: once a client's Search Console / GA4
// property and the accounts they read through are saved, only a deliberate
// edit in the client editor (Edit Client → Google Connections) changes them.
//
// Why: many flows save the WHOLE client row from an in-memory copy — the AEO
// snapshot (which runs for 30+ minutes), report generation, AutoWrite, the
// Content Engine, CMS push. When that copy was loaded before the property
// was picked, or is otherwise stale, the save wrote the old (often empty)
// value back, and the client's Search Console "unsaved itself" every month
// when those runs came round. Stripping these fields from every save that
// doesn't explicitly opt in makes that impossible.
//
// Pure — test/clientLocks.test.mjs.

export const GOOGLE_CONNECTION_FIELDS = [
  'gsc_property', 'gsc_account_email',
  'ga4_property_id', 'ga4_account_email',
  'google_account_email'
];

// The payload for an UPDATE of an existing client. Without googleFields the
// locked fields are dropped, so the database keeps whatever it has.
export function lockGoogleFields(payload, { googleFields = false } = {}) {
  if (googleFields || !payload) return payload;
  const out = { ...payload };
  for (const k of GOOGLE_CONNECTION_FIELDS) delete out[k];
  return out;
}

// The Google fields the client editor actually changed, compared with the
// values it opened with. Unchanged ones are left out, so an editor opened on
// a stale copy can't revert a property someone else has since set.
export function changedGoogleFields(initial, current) {
  const out = {};
  for (const k of GOOGLE_CONNECTION_FIELDS) {
    const a = String(initial?.[k] ?? '').trim();
    const b = String(current?.[k] ?? '').trim();
    if (a !== b) out[k] = current?.[k] ?? '';
  }
  return out;
}

// What the editor should confirm before saving: clearing or replacing a
// saved property. null when nothing locked is being overwritten.
export function lockedPropertyChange(initial, changed) {
  const lines = [];
  const label = { gsc_property: 'Search Console property', ga4_property_id: 'GA4 property' };
  for (const k of ['gsc_property', 'ga4_property_id']) {
    if (!(k in changed)) continue;
    const was = String(initial?.[k] ?? '').trim();
    const now = String(changed[k] ?? '').trim();
    if (!was) continue;
    lines.push(now
      ? `Replace the saved ${label[k]} ${was} with ${now}?`
      : `Remove the saved ${label[k]} ${was}? Reports for this client will stop until one is set again.`);
  }
  return lines.length ? lines.join('\n\n') : null;
}
