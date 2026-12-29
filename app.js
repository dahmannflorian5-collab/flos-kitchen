'use strict';
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON = { r: ic('<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 21V5M9 8h7"/>'), f: ic('<path d="M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z"/>'), w: ic('<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>'), e: ic('<path d="M3 4h2l2.500 11h10L20 7H6M9 20h.01M17 20h.01"/>'), t: ic('<path d="M4 20V11M10 20V4M16 20v-7M2 20h20"/>'), n: ic('<path d="M12 5v14M5 12h14"/>'), scan: ic('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.500 9v6M16 9v6"/>') };
const MEALS = { m: 'Morgens', i: 'Mittags', a: 'Abends', s: 'Snack' };
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], SLOTS = ['m', 'i', 'a'];
const ymd = d => d.toLocaleDateString('sv-SE'), today = () => ymd(new Date()), addDay = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d); };
const nowMeal = () => { const h = new Date().getHours(); return h < 11 ? 'm' : h < 15 ? 'i' : h < 17 ? 's' : 'a'; };
const eur = v => v.toFixed(2).replace('.', ',') + ' €';
R.forEach(r => r.ing = r.z.split(' ').map(x => { const [k, q] = x.split(':'); return { k: k.replace('?', ''), o: k.endsWith('?'), q: +q }; }));

/* ---------- Daten ---------- */
const clone = o => JSON.parse(JSON.stringify(o));
const DEF = { fav: { ids: [] }, plan: { d: {} }, cart: { e: [], done: {}, need: {}, man: [] }, photos: { p: {} }, prefs: { persons: 2, theme: '' }, goals: {} };
const S = k => Store.get(k, DEF[k]);
const mut = (k, fn) => { const v = clone(Store.get(k, DEF[k] ?? [])); fn(v); Store.put(k, v); };
const persons = () => S('prefs').persons || 2;
const all = () => [...R, ...Store.keys('own:').map(k => ({ ...Store.get(k), id: k.slice(4), mine: 1, own: 1 }))];
const rec = id => all().find(r => r.id === id);
const sum = (l, k) => l.reduce((s, x) => s + (x[k] || 0), 0);
function per(r) { // Nährwerte je Portion
  if (r.mine) { if (r.foods?.length) return { k: Math.round(sum(r.foods, 'k') / r.base), p: Math.round(sum(r.foods, 'p') / r.base), c: Math.round(sum(r.foods, 'c') / r.base), f: Math.round(sum(r.foods, 'f') / r.base) }; return r.nut || null; }
  let e = 0, p = 0, k = 0, f = 0; for (const x of r.ing) if (!x.o) { e += x.q * I[x.k][3]; p += x.q * I[x.k][4]; k += x.q * KF[x.k][0]; f += x.q * KF[x.k][1]; }
  return { e, p: Math.round(p), k: Math.round(k), f: Math.round(f), c: Math.round(Math.max(0, k - 4 * p - 9 * f) / 4) };
}
function qty(q, u) { if (!q) return ''; if (u === 'g' || u === 'ml') return (q < 20 ? Math.round(q) : Math.round(q / 5) * 5) + ' ' + u;
  q = Math.max(.25, Math.round(q * 4) / 4); const w = Math.floor(q), f = { 0: '', .25: '¼', .5: '½', .75: '¾' }[q - w]; return ((w || '') + f + ' ' + (u === 'Stück' ? '' : u === 'Scheibe' && q > 1 ? 'Scheiben' : u === 'Prise' && q > 1 ? 'Prisen' : u)).trim(); }
const fmt = (q, u) => q ? de(Math.round(q * 100) / 100) + (u ? ' ' + u : '') : '';
const ownIng = r => [...(r.foods || []).map(x => ({ n: x.n, q: x.q, u: x.unit === 'Stück' ? '' : x.unit })), ...(r.lines || [])];
const ingList = (r, n) => r.mine ? ownIng(r).map(l => ({ name: l.n, q: fmt(l.q * n / r.base, l.u) })) : r.ing.map(x => ({ name: I[x.k][0] + (x.o ? ' (weglassbar)' : ''), q: qty(x.q * n, I[x.k][1]) }));

/* ---------- Bilder ---------- */
let sb = null, uid = null; const urls = {}, asked = new Set();
function pic(r, eager) {
  const path = S('photos').p[r.id];
  if (path) { if (urls[path]) return `<img class="pic" src="${esc(urls[path])}" alt="${esc(r.n)}">`; if (sb && !asked.has(path)) { asked.add(path); sb.storage.from('dateien').createSignedUrl(path, 86400).then(({ data }) => { if (data?.signedUrl) { urls[path] = data.signedUrl; refresh(); } else asked.delete(path); }).catch(() => asked.delete(path)); } }
  if (!r.mine) return `<img class="pic" src="img/${r.id}.jpg" alt="${esc(r.n)}" ${eager ? '' : 'loading="lazy"'} width="960" height="720">`;
  return `<div class="pic nopic" aria-hidden="true">${esc(r.n.slice(0, 1).toUpperCase())}</div>`;
}
async function photo(file, rid) {
  toast('Foto wird gespeichert …');
  try { const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), f = Math.min(1, 1200 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * f; c.height = im.height * f; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .84)), path = `${uid}/kitchen/${rid}-${Date.now()}.jpg`, old = S('photos').p[rid];
    const { error } = await sb.storage.from('dateien').upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw error;
    mut('photos', v => v.p[rid] = path); if (old) sb.storage.from('dateien').remove([old]).catch(() => {}); toast('Foto gespeichert'); draw();
  } catch (e) { toast(navigator.onLine ? 'Das Foto ließ sich nicht speichern' : 'Fotos gehen nur mit Internet'); }
}

/* ---------- Ansichten ---------- */
let view = 'rezepte', cur = null, filter = 'Alle', query = '', edit = null, foods = [], ask = '', day = today();
const F = { Alle: () => 1, Morgens: r => r.c.includes('morgens'), Mittags: r => r.c.includes('mittags'), Abends: r => r.c.includes('abends'), Proteinreich: r => (per(r)?.p || 0) >= 30, 'Bis 30 Min': r => r.min && r.min <= 30, 'Meal Prep': r => r.c.includes('mealprep'), 'Süß': r => r.c.includes('süß'), Herzhaft: r => r.c.includes('herzhaft'), Eigene: r => r.own };
const isFav = id => S('fav').ids.includes(id);
const meta = r => { const p = per(r); return `<div class="meta">${r.min ? `<span>${r.min} Min.</span>` : ''}${p ? `<b>${p.p} g Eiweiß</b>${p.e ? `<span>${eur(p.e)}</span>` : ''}` : ''}</div>`; };
const card = r => `<article class="card"><a href="#r-${r.id}">${pic(r)}<div class="t"><h3>${esc(r.n)}</h3>${meta(r)}</div></a><button class="fav" data-a="fav" data-id="${r.id}" aria-label="${esc(r.n)} als Favorit" aria-pressed="${isFav(r.id)}">${ICON.f}</button></article>`;
const grid = (l, leer) => l.length ? `<div class="grid">${l.map(card).join('')}</div>` : `<div class="box">${leer}</div>`;
const found = () => all().filter(F[filter]).filter(r => r.n.toLowerCase().includes(query.trim().toLowerCase()));
const stepper = () => `<div class="row pers" role="group" aria-label="Personen"><span>Personen</span><button data-a="pers" data-v="-1" aria-label="Eine Person weniger">−</button><b>${persons()}</b><button data-a="pers" data-v="1" aria-label="Eine Person mehr">+</button></div>`;
function hero() { const m = nowMeal() === 's' ? 'a' : nowMeal(), i = (new Date().getDay() + 6) % 7, pl = rec(S('plan').d[i + m] || ''), tag = { m: 'morgens', i: 'mittags', a: 'abends' }[m];
  const l = R.filter(r => r.c.includes(tag) && !r.own), r = pl || l[new Date().getDate() % l.length], p = per(r);
  return `<a class="hero" href="#r-${r.id}">${pic(r, 1)}<div><p>${pl ? 'Heute geplant' : 'Idee für heute ' + { m: 'Morgen', i: 'Mittag', a: 'Abend' }[m]}</p><h2>${esc(r.n)}</h2><p>${[r.min && r.min + ' Min.', p && p.p + ' g Eiweiß'].filter(Boolean).join(' · ')}</p></div></a>`; }
// Bekannte Zutat zu einem freien Namen, damit Mengen zusammengezählt werden
const KNOWN = {}; Object.keys(I).forEach(k => { KNOWN[I[k][0].replace(/ \(.*\)/, '').toLowerCase() + '|' + (I[k][1] === 'Stück' ? '' : I[k][1])] = k; });
function cartData() { const s = {}; const C = S('cart');
  for (const e of C.e) { const r = rec(e.r); if (!r) continue;
    if (r.mine) ownIng(r).forEach(l => { const q = (l.q || 0) * e.p / r.base, kn = KNOWN[l.n.toLowerCase() + '|' + (l.u || '')]; if (kn && q) { const i = I[kn]; (s[kn] ||= { n: i[0], u: i[1], q: 0, a: i[2], k: kn }).q += q; return; } const k = 'o|' + l.n.toLowerCase() + '|' + (l.u || ''); (s[k] ||= { n: l.n, u: l.u, q: 0, a: 4 }).q += q; });
    else r.ing.forEach(x => { const i = I[x.k]; (s[x.k] ||= { n: i[0], u: i[1], q: 0, a: i[2], k: x.k }).q += x.q * e.p; }); }
  return { free: C.man, rows: Object.entries(s).map(([key, v]) => { const pantry = v.a === 5 && !C.need[key], whole = ['Stück', 'Bund', 'Kopf', 'Scheibe', 'EL', 'TL', 'Prise'].includes(v.u), q = whole ? Math.ceil(v.q - .01) : v.q; return { key, ...v, pantry, a: v.a === 5 && !pantry ? 4 : v.a, txt: v.k ? qty(q, v.u) : fmt(q, v.u) }; }) }; }
function listText() { const { rows, free } = cartData(), dn = S('cart').done; const a = AB.slice(0, 5).map((t, i) => { const l = rows.filter(x => x.a === i && !x.pantry && !dn[x.key]); return l.length ? t + '\n' + l.map(x => '☐ ' + (x.txt + ' ' + x.n).trim()).join('\n') : ''; }).filter(Boolean); const m = free.filter(x => !dn[x.id]); if (m.length) a.push('Außerdem\n' + m.map(x => '☐ ' + x.t).join('\n')); return 'Einkaufsliste\n\n' + a.join('\n\n'); }
const logOf = d => Store.get('log:' + d, []);
const V = {
  rezepte: () => `<div class="row sp"><h1>Was gibt's heute?</h1><button data-a="theme" class="ic" aria-label="Hell oder dunkel">${ic('<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>')}</button></div>${hero()}<div class="row nw" style="margin-top:12px"><input id="q" type="search" placeholder="Rezept suchen" aria-label="Rezept suchen" value="${esc(query)}"><a class="btn pri" href="#neu" style="flex:none">${ICON.n}<span>Eigenes</span></a></div>
    <div class="chips">${Object.keys(F).map(f => `<button data-a="filter" data-v="${f}" class="${f === filter ? 'a' : ''}" aria-pressed="${f === filter}">${f}</button>`).join('')}</div><div id="res">${grid(found(), 'Dazu gibt es noch nichts. Nimm einen anderen Filter oder leg ein eigenes Rezept an.')}</div><p class="dim" style="margin-top:14px">Preise und Nährwerte sind Schätzungen je Portion ohne weglassbare Zutaten. Die Fotos der 14 Grundrezepte sind mit KI erstellt.</p><button data-a="logout" style="margin-top:12px">${ask === 'logout' ? 'Wirklich abmelden?' : 'Abmelden'}</button><p class="dim" id="sync"></p>`,
  favoriten: () => '<h1>Favoriten</h1>' + grid(all().filter(r => isFav(r.id)), 'Noch keine Favoriten. Tippe bei einem Rezept auf das Herz.'),
  rezept() { const r = rec(cur); if (!r) return '<div class="box">Dieses Rezept gibt es nicht mehr. <a href="#rezepte">Zu den Rezepten</a></div>'; const n = persons(), p = per(r);
    return `<div class="row sp" style="margin-bottom:12px"><button data-a="back">← Zurück</button><button data-a="fav" data-id="${r.id}" aria-pressed="${isFav(r.id)}">${isFav(r.id) ? '♥ Gemerkt' : '♡ Merken'}</button></div>
    <div class="det"><div><div class="top">${pic(r, 1)}</div><h1 style="margin-top:16px">${esc(r.n)}</h1><p class="dim">${[r.min && r.min + ' Minuten', p?.e && 'ca. ' + eur(p.e * n) + ' für ' + n].filter(Boolean).join(' · ')}</p>
    ${p ? `<div class="nut">${[['k', 'kcal'], ['p', 'g Eiweiß'], ['c', 'g Kohlen&shy;hydrate'], ['f', 'g Fett']].map(([k, l]) => `<div><b>${p[k] ?? 0}</b><span>${l}</span></div>`).join('')}</div><p class="dim">je Portion, geschätzt</p>` : ''}${r.note ? `<p style="margin-top:8px">${esc(r.note)}</p>` : ''}
    <button class="pri wide" data-a="cook" style="min-height:58px;font-size:19px">Kochmodus starten</button>${p ? '<button class="wide" data-a="eat">Gegessen, in den Tracker</button>' : ''}
    <div class="row" style="margin-top:10px"><label class="btn">Eigenes Foto<input type="file" accept="image/*" id="photo" hidden></label>${r.mine ? `<a class="btn" href="#neu-${r.id}">Bearbeiten</a><button data-a="del">${ask === 'del' ? 'Wirklich löschen?' : 'Löschen'}</button>` : ''}</div></div>
    <div><div class="box"><div class="row sp"><h3>Zutaten</h3>${stepper()}</div><ul class="l">${ingList(r, n).map(x => `<li><span>${esc(x.name)}</span><b>${esc(x.q)}</b></li>`).join('')}</ul><button class="pri wide" data-a="add">Auf die Einkaufsliste</button></div>
    <div class="box"><h3>Zubereitung</h3>${r.own && !r.mine ? '<p class="dim">Zahlen im Text gelten für 4 Personen.</p>' : ''}${r.s.map((s, i) => `<div class="step"><b>${i + 1}</b><div><strong>${esc(s[0])}</strong><p>${esc(s[1])}</p></div></div>`).join('')}</div></div></div>`; },
  woche() { const P = S('plan').d, opts = sel => '<option value="">Nichts geplant</option>' + all().map(r => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.n)}</option>`).join('');
    return `<div class="row sp"><h1>Wochenplan</h1>${stepper()}</div><div class="days">${DAYS.map((d, i) => { let pr = 0; const h = SLOTS.map(k => { const v = P[i + k] || '', r = v && rec(v); if (r) pr += per(r)?.p || 0; return `<label for="p${i}${k}">${MEALS[k]}</label><select id="p${i}${k}" data-slot="${i}${k}">${opts(v)}</select>`; }).join(''); return `<div class="box"><div class="row sp"><h3>${d}</h3>${pr ? `<span class="tag">${pr} g Eiweiß</span>` : ''}</div><div class="plan">${h}</div></div>`; }).join('')}</div><div class="row"><button class="pri" data-a="week">Woche auf die Einkaufsliste</button><button data-a="clearweek">${ask === 'week' ? 'Wirklich leeren?' : 'Plan leeren'}</button></div>`; },
  einkauf() { const C = S('cart'), { rows, free } = cartData(), li = (key, t, n, x = '') => `<li><label><input type="checkbox" data-done="${esc(key)}" ${C.done[key] ? 'checked' : ''}><span>${esc(n)}</span></label><b>${esc(t)}</b>${x}</li>`, pan = rows.filter(x => x.pantry), price = rows.filter(x => x.k && !x.pantry).reduce((s, x) => s + x.q * I[x.k][3], 0), any = rows.length || free.length;
    return `<div class="row sp"><h1>Einkaufsliste</h1>${any ? '<button class="pri" data-a="share">Teilen</button>' : ''}</div>
    <form id="manf" class="row nw" style="margin-top:12px"><input id="man" placeholder="Etwas ergänzen, z. B. Spülmittel" aria-label="Eigener Eintrag" autocomplete="off"><button>Hinzufügen</button></form>
    ${AB.slice(0, 5).map((a, i) => { const l = rows.filter(x => x.a === i && !x.pantry); return l.length ? `<div class="box"><h3>${a}</h3><ul class="l">${l.map(x => li(x.key, x.txt, x.n)).join('')}</ul></div>` : ''; }).join('')}
    ${free.length ? `<div class="box"><h3>Außerdem</h3><ul class="l">${free.map(m => li(m.id, '', m.t, `<button class="ic" data-a="rmman" data-v="${m.id}" aria-label="${esc(m.t)} entfernen">✕</button>`)).join('')}</ul></div>` : ''}
    ${pan.length ? `<div class="box"><h3>Schon da?</h3><p class="dim">Tippe an, was fehlt.</p><div class="row" style="margin-top:8px">${pan.map(x => `<button data-a="need" data-v="${x.key}">+ ${esc(x.n)}</button>`).join('')}</div></div>` : ''}
    ${C.e.length ? `<div class="box"><h3>Für diese Gerichte</h3><ul class="l">${C.e.map((e, i) => `<li><span>${esc(rec(e.r)?.n || 'Gelöschtes Rezept')}, ${e.p} ${e.p === 1 ? 'Portion' : 'Portionen'}</span><button class="ic" data-a="rm" data-v="${i}" aria-label="Entfernen">✕</button></li>`).join('')}</ul></div>` : ''}
    ${any ? `<p class="dim">Anteiliger Warenwert ca. ${eur(price)}, geschätzt. An der Kasse wird es mehr, weil du ganze Packungen kaufst.</p><button data-a="clear" style="margin-top:10px">${ask === 'clear' ? 'Wirklich alles löschen?' : 'Liste leeren'}</button><textarea id="copyt" rows="8" hidden aria-label="Liste als Text"></textarea>` : '<div class="box">Noch leer. Öffne ein Rezept und tippe auf „Auf die Einkaufsliste“.</div>'}`; },
  tracker() { const l = logOf(day), G = S('goals'), t = k => Math.round(sum(l, k)), mon = [...Array(7)].map((_, i) => addDay(day > addDay(today(), -7) ? today() : day, i - 6)), pr = mon.map(d => sum(logOf(d), 'p')), mx = Math.max(G.p || 0, ...pr, 1);
    const name = day === today() ? 'Heute' : day === addDay(today(), -1) ? 'Gestern' : new Date(day + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<div class="row sp nw"><button class="ic" data-a="day" data-v="-1" aria-label="Tag zurück">←</button><h1 style="text-align:center">${name}</h1><button class="ic" data-a="day" data-v="1" aria-label="Tag vor" ${day >= today() ? 'disabled' : ''}>→</button></div>
    <div class="box">${[['k', 'Kalorien', 'kcal'], ['p', 'Eiweiß', 'g'], ['c', 'Kohlenhydrate', 'g'], ['f', 'Fett', 'g']].map(([k, n, u]) => `<div class="goal"><div class="row sp"><b>${n}</b><span><b>${t(k)}</b>${G[k] ? ' von ' + G[k] : ''} ${u}</span></div>${G[k] ? `<i style="--w:${Math.min(100, t(k) / G[k] * 100)}%;--col:var(--${k === 'f' ? 'fa' : k})"></i>` : ''}</div>`).join('')}</div>
    <div class="row nw"><button class="pri" data-a="scan" style="flex:1;min-height:58px">${ICON.scan}Scannen</button><button data-a="eatfood" style="flex:1;min-height:58px">${ICON.n}Eintragen</button></div>
    ${Object.entries(MEALS).map(([m, n]) => { const x = l.map((e, i) => ({ ...e, i })).filter(e => e.meal === m); return x.length ? `<div class="box"><div class="row sp"><h3>${n}</h3><span class="dim">${Math.round(sum(x, 'k'))} kcal · ${Math.round(sum(x, 'p'))} g Eiweiß</span></div><ul class="l">${x.map(e => `<li><span>${esc(e.n)}<span class="sub">${de(e.q)} ${e.unit === 'Portion' && e.q !== 1 ? 'Portionen' : esc(e.unit)} · ${e.k} kcal · ${de(Math.round(e.p))} g Eiweiß</span></span><button class="ic" data-a="rmlog" data-v="${e.i}" aria-label="${esc(e.n)} entfernen">✕</button></li>`).join('')}</ul></div>` : ''; }).join('') || '<div class="box">Noch nichts eingetragen. Scanne ein Produkt oder tippe bei einem Rezept auf „Gegessen“.</div>'}
    <div class="box"><h3>Eiweiß, 7 Tage</h3><div class="week">${mon.map((d, i) => `<button data-a="goto" data-v="${d}" class="${d === day ? 'a' : ''}" aria-label="${d.slice(8)}.${d.slice(5, 7)}.: ${Math.round(pr[i])} Gramm"><span>${pr[i] ? Math.round(pr[i]) : ''}</span><i style="--h:${pr[i] / mx * 95}"></i>${new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2)}</button>`).join('')}</div></div>
    <details class="box"><summary><b>Tagesziele</b></summary><p class="dim" style="margin-top:8px">Trag deine eigenen Ziele ein. Leere Felder zeigen nur die Summe.</p><form id="goalf"><div class="g2">${[['k', 'kcal'], ['p', 'Eiweiß g'], ['c', 'Kohlenhydrate g'], ['f', 'Fett g']].map(([k, n]) => `<div><label class="f" for="z${k}">${n}</label><input id="z${k}" inputmode="numeric" value="${G[k] || ''}"></div>`).join('')}</div><button class="wide pri">Ziele speichern</button></form></details><p class="dim">Produktdaten: <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, offene Datenbank.</p>`; },
  neu() { const o = edit ? rec(edit) : null, n = o?.nut || {}, txt = (o?.lines || []).map(l => [l.q ? de(l.q) : '', l.u, l.n].filter(Boolean).join(' ')).join('\n');
    return `<h1>${o ? 'Rezept bearbeiten' : 'Eigenes Rezept'}</h1><form id="ownf"><div class="box"><label class="f" for="on" style="margin-top:0">Name</label><input id="on" required maxlength="80" value="${esc(o?.n)}">
    <div class="g2"><div><label class="f" for="om">Mahlzeit</label><select id="om">${['morgens', 'mittags', 'abends'].map(v => `<option ${o?.c.includes(v) ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label class="f" for="og">Richtung</label><select id="og">${['herzhaft', 'süß'].map(v => `<option ${o?.c.includes(v) ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label class="f" for="ot">Minuten</label><input id="ot" inputmode="numeric" value="${o?.min || 30}"></div><div><label class="f" for="op">Portionen</label><input id="op" inputmode="numeric" value="${o?.base || 2}"></div></div><label class="row" style="margin-top:12px"><input type="checkbox" id="oq" ${o?.c.includes('mealprep') ? 'checked' : ''}>Gut für Meal Prep</label></div>
    <div class="box"><h3>Zutaten mit Nährwerten</h3><p class="dim">Mengen für das ganze Rezept. Die Nährwerte je Portion rechnet die App aus.</p><div id="flist"></div><div class="row nw" style="margin-top:10px"><button type="button" class="pri" data-a="fscan" style="flex:1">${ICON.scan}Scannen</button><button type="button" data-a="fadd" style="flex:1">${ICON.n}Suchen</button></div></div>
    <div class="box"><h3>Weitere Zutaten</h3><p class="dim">Ohne Nährwerte, eine pro Zeile, zum Beispiel „1 TL Salz“.</p><textarea id="oz" rows="4" aria-label="Weitere Zutaten" style="margin-top:8px">${esc(txt)}</textarea></div>
    <div class="box" id="manual"><h3>Nährwerte je Portion</h3><p class="dim">Nur nötig, wenn du oben keine Zutaten mit Nährwerten hast.</p><div class="g2">${[['k', 'kcal'], ['p', 'Eiweiß g'], ['c', 'Kohlenhydrate g'], ['f', 'Fett g']].map(([k, l]) => `<div><label class="f" for="m${k}">${l}</label><input id="m${k}" inputmode="decimal" value="${n[k] ?? ''}"></div>`).join('')}</div></div>
    <div class="box"><h3>Schritte</h3><p class="dim">Einer pro Zeile. Steht „(15 Min)“ dabei, bekommt der Schritt einen Timer.</p><textarea id="os" rows="6" required aria-label="Schritte" style="margin-top:8px">${esc((o?.s || []).map(s => s[1]).join('\n'))}</textarea></div>
    <p id="oerr" class="err" role="alert"></p><div class="row"><button class="pri">Speichern</button><button type="button" data-a="back">Abbrechen</button></div><p class="dim" style="margin-top:8px">Ein Foto fügst du nach dem Speichern auf der Rezeptseite hinzu.</p></form>`; }
};
function drawFoods() { const b = Math.max(1, num($('op').value) || 1); $('flist').innerHTML = foods.length ? `<ul class="l">${foods.map((x, i) => `<li><span>${esc(x.n)}<span class="sub">${de(x.q)} ${esc(x.unit)} · ${x.k} kcal · ${de(x.p)} g Eiweiß</span></span><button type="button" class="ic" data-a="frm" data-v="${i}" aria-label="${esc(x.n)} entfernen">✕</button></li>`).join('')}</ul><p style="margin-top:8px"><b>Je Portion:</b> ${Math.round(sum(foods, 'k') / b)} kcal, ${Math.round(sum(foods, 'p') / b)} g Eiweiß, ${Math.round(sum(foods, 'c') / b)} g Kohlenhydrate, ${Math.round(sum(foods, 'f') / b)} g Fett</p>` : ''; $('manual').hidden = foods.length > 0; }
const NAV = [['rezepte', 'Rezepte', 'r'], ['favoriten', 'Favoriten', 'f'], ['woche', 'Woche', 'w'], ['einkauf', 'Einkauf', 'e'], ['tracker', 'Tracker', 't']];
let state = '';
function draw() {
  $('main').innerHTML = V[view](); if (view === 'neu') drawFoods();
  const C = S('cart'), open = cartData().rows.filter(x => !x.pantry && !C.done[x.key]).length + C.man.filter(m => !C.done[m.id]).length, on = { rezept: 'rezepte', neu: 'rezepte' }[view] || view;
  $('nav').innerHTML = NAV.map(([k, l, i]) => `<a href="#${k}" class="${k === on ? 'a' : ''}" ${k === on ? 'aria-current="page"' : ''}>${ICON[i]}${l}${k === 'einkauf' && open ? `<i>${open}</i>` : ''}</a>`).join('');
  document.documentElement.dataset.theme = S('prefs').theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); if ($('sync')) $('sync').textContent = state;
}
// Beim Abgleich nichts neu zeichnen, während jemand tippt
function refresh() { if ($('app').hidden) return; const a = document.activeElement; if (view === 'neu' || document.querySelector('#main details[open]') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && $('main').contains(a))) return; const y = scrollY; draw(); scrollTo(0, y); }
let tt; function toast(m) { $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('toast').textContent = '', 3000); }
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
function route() {
  if ($('app').hidden) return; const h = decodeURIComponent(location.hash.slice(1)) || 'rezepte'; ask = ''; const was = view + cur;
  if (h.startsWith('kochen-') && rec(h.slice(7))) { if (ck?.id !== h.slice(7)) ck = { id: h.slice(7), i: 0, p: persons() }; view = 'rezept'; cur = ck.id; draw(); drawCook(); return; }
  if (ck) { ck = null; lock?.release().catch(() => {}); drawCook(); }
  if (h === 'scan') { history.replaceState(null, '', '#tracker'); view = 'tracker'; day = today(); draw(); addFood('scan'); return; }
  if (h.startsWith('r-')) { view = 'rezept'; cur = h.slice(2); } else if (h === 'neu' || h.startsWith('neu-')) { view = 'neu'; edit = h.slice(4) || null; if (edit && !rec(edit)?.mine) edit = null; foods = clone((edit && rec(edit).foods) || []); } else view = V[h] && h !== 'rezept' ? h : 'rezepte';
  draw(); if (was !== view + cur) scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- Kochmodus und Timer ---------- */
let ck = null, tms = [], ac, lock; const TK = 'floskitchen-timer';
try { tms = JSON.parse(localStorage.getItem(TK) || '[]').filter(t => t.e > Date.now() - 36e5); } catch (e) {}
const saveT = () => { try { localStorage.setItem(TK, JSON.stringify(tms)); } catch (e) {} };
async function awake() { try { ac = ac || new AudioContext(); ac.resume(); } catch (e) {} try { if (!lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ck) awake(); refresh(); } });
function drawCook() {
  const r = ck && rec(ck.id); document.body.classList.toggle('cooking', !!r); $('cook').hidden = !r; if (!r) return;
  const s = r.s[ck.i], n = ck.p, z = r.mine ? (ck.i ? [] : ingList(r, n)) : (s[2] || '').split(' ').filter(Boolean).map(k => { const x = r.ing.find(y => y.k === k); return { name: I[k][0] + (x?.o ? ' (weglassbar)' : ''), q: x ? qty(x.q * n, I[k][1]) : '' }; });
  $('cook').innerHTML = `<div><div class="row sp nw"><button data-a="exit">✕ Beenden</button><span class="dim">Schritt ${ck.i + 1} von ${r.s.length}, ${n} ${n === 1 ? 'Person' : 'Personen'}</span></div><div class="bar">${r.s.map((_, i) => `<i class="${i <= ck.i ? 'd' : ''}"></i>`).join('')}</div>
  <h2>${esc(s[0])}</h2>${s[4] ? `<span class="tag">${esc(s[4])}</span>` : ''}<p class="tx">${esc(s[1])}</p>
  ${s[3] ? `<button data-a="timer" class="wide big2">Timer starten: ${s[3]} Min.</button>` : ''}<div class="row nw" style="margin-top:12px"><button data-a="prev" class="big2" style="flex:1" ${ck.i ? '' : 'disabled'}>Zurück</button><button class="pri big2" data-a="next" style="flex:2">${ck.i === r.s.length - 1 ? 'Guten Appetit!' : 'Weiter'}</button></div>
  ${z.length ? `<div class="box"><ul class="l">${z.map(x => `<li><span>${esc(x.name)}</span><b>${esc(x.q)}</b></li>`).join('')}</ul><p class="dim">Gesamtmengen im Rezept.${r.own && !r.mine ? ' Zahlen im Text gelten für 4 Personen.' : ''}</p></div>` : ''}</div>`; $('cook').scrollTop = 0;
}
function dock() { $('dock').innerHTML = tms.map((t, i) => `<div class="tm"><span>${esc(t.n)}</span><b></b><button data-a="plus" data-v="${i}" aria-label="Eine Minute mehr">+1</button><button data-a="stop" data-v="${i}">Stopp</button></div>`).join(''); tick(); }
let beep = 0;
function tick() { let ring = false; tms.forEach((t, i) => { const el = $('dock').children[i]; if (!el) return; const s = Math.ceil((t.e - Date.now()) / 1000), h = Math.floor(s / 3600); el.querySelector('b').textContent = s > 0 ? (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0') : 'Fertig!'; el.classList.toggle('x', s <= 0); if (s <= 0) ring = true; });
  if (ring && Date.now() - beep > 2000) { beep = Date.now(); try { navigator.vibrate?.(300); if (ac) for (const o of [0, .25, .5]) { const n = ac.createOscillator(), g = ac.createGain(); n.frequency.value = 880; g.gain.value = .3; n.connect(g).connect(ac.destination); n.start(ac.currentTime + o); n.stop(ac.currentTime + o + .15); } } catch (e) {} } }
setInterval(tick, 500);

/* ---------- Bedienung ---------- */
const logIt = e => { mut('log:' + day, l => l.push(e)); toast('Eingetragen'); if (view === 'tracker') draw(); };
const addFood = start => Food.pick({ title: 'Was hast du gegessen?', meal: nowMeal() }, logIt, start);
const recFood = start => Food.pick({ title: 'Zutat hinzufügen', ok: 'Zum Rezept' }, x => { foods.push(x); drawFoods(); }, start);
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return; const { a, v, id } = b.dataset, was = ask; ask = '';
  if (a === 'back') { history.length > 1 ? history.back() : go('rezepte'); return; }
  if (a === 'fav') mut('fav', x => { const i = x.ids.indexOf(id); i < 0 ? x.ids.push(id) : x.ids.splice(i, 1); });
  else if (a === 'filter') { filter = v; const x = document.querySelector('.chips').scrollLeft; draw(); document.querySelector('.chips').scrollLeft = x; return; }
  else if (a === 'theme') { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; mut('prefs', x => x.theme = t); }
  else if (a === 'pers') mut('prefs', x => x.persons = Math.min(4, Math.max(1, (x.persons || 2) + +v)));
  else if (a === 'add') { const r = rec(cur); mut('cart', c => { const e = c.e.find(x => x.r === cur && !x.w); e ? e.p = persons() : c.e.push({ r: cur, p: persons() }); (r.ing || []).forEach(x => delete c.done[x.k]); }); toast('Steht auf der Einkaufsliste'); }
  else if (a === 'week') { const n = {}; Object.values(S('plan').d).forEach(r => { if (rec(r)) n[r] = (n[r] || 0) + 1; }); if (!Object.keys(n).length) { toast('Der Plan ist noch leer'); return; } mut('cart', c => { c.e = c.e.filter(x => !x.w); for (const r in n) c.e.push({ r, p: n[r] * persons(), w: 1 }); c.done = {}; }); go('einkauf'); toast('Woche übernommen'); return; }
  else if (a === 'clearweek') was === 'week' ? Store.put('plan', { d: {} }) : ask = 'week';
  else if (a === 'rm') mut('cart', c => c.e.splice(+v, 1)); else if (a === 'rmman') mut('cart', c => c.man = c.man.filter(m => m.id !== v)); else if (a === 'need') mut('cart', c => c.need[v] = 1);
  else if (a === 'clear') was === 'clear' ? Store.put('cart', clone(DEF.cart)) : ask = 'clear';
  else if (a === 'share') { const t = listText(); if (navigator.share) { try { await navigator.share({ title: 'Einkaufsliste', text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(t); toast('Liste kopiert, du kannst sie jetzt einfügen'); } catch (e) { const x = $('copyt'); x.hidden = false; x.value = t; x.select(); } return; }
  else if (a === 'del') { if (was === 'del') { Store.put('own:' + cur, null); const ph = S('photos').p[cur]; if (ph) { mut('photos', x => delete x.p[cur]); sb?.storage.from('dateien').remove([ph]).catch(() => {}); } mut('cart', c => c.e = c.e.filter(e => e.r !== cur)); go('rezepte'); toast('Rezept gelöscht'); return; } ask = 'del'; }
  else if (a === 'cook') { awake(); go('kochen-' + cur); return; } else if (a === 'exit') { go('r-' + ck.id); return; }
  else if (a === 'prev') { ck.i--; drawCook(); return; } else if (a === 'next') { if (ck.i < rec(ck.id).s.length - 1) { ck.i++; drawCook(); } else go('r-' + ck.id); return; }
  else if (a === 'timer') { awake(); const s = rec(ck.id).s[ck.i]; tms = tms.filter(t => t.n !== s[0]); tms.push({ n: s[0], e: Date.now() + s[3] * 6e4 }); saveT(); dock(); return; }
  else if (a === 'plus') { tms[+v].e = Math.max(tms[+v].e, Date.now()) + 6e4; saveT(); tick(); return; } else if (a === 'stop') { tms.splice(+v, 1); saveT(); dock(); return; }
  else if (a === 'eat') { const r = rec(cur); day = today(); Food.portion(r, per(r), nowMeal(), logIt); return; }
  else if (a === 'scan') { addFood('scan'); return; } else if (a === 'eatfood') { addFood(); return; } else if (a === 'rmlog') mut('log:' + day, l => l.splice(+v, 1));
  else if (a === 'day') { day = addDay(day, +v); if (day > today()) day = today(); } else if (a === 'goto') day = v;
  else if (a === 'fscan') { recFood('scan'); return; } else if (a === 'fadd') { recFood(); return; } else if (a === 'frm') { foods.splice(+v, 1); drawFoods(); return; }
  else if (a === 'logout') { if (was !== 'logout') ask = 'logout'; else { await Store.sync(); if (Store.pending() && !confirm('Einige Einträge sind noch nicht online gespeichert und gehen verloren. Trotzdem abmelden?')) return; Store.stop(); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); Store.wipe(); showLogin(); return; } }
  const y = scrollY; draw(); scrollTo(0, y);
});
document.addEventListener('change', ev => { const t = ev.target;
  if (t.dataset.done !== undefined) { mut('cart', c => t.checked ? c.done[t.dataset.done] = 1 : delete c.done[t.dataset.done]); const y = scrollY; draw(); scrollTo(0, y); }
  else if (t.dataset.slot) { mut('plan', p => t.value ? p.d[t.dataset.slot] = t.value : delete p.d[t.dataset.slot]); const y = scrollY; draw(); scrollTo(0, y); $(t.id)?.focus(); }
  else if (t.id === 'photo' && t.files[0]) photo(t.files[0], cur); });
document.addEventListener('input', ev => { if (ev.target.id === 'q') { query = ev.target.value; $('res').innerHTML = grid(found(), 'Nichts gefunden.'); } if (ev.target.id === 'op') drawFoods(); });
document.addEventListener('submit', async ev => { const id = ev.target.id; if (!['lf', 'manf', 'goalf', 'ownf'].includes(id)) return; ev.preventDefault();
  if (id === 'manf') { const t = $('man').value.trim(); if (!t) return; mut('cart', c => c.man.push({ id: 'x' + Date.now(), t })); draw(); $('man').focus(); }
  if (id === 'goalf') { const g = {}; for (const k of 'kpcf') { const v = Math.round(num($('z' + k).value)); if (v > 0 && v < 10000) g[k] = v; } Store.put('goals', g); draw(); toast('Ziele gespeichert'); }
  if (id === 'ownf') {
    const lines = $('oz').value.split('\n').map(x => x.trim()).filter(Boolean).map(l => { const m = l.match(/^(\d+(?:[.,]\d+)?)\s*(?:(kg|g|ml|l|EL|TL|Stück|Dose|Dosen|Bund|Prisen?|Packung)(?=\s))?\s*(.+)$/); return m ? { q: num(m[1]), u: m[2] || '', n: m[3] } : { q: 0, u: '', n: l }; });
    const s = $('os').value.split('\n').map(x => x.trim()).filter(Boolean).map((x, i) => ['Schritt ' + (i + 1), x, '', +(x.match(/\((\d+)\s*Min/i)?.[1] || 0)]), n = $('on').value.trim();
    if (!n || !s.length || !(foods.length + lines.length)) { $('oerr').textContent = 'Es fehlt noch der Name, eine Zutat oder ein Schritt.'; return; }
    const o = { n, c: $('om').value + ' ' + $('og').value + ($('oq').checked ? ' mealprep' : ''), min: Math.max(0, Math.round(num($('ot').value) || 0)), base: Math.min(20, Math.max(1, Math.round(num($('op').value) || 2))), lines, foods, s };
    if (!foods.length && ['k', 'p', 'c', 'f'].some(k => $('m' + k).value.trim())) o.nut = Object.fromEntries(['k', 'p', 'c', 'f'].map(k => [k, Math.max(0, Math.round(num($('m' + k).value) || 0))]));
    const key = edit || 'e' + Date.now(); Store.put('own:' + key, o); location.replace('#r-' + key); toast('Rezept gespeichert'); }
  if (id === 'lf') { const b = $('lgo'); b.disabled = true; $('lerr').textContent = '';
    try { const { data, error } = await sb.auth.signInWithPassword({ email: $('lmail').value.trim(), password: $('lpw').value }); if (error) throw error; $('lpw').value = ''; start(data.user.id); }
    catch (e) { $('lerr').textContent = /invalid login/i.test(e.message) ? 'E-Mail oder Passwort stimmt nicht.' : /fetch|network/i.test(e.message) ? 'Keine Internetverbindung.' : 'Anmelden klappt gerade nicht: ' + e.message; } b.disabled = false; } });

/* ---------- Start ---------- */
function showLogin() { $('app').hidden = true; $('login').hidden = false; }
function start(id) { uid = id; $('login').hidden = true; $('app').hidden = false; Store.start(sb, id); route(); dock(); }
Store.onChange = refresh; Store.onState = m => { state = m; if ($('sync')) $('sync').textContent = m; };
Food.init();
(async () => {
  const c = window.FK_CONFIG; sb = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  let s = null; try { s = (await sb.auth.getSession()).data.session; } catch (e) {}
  if (s) start(s.user.id); else if (!navigator.onLine && Store.owner()) start(Store.owner()); else showLogin();
  sb.auth.onAuthStateChange((e, x) => { if (e === 'SIGNED_OUT' && navigator.onLine && !$('app').hidden) showLogin(); if (e === 'SIGNED_IN' && x && $('app').hidden) start(x.user.id); });
})();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
