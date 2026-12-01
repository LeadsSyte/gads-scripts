// "Generate in bulk" on the Monthly Reports board: failed/blocked runs are
// highlighted with the reason, the selection shortcuts tick the right rows,
// and Generate launches one server run per ticked client.

import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, test, expect, vi, beforeEach } from 'vitest';

const M = '2026-11';
let rows;
vi.mock('../../src/lib/supabase.js', () => ({
  supabase: {
    from: () => ({ select: () => ({ like: (_c, pat) => Promise.resolve({ data: pat.startsWith('reportscan:') ? rows : [], error: null }) }) })
  }
}));
vi.mock('../../src/modules/cms/proxyAuth.js', () => ({ proxyAuthHash: async () => 'h' }));

const { default: BulkReportsPanel } = await import('../../src/modules/reports/BulkReportsPanel.jsx');

const acct = { google_account_email: 'seo@syte.co.za' };
const clients = [
  { id: 'a', name: 'Alpha', gsc_property: 'sc-domain:a', ...acct },
  { id: 'b', name: 'Bravo', gsc_property: 'sc-domain:b', ...acct },
  { id: 'c', name: 'Charlie', ...acct },
  { id: 'd', name: 'Delta', gsc_property: 'sc-domain:d', ...acct }
];

beforeEach(() => {
  const now = new Date().toISOString();
  rows = [{ data: { client_id: 'b', month: M, status: 'blocked', error: 'Search Console check failed: no data', updated_at: now } }];
  global.fetch = vi.fn(async () => ({ status: 202 }));
});

const rowOf = name => screen.getByText(name).closest('tr');
const box = name => within(rowOf(name)).getByRole('checkbox');

describe('BulkReportsPanel', () => {
  test('highlights the blocked run and the client missing Search Console', async () => {
    render(<BulkReportsPanel clients={clients} month={M} generated={[{ client_id: 'd', month: M, report_type: 'seo' }]} />);
    await waitFor(() => expect(within(rowOf('Bravo')).getByText('Blocked')).toBeTruthy());
    expect(within(rowOf('Bravo')).getByText(/no data/)).toBeTruthy();
    expect(within(rowOf('Charlie')).getByText('Needs set-up')).toBeTruthy();
    expect(within(rowOf('Delta')).getByText('Generated')).toBeTruthy();
    expect(screen.getByText('Select failed (1)')).toBeTruthy();
  });

  test('select all, untick one, generate → one run per ticked client', async () => {
    const u = userEvent.setup();
    render(<BulkReportsPanel clients={clients} month={M} generated={[]} />);
    await waitFor(() => screen.getByText('Blocked'));
    await u.click(screen.getByText('Select all'));
    await u.click(rowOf('Charlie'));
    expect(box('Charlie').checked).toBe(false);
    expect(box('Alpha').checked).toBe(true);
    await u.click(screen.getByText(/Generate 3 selected/));
    await u.click(screen.getByText('Replace it'));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3));
    const sent = global.fetch.mock.calls.map(c => JSON.parse(c[1].body));
    expect(sent.map(b => b.clientId).sort()).toEqual(['a', 'b', 'd']);
    expect(sent.every(b => b.month === M && b.force === true && b.notify === false)).toBe(true);
    expect(global.fetch.mock.calls[0][0]).toContain('report-run-background');
  });

  test('"Select failed" ticks only the failed client', async () => {
    const u = userEvent.setup();
    render(<BulkReportsPanel clients={clients.slice(0, 2)} month="2026-11" generated={[]} />);
    await waitFor(() => screen.getByText('Select failed (1)'));
    await u.click(screen.getByText('Select failed (1)'));
    expect(box('Bravo').checked).toBe(true);
    expect(box('Alpha').checked).toBe(false);
  });
});
