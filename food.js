'use strict';
/* Lebensmittel: Barcode-Scanner, Suche bei Open Food Facts, eigene Produkte, Mengen-Dialog.
   Ein Lebensmittel ist {n, unit, per, k, p, c, f, serv?, code?}: Werte gelten je `per` Einheiten (100 g oder 1 Stück). */
const $ = i => document.getElementById(i);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : NaN; };
const r1 = v => Math.round(v * 10) / 10;
const de = v => String(v).replace('.', ',');

const Food = (() => {
  const API = 'https://world.openfoodfacts.org';
  const FIELDS = 'code,product_name,product_name_de,brands,quantity,serving_quantity,nutriments';
  // Prüfziffer von EAN-8, UPC-A und EAN-13: fängt Fehllesungen und Tippfehler ab
  function validCode(c) { if (!/^(\d{8}|\d{12}|\d{13})$/.test(c)) return false; const d = [...c].map(Number), chk = d.pop(); return (10 - d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === chk; }
  function fromOFF(p) {
    const n = p.nutriments || {}, g = k => { const v = num(n[k + '_100g']); return isNaN(v) ? null : r1(v); };
    let k = g('energy-kcal'); if (k == null && g('energy') != null) k = Math.round(g('energy') / 4.184);
    const name = (p.product_name_de || p.product_name || '').trim(), brand = String(Array.isArray(p.brands) ? p.brands[0] || '' : p.brands || '').split(',')[0].trim();
    const s = num(p.serving_quantity);
    return { n: ((name || 'Unbenanntes Produkt') + (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? ', ' + brand : '')).slice(0, 80), info: p.quantity || '',
      unit: /\d\s*(ml|cl|l)\b/i.test(p.quantity || '') ? 'ml' : 'g', per: 100, k, p: g('proteins'), c: g('carbohydrates'), f: g('fat'), serv: s > 0 && s < 1000 ? s : null, code: p.code };
  }
  async function off(path) { try { return await once(path); } catch (e) { if (e.message === 'viel') throw e; await new Promise(r => setTimeout(r, 1500)); return once(path); } }
  async function once(path) { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(API + path, { signal: c.signal }); if (r.status === 404) return {}; if (!r.ok) throw new Error(r.status === 429 ? 'viel' : 'netz'); return await r.json(); } finally { clearTimeout(t); } }
  const saved = () => Store.get('prod', []);
  async function byCode(code) {
    const alt = code.length === 12 ? '0' + code : code;
    const s = saved().find(x => x.code === code || x.code === alt); if (s) return s;
    const j = await off('/api/v2/product/' + alt + '.json?fields=' + FIELDS);
    if (j.status !== 1 || !j.product) return null;
    const f = { ...fromOFF(j.product), code: alt }; return f.k == null && f.n === 'Unbenanntes Produkt' ? null : f;
  }
  async function search(q) { const j = await off('/cgi/search.pl?search_simple=1&action=process&json=1&page_size=20&countries_tags_en=germany&fields=' + FIELDS + '&search_terms=' + encodeURIComponent(q)); return (j.products || []).map(fromOFF).filter(x => x.k != null && x.n); }
  function keep(f) { const l = saved().filter(x => !(f.code && x.code === f.code) && x.n !== f.n); l.unshift(f); Store.put('prod', l.slice(0, 400)); }
  const basics = Object.keys(I).filter(k => KF[k][0] > 0).map(k => { const [n, unit, , , p] = I[k], [kc, f] = KF[k], per = unit === 'g' || unit === 'ml' ? 100 : 1;
    return { n: n.replace(/ \(.*\)/, ''), unit, per, k: Math.round(kc * per), p: r1(p * per), f: r1(f * per), c: r1(Math.max(0, kc - 4 * p - 9 * f) / 4 * per), basic: 1 }; });
  const calc = (f, q) => { const m = q / f.per; return { k: Math.round((f.k || 0) * m), p: r1((f.p || 0) * m), c: r1((f.c || 0) * m), f: r1((f.f || 0) * m) }; };
  const line = f => `${de(f.k ?? '?')} kcal · ${de(f.p ?? '?')} g Eiweiß je ${f.per === 1 ? f.unit : '100 ' + f.unit}`;

  /* ---- Scanner: eingebauter Leser des Browsers, sonst ZXing ---- */
  let stream = null, stopScan = null;
  function lib() { return window.ZXing ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'zxing.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); }
  async function openCam(video, found) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Dieser Browser gibt keine Kamera frei. Tippe die Nummer ein.');
    let alive = true; stopScan = () => { alive = false; stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const my = stopScan;
    let st;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Die Kamera ist für diese Seite gesperrt. Tippe im Browser auf das Schloss neben der Adresse und erlaube sie.' : 'Keine Kamera gefunden. Tippe die Nummer ein.'); }
    if (!alive) { st.getTracks().forEach(t => t.stop()); return; }
    stream = st; video.srcObject = st; await video.play().catch(() => {});
    const tr = st.getVideoTracks()[0], cap = tr.getCapabilities?.() || {};
    if (cap.focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (cap.torch && $('torch')) { let on = false; $('torch').hidden = false; $('torch').onclick = () => { on = !on; tr.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); $('torch').textContent = on ? 'Licht aus' : 'Licht an'; }; }
    let read;
    const want = ['ean_13', 'ean_8', 'upc_a'];
    let native = false; try { native = 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13'); } catch (e) {}
    if (native) { const d = new BarcodeDetector({ formats: want }); read = async () => (await d.detect(video)).map(b => b.rawValue); }
    else {
      await lib(); const Z = window.ZXing, R = new Z.MultiFormatReader(), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      R.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A]], [Z.DecodeHintType.TRY_HARDER, true]]));
      read = async () => { const w = video.videoWidth, h = video.videoHeight; if (!w) return []; const ch = Math.round(h * .6); cv.width = w; cv.height = ch; cx.drawImage(video, 0, (h - ch) / 2, w, ch, 0, 0, w, ch);
        try { return [R.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText()]; } catch (e) { return []; } };
    }
    // Erst wenn derselbe Code zweimal gelesen wurde, gilt er
    let last = '';
    while (alive) { let codes = []; try { codes = await read(); } catch (e) {} if (!alive) break; const c = codes.find(validCode);
      if (c && c === last) { my(); navigator.vibrate?.(80); found(c); return; } if (c) last = c; await new Promise(r => setTimeout(r, 130)); }
  }

  /* ---- Dialog ---- */
  let done = null, opts = {}, tab = 'suche', list = [];
  const dlg = () => $('food');
  function close() { stopScan?.(); stopScan = null; if (dlg().open) dlg().close(); done = null; }
  function head(t, back) { return `<div class="dh">${back ? `<button class="ic" data-f="${back}" aria-label="Zurück">←</button>` : ''}<h2>${t}</h2><button class="ic" data-f="close" aria-label="Schließen">✕</button></div>`; }
  /* pick({title, meal}, cb): cb bekommt {n, q, unit, k, p, c, f, meal} */
  function pick(o, cb, start) { opts = o; done = cb; if (!dlg().open) dlg().showModal(); start === 'scan' ? showScan() : showSearch(); }
  function rows(l, from) { return l.map((f, i) => `<li><button class="fr" data-f="take" data-i="${from + i}"><b>${esc(f.n)}</b><span>${f.info ? esc(f.info) + ' · ' : ''}${esc(line(f))}</span></button></li>`).join(''); }
  function local(q) { const s = q.toLowerCase(); return [...saved(), ...basics].filter(f => f.n.toLowerCase().includes(s)).slice(0, q ? 30 : 25); }
  function showSearch(q = '') {
    stopScan?.(); tab = 'suche'; list = local(q);
    dlg().innerHTML = head(esc(opts.title || 'Lebensmittel')) + `<div class="row nw"><input id="fq" type="search" placeholder="z. B. Skyr" aria-label="Lebensmittel suchen" value="${esc(q)}" autocomplete="off"><button class="pri scan" data-f="scan">${ICON.scan}<span>Scannen</span></button></div>
      <div id="fres"></div><button class="wide" data-f="new">Selbst anlegen</button>`;
    drawRes(q);
  }
  function drawRes(q, note = '') { $('fres').innerHTML = `<ul class="fl">${rows(list, 0)}</ul>${note ? `<p class="dim">${note}</p>` : ''}${q.trim().length > 2 && !note ? `<button class="wide" data-f="online">„${esc(q)}“ in der Produktdatenbank suchen</button>` : ''}`; }
  async function online() { const q = $('fq').value.trim(); $('fres').innerHTML = '<p class="dim">Suche läuft …</p>';
    try { const l = await search(q); if (!$('fq') || $('fq').value.trim() !== q) return; list = l; drawRes(q, l.length ? 'Daten von Open Food Facts, einer offenen Datenbank. Vergleiche im Zweifel mit der Packung.' : 'Nichts gefunden. Du kannst das Produkt scannen oder selbst anlegen.'); }
    catch (e) { if ($('fres')) $('fres').innerHTML = `<p class="dim">${e.message === 'viel' ? 'Zu viele Anfragen, warte eine Minute.' : 'Die Produktdatenbank ist gerade überlastet oder du bist offline. Scannen klappt oft trotzdem.'}</p><button class="wide" data-f="online">Nochmal versuchen</button>`; } }
  async function showScan() {
    stopScan?.(); tab = 'scan';
    dlg().innerHTML = head('Barcode scannen', 'search') + `<div class="cam"><video id="cam" playsinline muted></video><i></i><button id="torch" hidden>Licht an</button></div><p id="smsg" class="dim" role="status">Halte den Strichcode in den Rahmen, etwa 15 cm entfernt.</p>
      <form id="codef" class="row nw"><input id="code" inputmode="numeric" placeholder="Oder Nummer eintippen" aria-label="Barcode-Nummer" autocomplete="off"><button>Suchen</button></form>`;
    try { await openCam($('cam'), lookup); } catch (e) { if ($('smsg')) { $('smsg').textContent = e.message; document.querySelector('.cam').hidden = true; } }
  }
  async function lookup(code) {
    if (!validCode(code)) { $('smsg').textContent = 'Diese Nummer stimmt nicht. Es sind 8, 12 oder 13 Ziffern.'; return; }
    stopScan?.(); dlg().innerHTML = head('Barcode ' + code, 'scan') + '<p class="dim" role="status">Produkt wird gesucht …</p>';
    const mine = done;
    try { const f = await byCode(code); if (done !== mine || !dlg().open) return;
      if (!f) showNew({ code }, 'Dieses Produkt kennt die Datenbank noch nicht. Trag es einmal ein, danach erkennt der Scanner es.');
      else if (f.k == null || f.p == null || f.f == null || f.c == null) showNew(f, 'Bei diesem Produkt fehlen Nährwerte. Ergänze sie von der Packung.');
      else showAmount(f); }
    catch (e) { if (done !== mine || !dlg().open) return; dlg().innerHTML = head('Barcode ' + code, 'scan') + `<p>Die Produktdatenbank antwortet nicht. Prüfe deine Verbindung.</p><button class="wide pri" data-f="retry" data-code="${code}">Nochmal versuchen</button><button class="wide" data-f="new" data-code="${code}">Selbst eintragen</button>`; }
  }
  const NF = [['k', 'kcal'], ['p', 'Eiweiß g'], ['c', 'Kohlen&shy;hydrate g'], ['f', 'Fett g']];
  let draft = {};
  function showNew(f = {}, note = 'Trag die Werte je 100 g ein, wie sie auf der Packung stehen.') { stopScan?.(); draft = f;
    dlg().innerHTML = head('Produkt anlegen', 'search') + `<p class="dim">${note}</p><form id="newf"><label class="f" for="nn">Name</label><input id="nn" required maxlength="80" value="${esc(f.n && f.n !== 'Unbenanntes Produkt' ? f.n : '')}"><div class="g2">${NF.map(([k, l]) => `<div><label class="f" for="n${k}">${l}</label><input id="n${k}" inputmode="decimal" required value="${f[k] != null ? de(f[k]) : ''}"></div>`).join('')}</div><label class="f" for="nu">Einheit</label><select id="nu"><option value="g">je 100 g</option><option value="ml" ${f.unit === 'ml' ? 'selected' : ''}>je 100 ml</option></select><p id="nerr" class="err" role="alert"></p><button class="pri wide">Speichern und weiter</button></form>`; }
  let cur = null;
  function showAmount(f) { stopScan?.(); cur = f; const g = f.per === 100, q = f.last || f.serv || (g ? 100 : 1);
    const quick = g ? [...new Set([f.serv, 50, 100, 150, 200, 250].filter(Boolean))].slice(0, 6) : f.unit === 'Portion' ? [.5, 1, 1.5, 2] : [1, 2, 3, 4];
    dlg().innerHTML = head(esc(f.n), f.fixed ? '' : 'search') + `<form id="amf"><label class="f" for="aq">Menge (${esc(f.unit)})</label><input id="aq" class="big" inputmode="decimal" value="${de(q)}" autocomplete="off"><div class="row quick">${quick.map(x => `<button type="button" data-f="q" data-q="${x}">${de(x)}</button>`).join('')}</div>
      <div class="nut" id="anut"></div>${opts.meal ? `<label class="f" for="am">Mahlzeit</label><select id="am">${Object.entries(MEALS).map(([k, l]) => `<option value="${k}" ${k === opts.meal ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}<p id="aerr" class="err" role="alert"></p><button class="pri wide">${esc(opts.ok || 'Eintragen')}</button>
      ${!f.basic && !f.fixed ? '<button type="button" class="wide" data-f="fix">Nährwerte korrigieren</button>' : ''}</form>`; drawNut(); }
  function drawNut() { const q = num($('aq').value) || 0, v = calc(cur, q); $('anut').innerHTML = NF.map(([k, l]) => `<div><b>${de(k === 'k' ? v.k : Math.round(v[k]))}</b><span>${l}</span></div>`).join(''); }
  function init() {
    const d = dlg();
    d.addEventListener('close', () => { stopScan?.(); stopScan = null; });
    d.addEventListener('cancel', () => close());
    d.addEventListener('click', e => { if (e.target === d) return close(); const b = e.target.closest('[data-f]'); if (!b) return; const a = b.dataset.f;
      if (a === 'close') close(); else if (a === 'search') showSearch(); else if (a === 'scan') showScan(); else if (a === 'online') online();
      else if (a === 'new') showNew(b.dataset.code ? { code: b.dataset.code } : { n: tab === 'suche' ? $('fq')?.value : '' }); else if (a === 'retry') lookup(b.dataset.code);
      else if (a === 'take') { const f = list[+b.dataset.i]; f.k == null || f.p == null || f.c == null || f.f == null ? showNew(f, 'Bei diesem Produkt fehlen Nährwerte. Ergänze sie von der Packung.') : showAmount(f); }
      else if (a === 'q') { $('aq').value = de(b.dataset.q); drawNut(); } else if (a === 'fix') showNew(cur); });
    d.addEventListener('input', e => { if (e.target.id === 'fq') { list = local(e.target.value); drawRes(e.target.value); } if (e.target.id === 'aq') drawNut(); });
    d.addEventListener('submit', e => { e.preventDefault(); const id = e.target.id;
      if (id === 'codef') lookup($('code').value.replace(/\D/g, ''));
      if (id === 'newf') { const v = Object.fromEntries(NF.map(([k]) => [k, num($('n' + k).value)])); if (Object.values(v).some(x => isNaN(x) || x < 0)) { $('nerr').textContent = 'Bitte überall eine Zahl eintragen, auch wenn sie 0 ist.'; return; }
        if (v.k > 950 || v.p + v.c + v.f > 105) { $('nerr').textContent = 'Das kann je 100 nicht stimmen. Hast du vielleicht kJ statt kcal genommen?'; return; }
        const f = { n: $('nn').value.trim(), unit: $('nu').value, per: 100, ...v, serv: draft.serv || null, ...(draft.code ? { code: draft.code } : {}) }; keep(f); showAmount(f); }
      if (id === 'amf') { const q = num($('aq').value); if (!(q > 0) || q > 5000) { $('aerr').textContent = 'Bitte eine Menge über 0 eintragen.'; return; }
        const f = cur, cb = done, meal = $('am')?.value; if (!f.basic && !f.fixed) { const { info, ...s } = f; keep({ ...s, last: q }); }
        const r = { n: f.n, q, unit: f.unit, ...calc(f, q), ...(meal ? { meal } : {}) }; close(); cb?.(r); } });
  }
  return { pick, init, validCode, portion(r, per, meal, cb) { opts = { meal, ok: 'Eintragen' }; done = cb; if (!dlg().open) dlg().showModal(); showAmount({ n: r.n, unit: 'Portion', per: 1, ...per, fixed: 1 }); } };
})();
