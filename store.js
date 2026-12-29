'use strict';
/* Speicher: jeder Eintrag hat einen Schlüssel und einen Zeitstempel. Lokal sofort, danach Abgleich mit Supabase.
   Der neuere Zeitstempel gewinnt. Gelöschtes bleibt als leerer Eintrag, damit andere Geräte es mitbekommen. */
const Store = (() => {
  const LK = 'floskitchen-web-v1';
  let D = {}, dirty = new Set(), sb = null, uid = null, running = false, again = false, onChange = () => {}, onState = () => {};
  try { const l = JSON.parse(localStorage.getItem(LK) || '{}'); D = l.D || {}; dirty = new Set(l.dirty || []); } catch (e) {}
  const local = () => { try { localStorage.setItem(LK, JSON.stringify({ D, dirty: [...dirty], uid })); } catch (e) { onState('Speicher auf diesem Gerät ist voll'); } };
  const owner = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}').uid || null; } catch (e) { return null; } };
  function get(k, def) { const e = D[k]; return e && e.data != null ? e.data : def; }
  function put(k, data) { D[k] = { u: Math.max(Date.now(), (D[k]?.u || 0) + 1), data }; dirty.add(k); local(); sync(); }
  const keys = p => Object.keys(D).filter(k => k.startsWith(p) && D[k].data != null);
  async function sync() {
    if (!sb || !uid) return;
    if (running) { again = true; return; }
    running = true; let changed = false;
    try {
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('kitchen_docs').select('key,u,data').order('key').range(from, from + 999);
        if (error) throw error;
        for (const r of data) if (!D[r.key] || +r.u > D[r.key].u) { D[r.key] = { u: +r.u, data: r.data }; dirty.delete(r.key); changed = true; }
        if (data.length < 1000) break;
      }
      const send = [...dirty];
      if (send.length) {
        const rows = send.map(k => ({ user_id: uid, key: k, u: D[k].u, data: D[k].data, updated_at: new Date().toISOString() }));
        const { error } = await sb.from('kitchen_docs').upsert(rows, { onConflict: 'user_id,key' });
        if (error) throw error;
        rows.forEach(r => { if (D[r.key].u === r.u) dirty.delete(r.key); });
      }
      local(); onState('');
    } catch (e) { onState(navigator.onLine ? 'Abgleich klappt gerade nicht, deine Daten bleiben auf diesem Gerät' : 'Offline, Abgleich folgt später'); }
    running = false;
    if (changed) onChange();
    if (again) { again = false; sync(); }
  }
  function start(client, id) { if (owner() && owner() !== id) { D = {}; dirty.clear(); } sb = client; uid = id; local(); return sync(); }
  function stop() { uid = null; }
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  return { get, put, keys, sync, start, stop, owner, wipe() { D = {}; dirty.clear(); try { localStorage.removeItem(LK); } catch (e) {} },
    pending: () => dirty.size, set onChange(f) { onChange = f; }, set onState(f) { onState = f; } };
})();
