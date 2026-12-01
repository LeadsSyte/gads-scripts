import { create } from 'zustand';
import { listClients, upsertClient, deleteClient } from '../lib/supabase.js';

// The app shell waits on the first load, so a Supabase request that never
// answers (project paused, network stall) must not hold it on "Loading…".
const LOAD_TIMEOUT_MS = 20000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Supabase did not respond within ${ms / 1000}s — the project may be paused or unreachable.`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const useClients = create((set, get) => ({
  clients: [],
  selectedId: null,
  loading: false,
  error: null,

  async load() {
    set({ loading: true, error: null });
    try {
      const clients = await withTimeout(listClients(), LOAD_TIMEOUT_MS);
      let selectedId = get().selectedId;
      const lastId = localStorage.getItem('syte-suite-selected-client');
      if (!selectedId && lastId && clients.some(c => c.id === lastId)) selectedId = lastId;
      if (!selectedId && clients.length) selectedId = clients[0].id;
      set({ clients, selectedId, loading: false });
    } catch (e) {
      set({ error: e.message, loading: false });
    }
  },

  select(id) {
    localStorage.setItem('syte-suite-selected-client', id || '');
    set({ selectedId: id });
  },

  // opts.googleFields: see upsertClient — only the client editor passes it.
  async save(client, opts) {
    const saved = await upsertClient(client, opts);
    await get().load();
    if (saved?.id) get().select(saved.id);
    return saved;
  },

  async remove(id) {
    await deleteClient(id);
    if (get().selectedId === id) set({ selectedId: null });
    await get().load();
  },

  current() {
    return get().clients.find(c => c.id === get().selectedId) || null;
  }
}));
