"use strict";

// Each local mutation and its upload token share a storage write, including deletions.
class AccountJournal {
  constructor(project, owner, onWrite) {
    this.owner = owner;
    this.logoutKey = "setline.logout." + project;
    this.epoch = localStorage.getItem(this.logoutKey);
    this.prefix = "setline.cloud." + project + "." + owner + ".";
    this.entries = this.prefix + "entry.";
    this.onWrite = onWrite;
  }
  get active() {
    return this.epoch === localStorage.getItem(this.logoutKey);
  }
  keys() {
    return Object.keys(localStorage).filter((key) => key.startsWith(this.entries))
      .map((key) => key.slice(this.entries.length));
  }
  record(key) {
    return JSON.parse(localStorage.getItem(this.entries + key)) ||
      { body: null, base: null, edit: null, revision: 0 };
  }
  read(key) {
    return this.record(key).body;
  }
  save(key, record) {
    localStorage.setItem(this.entries + key, JSON.stringify(record));
  }
  write(key, body) {
    if (!this.active) throw Error("Sign in again to save changes.");
    const record = this.record(key);
    if (record.body === body) return;
    this.save(key, { ...record, body, edit: crypto.randomUUID() });
    this.onWrite();
  }
  pending() {
    return this.keys().map((key) => ({ key, ...this.record(key) })).filter((r) => r.edit);
  }
  get cursor() {
    return localStorage.getItem(this.prefix + "cursor");
  }
  advance(revision) {
    localStorage.setItem(this.prefix + "cursor", String(Math.max(Number(this.cursor), revision)));
  }
  receive(row, sent) {
    const local = this.record(row.key);
    if (row.revision <= local.revision) return false;
    const next = { body: row.body, base: row.version, revision: row.revision, edit: null };
    if (local.edit && local.body !== row.body) {
      next.body = local.body;
      next.edit = local.edit;
      // Preserve edits typed while their preceding version was in flight.
      if (row.version !== sent?.edit && row.version !== local.base)
        next.conflict = { body: row.body };
    }
    this.save(row.key, next);
    return local.body !== next.body;
  }
  resolve(key, keepLocal) {
    const r = this.record(key);
    if (!r.conflict) return;
    if (!keepLocal) {
      r.body = r.conflict.body;
      r.edit = null;
    }
    delete r.conflict;
    this.save(key, r);
    this.onWrite();
  }
  clear() {
    // Invalidate outstanding downloads in sibling tabs before erasing the cache.
    localStorage.setItem(this.logoutKey, crypto.randomUUID());
    for (const key of this.keys()) localStorage.removeItem(this.entries + key);
    localStorage.removeItem(this.prefix + "cursor");
  }
}

const CloudSync = (() => {
  const config = SETLINE_SUPABASE;
  const enabled = Boolean(config.url || config.publishableKey);
  let client, account, signingOut, userEmail = "", phase = "loading", message = "", timer;
  const busy = new Set();
  const notify = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
  function status(value) {
    message = value;
    notify("sync-status");
  }
  function show(value) {
    phase = value;
    notify("sync-view");
  }
  function schedule(delay = 0) {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  }
  function changed() {
    status(navigator.onLine ? "Changes pending" : "Offline · changes saved on this device");
    schedule(650);
  }
  function sessionChanged(session) {
    if (session?.user.id === account?.owner && account) return;
    clearTimeout(timer);
    if (!session && account && account === signingOut) account.clear();
    account = session ? new AccountJournal(new URL(config.url).host, session.user.id, changed) : null;
    Journal.useAccountStore(account);
    userEmail = session?.user.email || "";
    message = "";
    show(account ? (account.cursor === null ? "opening" : "journal") : "login");
    if (account) {
      status("Checking for changes…");
      schedule();
    }
  }
  async function exchange(store) {
    if (store !== account || !store.active) return;
    const changes = store.pending().filter((r) => !r.conflict)
      .map(({ key, base, edit, body }) => ({ key, base, edit, body }));
    if (changes.length) status("Syncing…");
    const { data, error } = await client.rpc("setline_sync", {
      expected_owner: store.owner, since_revision: Number(store.cursor), changes,
    }).abortSignal(AbortSignal.timeout(20000));
    if (store !== account || !store.active) return;
    if (error) throw error;
    const sent = new Map(changes.map((r) => [r.key, r]));
    const changedKeys = [];
    let revision = Number(store.cursor);
    for (const row of data) {
      if (store.receive(row, sent.get(row.key))) changedKeys.push(row.key);
      revision = Math.max(revision, row.revision);
    }
    // Advance only after every downloaded record is durable on this device.
    store.advance(revision);
    if (phase === "opening") show("journal");
    if (changedKeys.length) notify("sync-data", changedKeys);
    const pending = store.pending();
    if (pending.some((r) => r.conflict)) status("Review sync conflict");
    else status(pending.length ? "Changes pending" : "Synced");
    if (pending.some((r) => !r.conflict)) schedule();
  }
  async function sync() {
    const store = account;
    if (!store || busy.has(store)) return;
    busy.add(store);
    try {
      if (!navigator.onLine) {
        status("Offline · changes stay on this device");
        return;
      }
      if (navigator.locks) {
        await navigator.locks.request(store.prefix + "sync", () => exchange(store));
      } else await exchange(store);
    } catch (error) {
      if (store !== account || !store.active) return;
      if (error.code === "PGRST202" || error.code === "42501")
        status("Sync unavailable · check the Supabase setup");
      else status("Sync paused · retry when connected");
    } finally {
      busy.delete(store);
    }
  }
  function start() {
    if (!enabled) {
      show("journal");
      status("Stored in this browser");
      return;
    }
    try {
      const url = new URL(config.url);
      if (url.protocol !== "https:" || !config.publishableKey.startsWith("sb_publishable_"))
        throw Error("Invalid public configuration");
      client = supabase.createClient(url.origin, config.publishableKey, {
        auth: { detectSessionInUrl: false, storageKey: "setline.auth." + url.host },
      });
      client.auth.onAuthStateChange((_event, session) => sessionChanged(session));
    } catch {
      show("setup");
      status("Check the Project URL and publishable key in sync-config.js, then reload.");
      return;
    }
    window.addEventListener("storage", (e) => {
      if (account && e.key === account.logoutKey && !account.active) sessionChanged(null);
    });
    window.addEventListener("online", () => schedule());
    window.addEventListener("offline", () => { if (account) status("Offline · changes stay on this device"); });
    window.addEventListener("focus", () => schedule());
    window.addEventListener("pageshow", () => schedule());
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden || account?.pending().length) schedule();
    });
    setInterval(() => { if (!document.hidden) schedule(); }, 30000);
  }
  async function signIn(email, password) {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }
  async function signOut() {
    const store = account;
    if (store?.pending().length &&
      !confirm("Some changes are only on this device. Discard them and sign out?")) return;
    signingOut = store;
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error && account === store) throw error;
    } finally {
      signingOut = null;
    }
  }
  return {
    start, signIn, signOut, sync, enabled,
    get phase() { return phase; },
    get message() { return message; },
    get email() { return userEmail; },
    get store() { return account; },
  };
})();
