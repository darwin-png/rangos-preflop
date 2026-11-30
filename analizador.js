// analizador.js: pestañas Analizar, Practicar (ejercicios) y Aprender.
// Usa Motor (motor.js) para las cuentas y RP (index.html) para los rangos de la app.
(function () {
'use strict';
const M = window.Motor, RP = window.RP, $ = id => document.getElementById(id);
const pct = (x, d = 1) => (x * 100).toFixed(d).replace('.', ',') + ' %';
const nf = (x, d = 1) => Number(x).toFixed(d).replace('.', ',').replace(/,0+$/, '');
const num = x => Math.round(x).toLocaleString('es-CL');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RK = r => r === 'T' ? '10' : r;
const cname = c => RK(M.RANKS[c >> 2]) + M.SYM[c & 3];
const pcH = (c, cls = '') => (c == null || c < 0) ? `<span class="pc empty ${cls}">+</span>` : `<span class="pc s${c & 3} ${cls}"><b>${RK(M.RANKS[c >> 2])}</b><i>${M.SYM[c & 3]}</i></span>`;
const rint = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const PLURAL = { A: 'ases', K: 'reyes', Q: 'damas', J: 'jotas', T: 'dieces', 9: 'nueves', 8: 'ochos', 7: 'sietes', 6: 'seises', 5: 'cincos', 4: 'cuatros', 3: 'treses', 2: 'doses' };
const BUCK = [['Fuerte', 'doble pareja o mejor', 'var(--b0)'], ['Pareja', 'cualquier pareja que use tus cartas', 'var(--b1)'], ['Solo proyecto', 'sin pareja, pero con proyecto de color o escalera', 'var(--b2)'], ['Aire', 'nada de lo anterior', 'var(--b3)']];
const MADEL = Object.fromEntries(M.MADE), DRAWL = Object.fromEntries(M.DRAWS);

// ---------- estado ----------
const KEY = 'rangosAn';
function openOf(pos) { const T = RP.TYPES[RP.ty()]; const p = T.open[pos] ? pos : 'BTN'; return { mode: 'range', cards: [-1, -1], range: T.open[p], label: p + ' · abrir' }; }
function sitRange(pos, sitName, varHas, layer, label) {
  const T = RP.TYPES[RP.ty()], s = T.sits(pos).find(x => x[0] === sitName);
  if (!s) return openOf(pos);
  const v = s[1].find(x => varHas && (x.v || '').includes(varHas)) || s[1][0];
  return { mode: 'range', cards: [-1, -1], range: v.layers[layer] || Object.values(v.layers).join(','), label };
}
const DEF = () => ({ tool: 'mesa', mvk: 'all', hero: { mode: 'hand', cards: [M.card('As'), M.card('Ks')], range: '', label: '' }, vill: openOf('BTN'), board: [], cell: M.cellOfName('AKo'),
  pot: 100, bet: 50, eqPick: 'man', man: 30, outsN: 9, outsTwo: false, outsU: 47, bpot: 100, bbet: 75, fold: 40, sdeq: 35, stack: 300, spot: 60 });
let S = DEF();
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.hero && s.vill && Array.isArray(s.board)) { S = Object.assign(DEF(), s); if (!s.v2) { S.tool = 'mesa'; S.v2 = 1; } } } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
let LAST = null; // última equidad calculada (para Bote y EV)

const WC = new Map();
function W(str) {
  if (WC.has(str)) return WC.get(str);
  const w = str === 'all' ? new Uint8Array(1326).fill(1) : M.parseRange(str, RP.expand);
  WC.set(str, w); return w;
}
const hasHand = p => p.mode === 'hand' && p.cards[0] >= 0 && p.cards[1] >= 0;
const boardC = () => S.board.length >= 3 ? S.board.slice() : [];
function listOf(p, dead) {
  if (p.mode === 'hand') { if (!hasHand(p)) return []; const [a, b] = p.cards; return dead[a] || dead[b] ? [] : [M.CIDX[a * 52 + b]]; }
  return M.liveCombos(W(p.range), dead);
}
function used(except) {
  const u = new Uint8Array(52);
  if (except !== 'board') for (const c of S.board) u[c] = 1;
  for (const k of ['hero', 'vill']) if (k !== except && S[k].mode === 'hand') for (const c of S[k].cards) if (c >= 0) u[c] = 1;
  return u;
}
function randCards(n, u) { const free = []; for (let c = 0; c < 52; c++) if (!u[c]) free.push(c); return shuffle(free).slice(0, n); }

// ---------- hoja inferior (selector de cartas / editor de rangos) ----------
const sh = document.createElement('div');
sh.className = 'sheet'; sh.id = 'sheet'; sh.hidden = true;
sh.innerHTML = '<div class="sh-in" role="dialog" aria-modal="true"><div class="sh-h"><b id="shT"></b><button class="btn pri" id="shX">Listo</button></div><div id="shB" style="display:grid;gap:12px"></div></div>';
document.body.appendChild(sh);
let onClose = null;
function openSheet(title, html, close) { $('shT').textContent = title; $('shB').innerHTML = html; sh.hidden = false; onClose = close; }
function closeSheet() { sh.hidden = true; const f = onClose; onClose = null; if (f) f(); }
$('shX').onclick = closeSheet;
sh.addEventListener('click', e => { if (e.target === sh) closeSheet(); });

function openPicker(target) {
  const max = target === 'board' ? 5 : 2;
  let sel = target === 'board' ? S.board.slice() : S[target].cards.filter(c => c >= 0);
  const title = target === 'board' ? 'Cartas del board' : target === 'hero' ? 'Tus cartas' : 'Cartas del rival';
  function apply() { if (target === 'board') S.board = sel.slice(); else S[target].cards = [sel[0] ?? -1, sel[1] ?? -1]; save(); }
  function draw() {
    const u = used(target);
    let deck = '';
    for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = r * 4 + s; deck += `<button class="dk s${s}${sel.includes(c) ? ' on' : ''}" data-c="${c}" ${u[c] ? 'disabled' : ''} aria-label="${cname(c)}">${RK(M.RANKS[r])}<i>${M.SYM[s]}</i></button>`; }
    let slots = ''; for (let i = 0; i < max; i++) slots += (target === 'board' && (i === 3 || i === 4) ? '<span class="gap"></span>' : '') + pcH(sel[i]);
    $('shB').innerHTML = `<div class="slots">${slots}</div><p class="mute">${target === 'board' ? 'Toca en orden: 3 cartas del flop, después el turn y el river.' : 'Toca 2 cartas.'} Toca una elegida para quitarla.</p>
      <div class="deck">${deck}</div><div class="sh-act"><button class="btn" data-a="rnd">${target === 'board' ? (sel.length < 3 ? 'Flop al azar' : sel.length < 5 ? 'Siguiente carta al azar' : 'Otro flop') : 'Al azar'}</button><button class="btn" data-a="clr">Borrar</button></div>`;
  }
  openSheet(title, '', () => renderView());
  draw();
  $('shB').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c != null) {
      const c = +b.dataset.c, i = sel.indexOf(c);
      let added = false;
      if (i >= 0) sel.splice(i, 1);
      else if (sel.length < max) { sel.push(c); added = true; }
      else if (target !== 'board') { sel = [c]; } // mano completa: empezar de nuevo con esta carta
      apply(); draw();
      if (target !== 'board' && added && sel.length === 2) closeSheet();
    } else if (b.dataset.a === 'clr') { sel = []; apply(); draw(); }
    else if (b.dataset.a === 'rnd') {
      const u = used(target); for (const c of sel) u[c] = 1;
      if (target === 'board') { if (sel.length >= 5 || sel.length < 3) { const u2 = used('board'); sel = randCards(3, u2); } else sel.push(randCards(1, u)[0]); }
      else sel = randCards(2, used(target));
      apply(); draw();
    }
  };
}

function presetGroups() {
  const T = RP.TYPES[RP.ty()], groups = [{ g: 'Rápidos', o: [['Todas las manos', 'all'], ['Cualquier par', '22+'], ['Ases suited', 'A2s+'], ['Cartas altas (T o más)', 'TT+,ATs+,KTs+,QTs+,JTs,ATo+,KTo+,QTo+,JTo'], ['Conectores suited', '32s,43s,54s,65s,76s,87s,98s,T9s,JTs,QJs,KQs,AKs']] }];
  for (const p of T.POS) {
    const o = [];
    for (const [, vs] of T.sits(p)) for (const t of vs) {
      const ks = Object.keys(t.layers);
      if (ks.length > 1) o.push([t.t + ' · todo lo que juega', ks.map(k => t.layers[k]).join(',')]);
      for (const k of ks) o.push([t.t + (ks.length > 1 ? ' · solo ' + RP.A[k].l.toLowerCase() : ''), t.layers[k]]);
    }
    groups.push({ g: T.label + ' · ' + p, o });
  }
  return groups;
}
function fillCell(el, frac, color) {
  if (frac <= 0) { el.style.background = ''; el.classList.remove('on'); return; }
  el.classList.add('on');
  el.style.background = frac >= 1 ? color : `linear-gradient(to top,${color} ${frac * 100}%,var(--cell) ${frac * 100}%)`;
}
const gridHTML = (id, cls) => { let s = `<div class="grid ${cls}" id="${id}">`; for (let k = 0; k < 169; k++) { const i = Math.floor(k / 13), j = k % 13; s += `<button class="c${i === j ? ' pair' : ''}" data-k="${k}">${M.cellName(k)}</button>`; } return s + '</div>'; };

function openRange(key) {
  const p = S[key]; let w = W(p.range).slice(), label = p.label || 'Rango propio';
  const groups = presetGroups(), flat = [];
  const opts = groups.map(g => `<optgroup label="${esc(g.g)}">${g.o.map(([l, r]) => { flat.push([l, r]); return `<option value="${flat.length - 1}">${esc(l)}</option>`; }).join('')}</optgroup>`).join('');
  openSheet(key === 'hero' ? 'Tu rango' : 'Rango del rival', `<select id="reSel"><option value="">Cargar un rango de la app…</option>${opts}</select>
    <div class="fld" style="flex-wrap:nowrap"><label style="white-space:nowrap">Top <b id="reP"></b></label><input type="range" id="reSl" min="0" max="100" step="0.5" aria-label="Porcentaje de manos más fuertes"></div>
    ${gridHTML('reG', 're-grid')}<div class="say" id="reI"></div>
    <div class="fld" style="flex-wrap:nowrap"><input class="inp" id="reT" placeholder="Ej: 22+,A2s+,KTo+" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Rango en texto"><button class="btn" id="reA">Aplicar</button></div>
    <p class="mute">Toca o arrastra sobre la tabla para marcar o quitar manos. "Top" marca las manos más fuertes según su equidad contra una mano al azar.</p>
    <div class="sh-act"><button class="btn" data-a="none">Vaciar</button><button class="btn" data-a="all">Todas</button></div>`,
  () => { const n = M.countRange(w); p.range = n === 1326 ? 'all' : M.rangeText(w); p.label = label; WC.delete(p.range); save(); renderView(); });
  const cells = [...$('reG').children];
  function paint(fromText) {
    for (const el of cells) { const ks = M.CELLS[+el.dataset.k]; let n = 0; for (const k of ks) n += w[k]; fillCell(el, n / ks.length, 'var(--hl)'); }
    const n = M.countRange(w);
    $('reI').innerHTML = `<b>${esc(label)}</b> · ${n} combos · ${pct(n / 1326)} de las manos`;
    $('reP').textContent = pct(n / 1326, 0); $('reSl').value = n / 13.26;
    if (!fromText) $('reT').value = n === 1326 ? 'todas' : M.rangeText(w);
  }
  paint();
  $('reSel').onchange = e => { const o = flat[+e.target.value]; if (!o) return; w = W(o[1]).slice(); label = o[0]; paint(); };
  $('reSl').oninput = e => { const x = +e.target.value / 100; w = new Uint8Array(1326); let n = 0; for (const h of M.ORDER) { const ks = M.CELLS[M.cellOfName(h)]; if ((n + ks.length) / 1326 > x + 1e-9) break; for (const k of ks) w[k] = 1; n += ks.length; } label = 'Top ' + pct(x, 0); paint(); };
  $('reA').onclick = () => { const t = $('reT').value.trim(); w = /^todas$/i.test(t) ? new Uint8Array(1326).fill(1) : M.parseRange(t, RP.expand).slice(); label = 'Rango propio'; paint(true); };
  $('shB').querySelector('.sh-act').onclick = e => { const a = e.target.dataset.a; if (!a) return; w = a === 'all' ? new Uint8Array(1326).fill(1) : new Uint8Array(1326); label = a === 'all' ? 'Todas las manos' : 'Rango propio'; paint(); };
  // pintar arrastrando
  let mode = null; const seen = new Set();
  const touch = el => { if (!el || el.dataset.k == null || seen.has(el)) return; seen.add(el); for (const k of M.CELLS[+el.dataset.k]) w[k] = mode; label = 'Rango propio'; paint(); };
  $('reG').addEventListener('pointerdown', e => { const el = e.target.closest('.c'); if (!el) return; e.preventDefault(); const ks = M.CELLS[+el.dataset.k]; let n = 0; for (const k of ks) n += w[k]; mode = n === ks.length ? 0 : 1; seen.clear(); touch(el); });
  $('reG').addEventListener('pointermove', e => { if (mode === null) return; touch(document.elementFromPoint(e.clientX, e.clientY)?.closest('.c')); });
  const up = () => { mode = null; }; $('reG').addEventListener('pointerup', up); $('reG').addEventListener('pointercancel', up); $('reG').addEventListener('pointerleave', up);
}

// ---------- vistas ----------
const TOOLS = [
  { k: 'mesa', l: '🎯 ¿Qué hago?', q: '<b>Dime tu mano y lo que te apuestan: te digo qué hacer y por qué.</b> Sigue los pasos 1 a 4.', inp: ['mesa'] },
  { k: 'eq', l: 'Quién gana', q: '<b>¿Quién va ganando y por cuánto?</b> Elige tu mano, la del rival (o su rango) y, si quieres, el board.', inp: ['hero', 'vill', 'board'] },
  { k: 'bd', l: 'Qué le pega', q: '<b>¿Qué parte de su rango le pega a este board?</b> Como Flopzilla: reparte el rango del rival en manos hechas y proyectos.', inp: ['vill', 'board', 'hero'] },
  { k: 'outs', l: 'Mis outs', q: '<b>¿Qué cartas te ponen por delante?</b> Cuenta tus outs reales contra la mano o el rango del rival.', inp: ['hero', 'vill', 'board'] },
  { k: 'cb', l: 'Sus combos', q: '<b>¿Cuántas manos le quedan al rival?</b> Tus cartas y el board le quitan combos: así funcionan los bloqueadores.', inp: ['hero', 'board', 'vill'] },
  { k: 'ev', l: 'Cuentas del bote', q: '<b>¿Pago, foldeo o faroleo?</b> Las cuentas del bote en un segundo, explicadas.', inp: [] }
];
const EX = {
  eq: [['AA contra KK', { h: 'AsAh', v: 'KdKc', b: '' }], ['Par contra dos cartas altas', { h: 'JsJh', v: 'AdKc', b: '' }], ['Mano dominada', { h: 'AsKh', v: 'AdQc', b: '' }], ['Par mayor contra par menor', { h: 'KsKh', v: '7d7c', b: '' }],
    ['Proyecto de color contra top pair', { h: '9h8h', v: 'AsKd', b: 'Ah6h2c' }], ['Proyecto doble contra top pair', { h: 'JhTh', v: 'AsKd', b: 'Qh9h3c' }], ['Set contra top pair', { h: '6s6d', v: 'AhKh', b: 'Kc6h2d' }], ['AQs contra el rango del BTN', { h: 'AsQs', v: () => openOf('BTN'), b: '' }]],
  bd: [['Rango del BTN en K♠7♦2♣ (seco)', { v: () => openOf('BTN'), b: 'Ks7d2c', h: null }], ['Rango del BTN en 9♥8♥7♠ (conectado)', { v: () => openOf('BTN'), b: '9h8h7s', h: null }], ['UTG contra BB en A♠K♦5♣', { h: () => openOf('UTG'), v: () => bbCall(), b: 'AsKd5c' }], ['UTG contra BB en 7♠6♦5♣', { h: () => openOf('UTG'), v: () => bbCall(), b: '7s6d5c' }]],
  outs: [['Proyecto de color en el flop', { h: '9h8h', v: 'AsKd', b: 'Ah6h2c' }], ['Escalera abierta en el turn', { h: '9s8d', v: 'AhKd', b: '7c6dKs2h' }], ['Outs sucios: color contra set', { h: 'AhQh', v: '7s7d', b: 'Kh7h2c' }], ['Top pair contra el rango del BTN', { h: 'KsQd', v: () => openOf('BTN'), b: 'Kh8h4c' }]],
  cb: [['AK con un as en el board', { h: null, b: 'Ad8s3c', cell: 'AKo' }], ['Pares con su carta en el board', { h: null, b: '8s5d2c', cell: '88' }], ['Bloqueador del color al as', { h: 'AhTc', b: 'Kh9h4h2c', cell: 'AKs', v: () => openOf('BTN') }], ['Tu as bloquea AK y AA', { h: 'As9c', b: '', cell: 'AKo' }]]
};
function bbCall() { return RP.ty() === '6' ? sitRange('BB', 'Contra subida', 'BTN', 'call', 'BB · paga contra BTN') : sitRange('BB', 'Contra subida', '', 'call', 'BB · paga contra subida'); }
function side(x, prev) {
  if (typeof x === 'function') x = x();
  if (x === null) return { mode: 'hand', cards: [-1, -1], range: prev.range, label: prev.label };
  if (typeof x === 'string') return { mode: 'hand', cards: [M.card(x.slice(0, 2)), M.card(x.slice(2, 4))], range: prev.range, label: prev.label };
  return x;
}
function setEx(o, tool) {
  if ('h' in o) S.hero = side(o.h, S.hero);
  if ('v' in o) S.vill = side(o.v, S.vill);
  if ('b' in o) S.board = o.b ? o.b.match(/../g).map(M.card) : [];
  if (o.cell) S.cell = M.cellOfName(o.cell);
  if (o.set) Object.assign(S, o.set);
  if (tool) S.tool = tool;
  save();
}

let view = 'rangos', drill = 'rangos';
try { view = localStorage.getItem('rangosVista') || 'rangos'; drill = localStorage.getItem('rangosDrill') || 'rangos'; } catch (e) {}
function renderView() { if (view === 'analizar') renderAn(); }

let mT = 0;
function buildAn() {
  $('vAn').innerHTML = `<div class="view"><div class="chips" id="anTools">${TOOLS.map(t => `<button data-t="${t.k}">${t.l}</button>`).join('')}</div>
    <p class="q" id="anQ"></p><div class="an" id="anGrid"><div class="an-in" id="anIn"></div><div class="out" id="anOut"></div></div><div id="anEx"></div></div>`;
  $('anEx').onclick = e => { const b = e.target.closest('[data-ex]'); if (!b) return; setEx(EX[S.tool][+b.dataset.ex][1]); renderAn(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  $('anTools').onclick = e => { const t = e.target.dataset.t; if (t) { S.tool = t; save(); renderAn(); } };
  $('anIn').onchange = e => { if (e.target.id === 'mTr') { S.train = e.target.checked; save(); outMesa(); } };
  $('anIn').oninput = e => { if (e.target.id === 'mPot' || e.target.id === 'mBet') { S[e.target.id === 'mPot' ? 'pot' : 'bet'] = Math.max(0, +e.target.value || 0); save(); clearTimeout(mT); mT = setTimeout(() => { $('mBets').outerHTML = mesaIn().match(/<div class="chips sm" id="mBets">[\s\S]*?<\/div>/)[0]; outMesa(); }, 350); } };
  $('anIn').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.mv) { setRiv(d.mv); if (d.mv !== 'tabla') renderAn(); return; }
    if (d.bi != null) { S.bet = Math.round((+S.pot || 0) * BETS[+d.bi][0]); save(); renderAn(); return; }
    if (d.m) { const k = b.parentElement.dataset.seg; S[k].mode = d.m; if (d.m === 'range' && !S[k].range) Object.assign(S[k], openOf('BTN'), { mode: 'range', cards: S[k].cards }); save(); renderAn(); }
    else if (d.open) { if (d.open.endsWith('R')) openRange(d.open.slice(0, -1)); else openPicker(d.open); }
    else if (d.rnd) {
      if (d.rnd === 'board') { const b2 = S.board; if (b2.length < 3 || b2.length >= 5) S.board = randCards(3, used('board')); else S.board = b2.concat(randCards(1, used('none'))); }
      else S[d.rnd].cards = randCards(2, used(d.rnd));
      save(); renderAn();
    } else if (d.clr) { if (d.clr === 'board') S.board = []; else S[d.clr].cards = [-1, -1]; save(); renderAn(); }
  };
}
function plHTML(key, title) {
  const p = S[key];
  const body = p.mode === 'hand'
    ? `<div class="fld"><button class="slots" data-open="${key}" aria-label="Elegir cartas">${pcH(p.cards[0])}${pcH(p.cards[1])}</button><button class="lnk" data-rnd="${key}">Al azar</button>${hasHand(p) ? `<button class="lnk" data-clr="${key}">Quitar</button>` : ''}</div>`
    : `<button class="rchip" data-open="${key}R"><b>${esc(p.label || 'Rango propio')}</b><span>${M.countRange(W(p.range))} combos · ${pct(M.countRange(W(p.range)) / 1326)} de las manos · toca para cambiarlo</span></button>`;
  return `<div class="pl"><div class="pl-t"><b>${title}</b><span class="seg" data-seg="${key}"><button data-m="hand" aria-pressed="${p.mode === 'hand'}">Mano</button><button data-m="range" aria-pressed="${p.mode === 'range'}">Rango</button></span></div>${body}</div>`;
}
function boardHTML() {
  const b = S.board; let s = '';
  for (let i = 0; i < 5; i++) s += (i === 3 || i === 4 ? '<span class="gap"></span>' : '') + pcH(b[i]);
  const st = ['Preflop: sin cartas', 'Faltan 2 cartas del flop', 'Falta 1 carta del flop', 'Flop', 'Turn', 'River'][b.length];
  return `<div class="pl"><div class="pl-t"><b>Board</b><span class="mute">${st}</span></div><button class="slots" data-open="board" aria-label="Elegir board">${s}</button>
    <div class="fld"><button class="lnk" data-rnd="board">${b.length < 3 ? 'Flop al azar' : b.length < 5 ? 'Siguiente carta al azar' : 'Otro flop'}</button>${b.length ? '<button class="lnk" data-clr="board">Borrar board</button>' : ''}</div></div>`;
}
function renderAn() {
  tok++;
  const t = TOOLS.find(x => x.k === S.tool) || TOOLS[0];
  $('anTools').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t.k));
  $('anQ').innerHTML = t.q;
  $('anGrid').style.gridTemplateColumns = t.k === 'ev' ? '1fr' : '';
  const label = k => k === 'hero' ? (t.k === 'bd' || t.k === 'cb' ? 'Tú <span class="mute">(tus cartas bloquean)</span>' : 'Tú') : 'Rival';
  $('anIn').hidden = !t.inp.length;
  $('anIn').innerHTML = t.k === 'mesa' ? mesaIn() : t.inp.map(k => k === 'board' ? boardHTML() : plHTML(k, label(k))).join('');
  $('anEx').innerHTML = (EX[t.k] ? `<div class="pl"><div class="pl-t"><b>Ejemplos para aprender</b></div><div class="chips sm">${EX[t.k].map(([l], i) => `<button data-ex="${i}">${esc(l)}</button>`).join('')}</div></div>` : '');
  $('anOut').oninput = $('anOut').onclick = null; stopSim(); tok++;
  ({ mesa: outMesa, eq: outEq, bd: outBd, outs: outOuts, cb: outCb, ev: outEv })[t.k]();
}
const out = h => { $('anOut').innerHTML = h; };
const note = h => out(`<div class="card2"><p class="say">${h}</p></div>`);
let tok = 0;
function loop(job, budget, onStep) {
  stopSim(); const my = ++tok, t0 = performance.now();
  (function f() {
    if (my !== tok) return;
    job.step(budget);
    const done = job.st.done || performance.now() - t0 > 4500;
    onStep(job.st, done);
    if (!done) requestAnimationFrame(f);
  })();
}

// Simulación grande (10 millones de manos) repartida en varios workers
const SIMS = 10000000;
let workers = [];
function stopSim() { workers.forEach(w => w.terminate()); workers = []; }
function simPar(H, V, bd, onStep) {
  stopSim(); const my = ++tok;
  const st = { win: 0, tie: 0, lose: 0, n: 0, hc: new Float64Array(9), vc: new Float64Array(9), done: false, exact: false, total: SIMS };
  let k = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  if (typeof Worker === 'undefined') k = 0;
  const parts = [];
  try { for (let i = 0; i < k; i++) workers.push(new Worker('sim.js')); } catch (e) { stopSim(); }
  if (!workers.length) { // sin workers: en el hilo principal, sin límite de tiempo
    const job = M.equityJob(H, V, bd, { samples: SIMS, exactLimit: 1 });
    (function f() { if (my !== tok) return; job.step(150000); job.st.total = SIMS; onStep(job.st, job.st.done); if (!job.st.done) setTimeout(f, 0); })();
    return;
  }
  const per = Math.ceil(SIMS / workers.length); let last = 0;
  workers.forEach((w, i) => {
    w.onmessage = e => {
      if (my !== tok) return;
      parts[i] = e.data;
      const d = parts.filter(Boolean);
      st.n = st.win = st.tie = st.lose = 0; st.hc.fill(0); st.vc.fill(0);
      for (const p of d) { st.n += p.n; st.win += p.win; st.tie += p.tie; st.lose += p.lose; for (let c = 0; c < 9; c++) { st.hc[c] += p.hc[c]; st.vc[c] += p.vc[c]; } }
      st.done = d.length === workers.length && d.every(p => p.done);
      const now = performance.now();
      if (st.done || now - last > 120) { last = now; onStep(st, st.done); }
      if (st.done) stopSim();
    };
    w.onerror = () => { if (my !== tok) return; parts[i] = parts[i] || { n: 0, win: 0, tie: 0, lose: 0, hc: [], vc: [], done: true }; parts[i].done = true; };
    w.postMessage({ H, V, bd, samples: per });
  });
}

// ----- Equidad -----
function matchup(h, v) {
  const R = c => c >> 2;
  const [a, b] = [R(h[0]), R(h[1])].sort((x, y) => y - x), [c, d] = [R(v[0]), R(v[1])].sort((x, y) => y - x);
  const ph = a === b, pv = c === d;
  if (ph && pv) return a === c ? ['Mismo par', 'Casi siempre terminan empatando.'] : ['Par contra par', 'El par mayor gana cerca del 80 % (KK contra 77: 80 %).'];
  if (ph || pv) {
    const p = ph ? a : c, [x, y] = ph ? [c, d] : [a, b];
    if (x === p || y === p) return ['Par contra una mano con su misma carta', 'El par gana más del 90 % (KK contra K7: 93 %).'];
    if (x > p && y > p) return ['Par contra dos cartas mayores', 'Es casi una moneda al aire: el par gana un 55 % (JJ contra AK: 57 %).'];
    if (x < p && y < p) return ['Par contra dos cartas menores', 'El par gana cerca del 85 % (99 contra 75: 84 %).'];
    return ['Par contra una carta mayor y una menor', 'El par gana cerca del 70 % (88 contra A5: 69 %).'];
  }
  if (a === c || a === d || b === c || b === d) return ['Mano dominada', 'Comparten una carta: la del mejor kicker gana cerca del 70 % (AK contra AQ: 74 %).'];
  if (Math.min(a, b) > Math.max(c, d) || Math.min(c, d) > Math.max(a, b)) return ['Dos cartas altas contra dos bajas', 'Las altas ganan cerca del 60 % (AK contra 87: 58 a 62 %).'];
  return ['Cartas intercaladas', 'La mano con la carta más alta gana entre 55 y 60 % (A9 contra KT: 58 %).'];
}
function outEq() {
  const bd = boardC(), hv = hasHand(S.vill) ? S.vill.cards : [], hh = hasHand(S.hero) ? S.hero.cards : [];
  const H = listOf(S.hero, M.deadOf(bd.concat(hv))), V = listOf(S.vill, M.deadOf(bd.concat(hh)));
  if (S.hero.mode === 'hand' && !hasHand(S.hero)) return note('Toca <b>Tú</b> y elige tus 2 cartas.');
  if (S.vill.mode === 'hand' && !hasHand(S.vill)) return note('Toca <b>Rival</b> y elige sus 2 cartas, o cámbialo a <b>Rango</b> si no sabes qué tiene.');
  if (!H.length || !V.length) return note('Ese rango está vacío o todas sus manos chocan con las cartas que ya se ven.');
  out(`<div class="card2"><div class="prog"><span id="eqP" style="width:0"></span></div><div id="eqR"><p class="mute">Calculando…</p></div></div><div class="card2" id="eqF" hidden></div><div class="card2" id="eqM" hidden></div>`);
  const job = M.equityJob(H, V, bd, { samples: SIMS });
  (job.st.exact ? f => loop(job, 25000, f) : f => simPar(H, V, bd, f))((st, done) => {
    if (!$('eqR')) return;
    $('eqP').style.width = Math.min(100, st.n / st.total * 100) + '%';
    if (!st.n) { if (done) $('eqR').innerHTML = '<p class="say">No hay combinaciones posibles: las manos comparten cartas.</p>'; return; }
    const n = st.n, w = st.win / n, t = st.tie / n, l = st.lose / n, e = w + t / 2;
    const W100 = Math.round(w * 100), L100 = Math.round(l * 100), T100 = 100 - W100 - L100;
    let read = Math.abs(e - .5) < .06 ? 'Prácticamente una moneda al aire.' : e >= .75 ? 'Eres gran favorito.' : e <= .25 ? 'Vas muy por detrás: necesitas suerte.' : e > .5 ? 'Vas por delante, pero no es seguro.' : 'Vas por detrás, aunque con opciones.';
    const odds = e >= .5 ? `Eres favorito <b>${nf(e / (1 - e))} a 1</b>.` : `Vas <b>${nf((1 - e) / e)} a 1</b> en contra.`;
    $('eqR').innerHTML = `<div class="fld" style="justify-content:space-between"><div><div class="mute">Tú</div><div class="big">${pct(e)}</div></div><div style="text-align:right"><div class="mute">Rival</div><div class="big">${pct(1 - e)}</div></div></div>
      <div class="bar"><span style="flex-basis:${w * 100}%;background:var(--hl)">${w > .12 ? 'Ganas' : ''}</span><span style="flex-basis:${t * 100}%;background:#6b7a73">${t > .1 ? 'Empate' : ''}</span><span style="flex-basis:${l * 100}%;background:var(--raise)">${l > .12 ? 'Pierdes' : ''}</span></div>
      <p class="say">De cada 100 veces que se juega hasta el river ganas <b>${W100}</b>${T100 > 0 ? `, empatas <b>${T100}</b>` : ''} y pierdes <b>${L100}</b>. ${odds} ${read}</p>
      <p class="mute">${st.exact ? `Cálculo exacto: ${num(n)} finales posibles.` : `${done ? 'Simulación' : 'Simulando'} de ${num(n)}${done ? '' : ' de ' + num(st.total)} manos al azar (margen ±${nf(196 * Math.sqrt(e * (1 - e) / n), 2)} puntos).`} La equidad cuenta los empates como medio bote.</p>`;
    if (!done) return;
    if (S.hero.mode === 'hand') LAST = { eq: e, desc: S.hero.cards.map(cname).join(' ') + (bd.length ? ' en ' + bd.map(cname).join(' ') : ' preflop') };
    const rows = []; for (let c = 8; c >= 0; c--) { const a = st.hc[c] / n, b = st.vc[c] / n; if (a > .004 || b > .004) rows.push(`<tr><td>${M.CATS[c]}</td><td>${pct(a, 0)}</td><td>${pct(b, 0)}</td></tr>`); }
    $('eqF').hidden = false;
    $('eqF').innerHTML = bd.length === 5 ? `<h3>Manos en el river</h3><table class="tbl"><tr><th>Mano</th><th>Tú</th><th>Rival</th></tr>${rows.join('')}</table>`
      : `<h3>Cómo termina cada uno en el river</h3><table class="tbl"><tr><th>Mano final</th><th>Tú</th><th>Rival</th></tr>${rows.join('')}</table><p class="mute">Te ayuda a ver de dónde sale tu equidad: por ejemplo, cuántas veces terminas sin pareja.</p>`;
    const mt = $('eqM'); mt.hidden = false;
    if (hasHand(S.hero) && hasHand(S.vill) && !bd.length) { const [name, rule] = matchup(S.hero.cards, S.vill.cards); mt.innerHTML = `<h3>${name}</h3><p class="say">${rule}</p><p class="mute">Memoriza estos tipos de enfrentamiento: así calculas la equidad de memoria en la mesa.</p>`; }
    else if (S.vill.mode === 'range') mt.innerHTML = `<h3>Contra un rango</h3><p class="say">Tu equidad es la media contra <b>todas</b> las manos que puede tener (${V.length} combos). Algunas te ganan y otras no: mira en <b>Rango vs board</b> cómo se reparte su rango.</p>`;
    else if (bd.length >= 3 && bd.length < 5 && hasHand(S.hero)) mt.innerHTML = `<h3>¿Y la próxima carta?</h3><p class="say">Mira qué cartas te ponen por delante en la herramienta <b>Outs</b>.</p><button class="btn" id="goOuts">Ver mis outs</button>`;
    else mt.hidden = true;
    const g = $('goOuts'); if (g) g.onclick = () => { S.tool = 'outs'; save(); renderAn(); };
  });
}

// ----- ¿Qué hago? (coach de mesa: una respuesta + el porqué en 4 pasos) -----
function topText(x) { const w = new Uint8Array(1326); let n = 0; for (const h of M.ORDER) { const ks = M.CELLS[M.cellOfName(h)]; if ((n + ks.length) / 1326 > x + 1e-9) break; for (const k of ks) w[k] = 1; n += ks.length; } return M.rangeText(w); }
const RIV = [['all', 'Cualquier mano', 'No sé nada: puede tener cualquier cosa.'], ['50', 'Juega mucho', 'Entra con la mitad de las manos.'], ['25', 'Normal', 'Juega 1 de cada 4 manos.'], ['10', 'Solo buenas', 'Solo el 10 % más fuerte.'], ['tabla', 'De mis tablas…', 'Elige un rango de la app.'], ['mano', 'Sé sus cartas', 'Para practicar mano contra mano.']];
function setRiv(k) {
  S.mvk = k;
  if (k === 'mano') { S.vill.mode = 'hand'; if (!hasHand(S.vill)) S.vill.cards = randCards(2, used('vill')); }
  else if (k === 'tabla') { S.vill.mode = 'range'; openRange('vill'); }
  else { const x = k === 'all' ? 1 : +k / 100; S.vill = { mode: 'range', cards: S.vill.cards, range: k === 'all' ? 'all' : topText(x), label: RIV.find(r => r[0] === k)[1] }; }
  save();
}
const BETS = [[0, 'Nadie apostó'], [1 / 3, '⅓ bote'], [1 / 2, '½ bote'], [2 / 3, '⅔ bote'], [1, 'Bote'], [2, 'Doble']];
// outs de cabeza a partir de los proyectos
const DOUTS = { combo: 15, fd: 9, oesd: 8, gutshot: 4 };
function quickOuts(draws) {
  if (draws.includes('combo')) return [15, 'color + escalera'];
  const fd = draws.includes('fd'), o = draws.includes('oesd'), g = draws.includes('gutshot');
  if (fd && g) return [12, 'color + escalera por dentro'];
  if (fd) return [9, 'color: quedan 9 cartas de tu palo'];
  if (o) return [8, 'escalera abierta: 4 cartas por cada lado'];
  if (g) return [4, 'escalera por dentro: 4 cartas'];
  if (draws.includes('overcards')) return [6, 'dos cartas altas: 3 de cada una para hacer top pair'];
  return [0, ''];
}
const SHORT = { sf: 'escalera de color', quads: 'póker', full: 'full', flush: 'color', straight: 'escalera', set: 'un set (trío con pareja en mano)', trips: 'trío', twopair: 'doble pareja', overpair: 'un par más alto que el board', tpgk: 'top pair con buen kicker', tpwk: 'top pair con kicker débil', ppbelow: 'un par por debajo de la carta alta', middle: 'segundo par', weak: 'un par bajo', acehigh: 'solo as alto', nothing: 'nada todavía' };
const DSHORT = { combo: 'proyecto doble (color + escalera)', fd: 'proyecto de color', oesd: 'escalera abierta', gutshot: 'escalera por dentro', overcards: 'dos cartas más altas que el board', bdfd: 'backdoor de color' };
function preHand(c) {
  const [a, b] = c.map(x => x >> 2).sort((x, y) => y - x), s = (c[0] & 3) === (c[1] & 3);
  const nm = a === b ? M.RANKS[a] + M.RANKS[b] : M.RANKS[a] + M.RANKS[b] + (s ? 's' : 'o');
  const i = M.ORDER.indexOf(nm); let n = 0; for (let j = 0; j <= i; j++) n += M.CELLS[M.cellOfName(M.ORDER[j])].length;
  return { nm, top: n / 1326 };
}
function mesaIn() {
  S.hero.mode = 'hand';
  if (S.vill.mode === 'hand') S.mvk = 'mano'; else if (S.mvk === 'mano' || !RIV.some(r => r[1] === S.vill.label)) S.mvk = 'tabla';
  const p = S.vill, k = S.mvk || 'all', bet = S.bet || 0, pot = S.pot || 0;
  const frac = pot ? bet / pot : 0, bf = BETS.find(([f]) => Math.abs(f - frac) < .02);
  return `<label class="trn"><input type="checkbox" id="mTr" ${S.train ? 'checked' : ''}><span><b>Modo entrenamiento</b><br><span class="mute">Primero respondes tú y después te muestro la respuesta.</span></span></label><div class="pl"><div class="pl-t"><b><span class="stp">1</span> Tus cartas</b></div><div class="fld"><button class="slots" data-open="hero" aria-label="Elegir tus cartas">${pcH(S.hero.cards[0])}${pcH(S.hero.cards[1])}</button><button class="lnk" data-rnd="hero">Al azar</button></div></div>
    ${boardHTML().replace('<b>Board</b>', '<b><span class="stp">2</span> Board</b>')}
    <div class="pl"><div class="pl-t"><b><span class="stp">3</span> ¿Qué puede tener el rival?</b></div>
      <div class="chips sm" id="mRiv">${RIV.map(([x, l]) => `<button data-mv="${x}" aria-pressed="${x === k}">${l}</button>`).join('')}</div>
      ${k === 'mano' ? `<div class="fld"><button class="slots" data-open="vill" aria-label="Cartas del rival">${pcH(p.cards[0])}${pcH(p.cards[1])}</button><button class="lnk" data-rnd="vill">Al azar</button></div>`
        : `<p class="mute">${k === 'tabla' ? `<b>${esc(p.label || 'Rango propio')}</b> · ${M.countRange(W(p.range))} combos · <button class="lnk" data-open="villR">cambiar</button>` : RIV.find(r => r[0] === k)[2]}</p>`}</div>
    <div class="pl"><div class="pl-t"><b><span class="stp">4</span> ¿Cuánto te apuestan?</b></div>
      <div class="fld"><label>Bote <span class="mute">(antes de su apuesta)</span><br><input class="inp n" type="number" inputmode="decimal" min="0" id="mPot" value="${pot}"></label><label>Su apuesta<br><input class="inp n" type="number" inputmode="decimal" min="0" id="mBet" value="${bet}"></label></div>
      <div class="chips sm" id="mBets">${BETS.map(([f, l], i) => `<button data-bi="${i}" aria-pressed="${bf ? bf[0] === f : false}">${l}</button>`).join('')}</div></div>`;
}
function dots(w, t) {
  const W100 = Math.round(w * 100), T100 = Math.round((w + t) * 100) - W100; let s = '';
  for (let i = 0; i < 100; i++) s += `<i class="${i < W100 ? 'w' : i < W100 + T100 ? 't' : 'l'}"></i>`;
  return `<div class="dots" aria-label="De 100 manos ganas ${W100}">${s}</div>`;
}
function outMesa() {
  const bd = boardC(), hh = hasHand(S.hero) ? S.hero.cards : [], hv = hasHand(S.vill) ? S.vill.cards : [];
  if (!hasHand(S.hero)) return note('Empieza por el paso <b>1</b>: toca las casillas y elige tus 2 cartas.');
  if (S.vill.mode === 'hand' && !hasHand(S.vill)) return note('Elige las cartas del rival, o dile "Cualquier mano".');
  const H = listOf(S.hero, M.deadOf(bd.concat(hv))), V = listOf(S.vill, M.deadOf(bd.concat(hh)));
  if (!H.length || !V.length) return note('Las cartas chocan: el rival no puede tener ninguna mano con lo que ya se ve.');
  const pot = Math.max(0, +S.pot || 0), bet = Math.max(0, +S.bet || 0);
  const street = ['preflop', '', '', 'flop', 'turn', 'river'][bd.length];
  out(`<div class="card2 verdict" id="mV"><div class="prog"><span id="mP" style="width:0"></span></div><p class="mute">Calculando…</p></div><div id="mS"></div>`);
  const job = M.equityJob(H, V, bd, { samples: SIMS });
  const run = job.st.exact ? f => loop(job, 25000, f) : f => simPar(H, V, bd, f);
  run((st, done) => {
    if (!$('mV')) return;
    if (!st.n) return;
    if (S.train && !done) { $('mV').className = 'card2 verdict'; $('mV').innerHTML = '<p class="vl">Mientras calculo, piensa: <b>¿cuánto ganas?' + (S.bet ? ' ¿Cuánto necesitas? ¿Pagas?' : ' ¿Apuestas?') + '</b></p>'; return; }
    const n = st.n, w = st.win / n, t = st.tie / n, e = w + t / 2, E = Math.round(e * 100);
    const need = bet ? bet / (pot + 2 * bet) : 0, N = Math.round(need * 100);
    const ev = e * (pot + bet) - (1 - e) * bet;
    let word, cls, line;
    if (bet) {
      if (e >= need + .03) { word = 'PAGA'; cls = 'go'; line = `Ganas <b>${E}</b> de cada 100 y te basta con ganar <b>${N}</b>.`; if (e >= .62 && bd.length < 5) { word = 'SUBE O PAGA'; line += ' Vas claramente por delante: subir cobra más.'; } }
      else if (e > need - .03) { word = 'DA IGUAL'; cls = 'meh'; line = `Ganas <b>${E}</b> de cada 100 y necesitas <b>${N}</b>: casi lo mismo. Paga si esperas ganar más fichas después.`; }
      else { word = 'FOLDEA'; cls = 'no'; line = `Ganas <b>${E}</b> de cada 100 pero necesitas <b>${N}</b>. Pagar pierde fichas a la larga.`; }
    } else {
      if (e >= .6) { word = 'APUESTA'; cls = 'go'; line = `Ganas <b>${E}</b> de cada 100: vas por delante, haz que pague.`; }
      else if (e >= .45) { word = 'PASA O APUESTA POCO'; cls = 'meh'; line = `Ganas <b>${E}</b> de cada 100: vais parejos. No hagas crecer mucho el bote.`; }
      else { word = 'PASA'; cls = 'no'; line = `Ganas solo <b>${E}</b> de cada 100: vas por detrás.`; }
    }
    $('mV').className = 'card2 verdict ' + cls;
    $('mV').innerHTML = `${done ? '' : `<div class="prog"><span style="width:${Math.min(100, n / st.total * 100)}%"></span></div>`}
      <div class="vw">${word}</div><p class="vl">${line}</p>
      <div class="meter"><span class="have" style="width:${e * 100}%"></span>${bet ? `<span class="need" style="left:${need * 100}%"><em>necesitas ${N}</em></span>` : ''}<b>tienes ${E}</b></div>`;
    if (!done) return;
    // ---- el porqué, paso a paso ----
    const steps = [];
    if (bd.length) {
      const c = M.classify(hh[0], hh[1], bd), q = quickOuts(c.draws), have = SHORT[c.made] + (c.draws.filter(d => d !== 'bdfd').length ? ' + ' + c.draws.filter(d => d !== 'bdfd' && !(d === 'fd' && c.draws.includes('combo'))).map(d => DSHORT[d]).join(' + ') : '');
      steps.push(['Lo que tienes', `En el ${street} tienes <b>${have}</b>.`, M.STRONG.has(c.made) ? 'Mano fuerte: aquí piensas en cobrar, no en sobrevivir.' : M.PAIR.has(c.made) ? 'Una pareja gana a menudo, pero puede ir por detrás de una mejor.' : 'Sin pareja: tu valor está en lo que puede salir.']);
      if (q[0] && bd.length < 5) {
        const mult = bd.length === 3 ? 4 : 2, est = Math.min(100, q[0] * mult - (bd.length === 3 && q[0] > 8 ? q[0] - 8 : 0));
        steps.push(['La cuenta rápida', `Tienes unos <b>${q[0]} outs</b> (${q[1]}). ${q[0]} × ${mult}${bd.length === 3 && q[0] > 8 ? ` − ${q[0] - 8}` : ''} ≈ <b>${est} %</b> de ligar ${bd.length === 3 ? 'de aquí al river' : 'en el river'}.`, `Truco: en el flop multiplica los outs por 4; en el turn, por 2.${bd.length === 3 && q[0] > 8 ? ' Con más de 8 outs resta lo que pase de 8.' : ''} El cálculo completo dio ${E} %${Math.abs(est - E) > 8 ? ' (no es igual porque a veces ya vas ganando o tu out también le ayuda a él)' : ''}.`]);
      } else steps.push(['Cuánto ganas', `Contra lo que puede tener, ganas <b>${E} de cada 100</b> veces.`, 'Cada punto verde es una mano que ganas si se juega hasta el final.']);
    } else {
      const ph = preHand(hh);
      steps.push(['Lo que tienes', `<b>${ph.nm}</b> está entre el <b>${Math.max(1, Math.round(ph.top * 100))} %</b> de manos más fuertes.`, ph.top <= .1 ? 'Mano premium: jugarla fuerte casi siempre.' : ph.top <= .3 ? 'Buena mano: mira tu posición en la pestaña Rangos.' : 'Mano débil: la mayoría de veces se tira antes del flop.']);
      if (hasHand(S.vill)) { const [nm, rule] = matchup(hh, S.vill.cards); steps.push(['El tipo de pelea', `<b>${nm}</b>.`, rule]); }
      else steps.push(['Cuánto ganas', `Contra ${S.vill.range === 'all' ? 'una mano cualquiera' : 'ese tipo de rival'} ganas <b>${E} de cada 100</b>.`, 'Cuanto más ajustado juega el rival, peor te va con manos medianas.']);
    }
    if (bet) {
      const fr = pot ? bet / pot : 0, nm = BETS.find(([f]) => Math.abs(f - fr) < .02);
      steps.push(['Lo que cuesta pagar', `Si pagas, el bote queda en <b>${num(pot + 2 * bet)}</b> (${num(pot)} que había + ${num(bet)} suyos + ${num(bet)} tuyos). Tú pones ${num(bet)} de esos ${num(pot + 2 * bet)}: ${num(bet)} ÷ ${num(pot + 2 * bet)} = <b>${N} %</b>. Esa es la parte de las veces que tienes que ganar.`, `${nm ? `Contra una apuesta de ${nm[1].toLowerCase()} necesitas siempre ${N} %. ` : ''}Memoriza: ⅓ bote → 20 %, ½ → 25 %, ⅔ → 29 %, bote → 33 %.`]);
      steps.push(['La decisión', `${E} ${e >= need ? '≥' : '<'} ${N} → <b>${e >= need ? 'pagar gana' : 'pagar pierde'}</b> unas <b>${num(Math.abs(ev))} fichas</b> de media cada vez.`, e >= need ? 'No vas a ganar siempre; ganas a la larga. Eso es jugar con EV+.' : (bd.length && bd.length < 5 && e > .15 ? `Solo valdría si después le sacas <b>${num(((1 - e) * bet - e * (pot + bet)) / e)}</b> fichas más cuando ligues (odds implícitas).` : 'Foldear aquí no es miedo: es ahorrar fichas.')]);
    } else steps.push(['La decisión', cls === 'go' ? 'Apuesta para que paguen las manos peores.' : cls === 'meh' ? 'Pasar controla el bote; una apuesta pequeña también vale.' : 'Pasa y mira si te apuestan: entonces compara con lo que cuesta pagar.', 'Pon cuánto te apuestan en el paso 4 y te digo si pagar es rentable.']);
    let rivTxt = '';
    if (S.vill.mode === 'range' && bd.length) {
      const r = M.boardBreakdown(W(S.vill.range), bd, hh), tot = r.bucket.reduce((a, b) => a + b, 0) || 1;
      rivTxt = `<div class="card2"><h3>Lo que tiene el rival aquí</h3><div class="bar thin">${r.bucket.map((x, i) => `<span style="flex-basis:${x / tot * 100}%;background:${BUCK[i][2]}"></span>`).join('')}</div>
        <p class="say">De cada 10 manos suyas: <b>${Math.round(r.bucket[0] / tot * 10)}</b> fuertes, <b>${Math.round(r.bucket[1] / tot * 10)}</b> con pareja, <b>${Math.round(r.bucket[2] / tot * 10)}</b> solo proyecto y <b>${Math.round(r.bucket[3] / tot * 10)}</b> nada.</p>
        <button class="lnk" id="mBd">Verlo mano por mano</button></div>`;
    }
    $('mS').innerHTML = `<div class="card2"><h3>De cada 100 veces</h3>${dots(w, t)}<p class="mute"><span class="lg w"></span> ganas ${Math.round(w * 100)} · <span class="lg t"></span> empatas ${Math.round((w + t) * 100) - Math.round(w * 100)} · <span class="lg l"></span> pierdes ${100 - Math.round((w + t) * 100)}</p></div>
      <div class="card2"><h3>Por qué, en ${steps.length} pasos</h3><ol class="why">${steps.map(([h, a, b]) => `<li><b>${h}</b><p>${a}</p><p class="mute">${b}</p></li>`).join('')}</ol></div>${rivTxt}
      <p class="mute" style="padding:0 4px">${st.exact ? `Cálculo exacto (${num(n)} finales posibles).` : `Basado en ${num(n)} manos simuladas.`}</p>`;
    const g = $('mBd'); if (g) g.onclick = () => { S.tool = 'bd'; save(); renderAn(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    if (S.train) trainAsk(E, N, bet, word, cls);
  });
}
function trainAsk(E, N, bet, word, cls) {
  const V = $('mV'), Sx = $('mS'); V.hidden = Sx.hidden = true;
  const q = document.createElement('div'); q.className = 'card2'; q.id = 'mQ'; V.before(q);
  const tens = x => Math.round(x / 10) * 10, Qs = [];
  Qs.push({ q: '¿Cuántas de cada 100 crees que ganas?', o: [...new Set([tens(E), 10, 20, 30, 40, 50, 60, 70, 80, 90])].slice(0, 1).concat(shuffle([10, 20, 30, 40, 50, 60, 70, 80, 90].filter(x => x !== tens(E))).slice(0, 3)).sort((a, b) => a - b).map(x => ({ l: '≈ ' + x, ok: x === tens(E) })), why: `Ganas ${E} de cada 100.` });
  if (bet) {
    const os = [...new Set([N, 20, 25, 29, 33, 40, 50])]; const pick = [N, ...shuffle(os.filter(x => x !== N)).slice(0, 3)].sort((a, b) => a - b);
    Qs.push({ q: '¿Qué % necesitas para pagar?', o: pick.map(x => ({ l: x + ' %', ok: x === N })), why: `Necesitas ${N} %: lo que pagas ÷ bote final.` });
    Qs.push({ q: '¿Qué haces?', o: [{ l: 'Pagar', ok: cls !== 'no' }, { l: 'Foldear', ok: cls !== 'go' }], why: `${word}.` });
  } else Qs.push({ q: '¿Qué haces?', o: [{ l: 'Apostar', ok: cls === 'go' || cls === 'meh' }, { l: 'Pasar', ok: cls !== 'go' }], why: `${word}.` });
  let i = 0, ok = 0;
  (function ask() {
    if (i >= Qs.length) { q.innerHTML = `<p class="vl">Acertaste <b>${ok} de ${Qs.length}</b>. Esta es la respuesta completa:</p>`; V.hidden = Sx.hidden = false; return; }
    const Q = Qs[i];
    q.innerHTML = `<div class="qz-h"><span>Entrenamiento</span><span>${i + 1} / ${Qs.length}</span></div><div class="dr-q" style="text-align:left">${Q.q}</div><div class="answers">${Q.o.map((o, j) => `<button data-j="${j}">${o.l}</button>`).join('')}</div><div id="mQf"></div>`;
    q.querySelector('.answers').onclick = e => {
      const b = e.target.closest('button'); if (!b || q.dataset.lock) return; q.dataset.lock = 1;
      const o = Q.o[+b.dataset.j]; if (o.ok) ok++;
      [...q.querySelector('.answers').children].forEach((x, j) => { if (Q.o[j].ok) x.classList.add('okb'); else if (x === b) x.classList.add('badb'); });
      $('mQf').innerHTML = `<div class="dr-fb"><div class="h ${o.ok ? 'ok' : 'bad'}">${o.ok ? 'Bien' : 'No'}</div><div>${Q.why}</div><div><button class="btn pri" id="mQn">${i + 1 < Qs.length ? 'Siguiente' : 'Ver la respuesta'}</button></div></div>`;
      $('mQn').onclick = () => { delete q.dataset.lock; i++; ask(); };
    };
  })();
}

// ----- Rango vs board -----
let bdSel = null, bdCell = null;
function weightsOf(p) { if (p.mode === 'range') return W(p.range); const w = new Uint8Array(1326); if (hasHand(p)) w[M.CIDX[p.cards[0] * 52 + p.cards[1]]] = 1; return w; }
function bucketBar(b, total) { return `<div class="bar">${b.map((x, i) => `<span style="flex-basis:${total ? x / total * 100 : 0}%;background:${BUCK[i][2]}">${total && x / total > .1 ? pct(x / total, 0) : ''}</span>`).join('')}</div>`; }
function outBd() {
  const bd = S.board;
  if (bd.length < 3) return note('Pon al menos el <b>flop</b> (3 cartas) en el board, o toca <b>Flop al azar</b>.');
  if (S.vill.mode === 'hand' && !hasHand(S.vill)) return note('Elige el <b>rango</b> del rival: es lo que reparte esta herramienta.');
  const hero = hasHand(S.hero) ? S.hero.cards : [], w = weightsOf(S.vill);
  const r = M.boardBreakdown(w, bd, hero), r0 = hero.length ? M.boardBreakdown(w, bd, []) : r;
  if (!r.total) return note('No le queda ninguna mano al rival con estas cartas.');
  const T = r.total, b = r.bucket, hit = (b[0] + b[1]) / T;
  let read = hit < .3 ? 'Es un board que le pega <b>poco</b>: si apuestas, buena parte de su rango no puede seguir.' : hit > .5 ? 'Es un board que le pega <b>mucho</b>: espera que pague o suba a menudo.' : 'Le pega a una parte importante de su rango, pero no a la mayoría.';
  const rowsOf = (list, src, isDraw) => list.filter(([k]) => src[k]).map(([k, l]) => `<button class="row" data-cat="${k}" aria-pressed="${bdSel === k}"><span class="fill" style="width:${src[k] / T * 100}%"></span><span><i style="background:${isDraw ? 'var(--b2)' : BUCK[M.STRONG.has(k) ? 0 : M.PAIR.has(k) ? 1 : 3][2]}"></i>${l}</span><span class="n">${src[k]} combos</span><span class="p">${pct(src[k] / T, 0)}</span></button>`).join('');
  let cmp = '';
  if (S.hero.mode === 'range') {
    const h = M.boardBreakdown(W(S.hero.range), bd, []), nutsOf = x => ['sf', 'quads', 'full', 'flush', 'straight', 'set'].reduce((a, k) => a + (x.made[k] || 0), 0);
    const hs = h.total ? h.bucket[0] / h.total : 0, vs = b[0] / T, hn = h.total ? nutsOf(h) / h.total : 0, vn = nutsOf(r) / T;
    cmp = `<div class="card2"><h3>Ventaja de rango</h3><div class="mute">Tu rango (${esc(S.hero.label || 'propio')})</div>${bucketBar(h.bucket, h.total)}<div class="mute">Rango del rival</div>${bucketBar(b, T)}
      <p class="say">Manos fuertes: tú <b>${pct(hs, 0)}</b>, rival <b>${pct(vs, 0)}</b>. Sets o mejor: tú <b>${pct(hn, 0)}</b>, rival <b>${pct(vn, 0)}</b>.
      ${Math.abs(hs - vs) < .03 ? 'Están parejos en este board.' : hs > vs ? '<b>La ventaja es tuya</b>: puedes apostar a menudo.' : '<b>La ventaja es del rival</b>: ve con más cuidado.'}</p></div>`;
  }
  out(`<div class="card2"><h3>${esc(S.vill.label || 'Rango del rival')} en ${bd.map(cname).join(' ')}</h3>
      <div class="big">${T}<small>combos posibles</small></div>${bucketBar(b, T)}
      <div class="rows">${BUCK.map(([n, d, c], i) => `<div class="row" style="cursor:default"><span><i style="background:${c}"></i><b>${n}</b> <span class="mute">${d}</span></span><span class="n">${b[i]}</span><span class="p">${pct(b[i] / T, 0)}</span></div>`).join('')}</div>
      <p class="say">Tiene pareja o algo mejor el <b>${pct(hit, 0)}</b> de su rango. ${read}</p>
      ${hero.length ? `<p class="mute">Tus cartas le quitan ${r0.total - r.total} combos (${r0.total} → ${r.total}).</p>` : ''}</div>
    ${cmp}
    <div class="card2"><h3>Manos hechas</h3><p class="mute">Toca una fila para verla en la tabla.</p><div class="rows" id="bdRows">${rowsOf(M.MADE, r.made, false)}
      ${bd.length < 5 && Object.keys(r.draws).length ? `<div class="rowh">Proyectos (pueden sumarse a una mano hecha)</div>${rowsOf(M.DRAWS, r.draws, true)}` : ''}</div></div>
    <div class="card2"><h3 id="bdGT"></h3>${gridHTML('bdG', 'bd-grid')}<div class="say" id="bdI"></div></div>`);
  const cells = [...$('bdG').children];
  function paint() {
    $('bdGT').textContent = bdSel ? (MADEL[bdSel] || DRAWL[bdSel]) : 'Su rango en la tabla, por grupos';
    for (const el of cells) {
      const k = +el.dataset.k, ks = M.CELLS[k].filter(x => r.per.has(x));
      el.classList.toggle('sel', bdCell === k);
      if (!ks.length) { fillCell(el, 0); el.style.opacity = w && M.CELLS[k].some(x => w[x]) ? '.45' : ''; continue; }
      el.style.opacity = '';
      if (bdSel) { const n = ks.filter(x => { const c = r.per.get(x); return c.made === bdSel || c.draws.includes(bdSel); }).length; fillCell(el, n / M.CELLS[k].length, 'var(--hl)'); continue; }
      const cnt = [0, 0, 0, 0]; for (const x of ks) cnt[r.per.get(x).bucket]++;
      let acc = 0, g = []; cnt.forEach((n, i) => { if (!n) return; const a = acc / ks.length * 100; acc += n; g.push(`${BUCK[i][2]} ${a}% ${acc / ks.length * 100}%`); });
      el.classList.add('on'); el.style.background = `linear-gradient(90deg,${g.join(',')})`;
    }
    if (bdCell == null) { $('bdI').innerHTML = '<span class="mute">Toca una mano de la tabla para ver cada combo y qué tiene.</span>'; return; }
    const ks = M.CELLS[bdCell].filter(x => w[x]);
    if (!ks.length) { $('bdI').innerHTML = `<b>${M.cellName(bdCell)}</b> no está en su rango.`; return; }
    $('bdI').innerHTML = `<b>${M.cellName(bdCell)}</b><div class="rows">${ks.map(x => { const [a, c] = M.COMBOS[x], cl = r.per.get(x); return `<div class="row" style="cursor:default;grid-template-columns:auto 1fr"><span class="hand" style="display:flex;gap:2px">${pcH(a, 'xs')}${pcH(c, 'xs')}</span><span>${cl ? MADEL[cl.made] + (cl.draws.length ? ' · ' + cl.draws.map(d => DRAWL[d].split(' (')[0]).join(' · ') : '') : '<span class="mute">Imposible: una de sus cartas ya se ve</span>'}</span></div>`; }).join('')}</div>`;
  }
  paint();
  $('bdRows').onclick = e => { const b2 = e.target.closest('[data-cat]'); if (!b2) return; bdSel = bdSel === b2.dataset.cat ? null : b2.dataset.cat; $('bdRows').querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', x.dataset.cat === bdSel)); paint(); };
  $('bdG').onclick = e => { const el = e.target.closest('.c'); if (!el) return; bdCell = bdCell === +el.dataset.k ? null : +el.dataset.k; paint(); };
}

// ----- Outs -----
function outOuts() {
  const bd = S.board;
  if (!hasHand(S.hero)) return note('Elige <b>tus 2 cartas</b>: los outs son de una mano concreta.');
  if (bd.length !== 3 && bd.length !== 4) return note('Los outs se cuentan en el <b>flop</b> o en el <b>turn</b>: pon 3 o 4 cartas en el board.');
  const hero = S.hero.cards, V = S.vill.mode === 'hand' ? (hasHand(S.vill) ? listOf(S.vill, M.deadOf(bd.concat(hero))) : []) : listOf(S.vill, M.deadOf(bd.concat(hero)));
  const U = 52 - 2 - bd.length;
  out(`<div class="card2"><div class="prog"><span id="oP" style="width:0"></span></div><div id="oR"><p class="mute">Probando cada carta que puede salir…</p></div></div><div class="card2" id="oD" hidden></div><div class="card2" id="oX" hidden></div>`);
  const job = M.outsJob(hero, V, bd);
  const nowCat = M.evalN(Int32Array.from(hero.concat(bd)), 2 + bd.length) >> 20;
  loop(job, bd.length === 3 ? 3 : 47, (st, done) => {
    if (!$('oR')) return;
    $('oP').style.width = st.res.size / st.cards.length * 100 + '%';
    if (!done) return;
    const res = st.res, rival = st.mode === 'rival';
    const good = [], bad = [], dirty = [];
    for (const c of st.cards) { const x = res.get(c); if (x.eq >= .5) good.push(c); else bad.push(c); if (rival && x.makes > nowCat && x.makes >= 2 && x.eq < .5) dirty.push(c); }
    const behind = rival && st.eqNow < .5, N = rival ? (behind ? good.length : bad.length) : good.length;
    let head;
    if (!rival) head = `<div class="big">${good.length}<small>cartas te mejoran</small></div><p class="say">No elegiste rival, así que cuento las cartas que suben tu mano a doble pareja o más. Para saber si te ponen <b>por delante</b>, elige su mano o su rango.</p>`;
    else if (behind) head = `<div class="big">${good.length}<small>outs</small></div><p class="say">Vas <b>por detrás</b> (${pct(st.eqNow)} de equidad). <b>${good.length} de las ${U} cartas</b> que puede salir te ponen por delante.</p>`;
    else head = `<div class="big">${bad.length}<small>cartas peligrosas</small></div><p class="say">Vas <b>por delante</b> (${pct(st.eqNow)} de equidad). <b>${bad.length} de las ${U} cartas</b> le dan la vuelta al rival: esos son <b>sus</b> outs.</p>`;
    const grp = {}; for (const c of (behind || !rival ? good : [])) { const k = M.CATS[res.get(c).makes]; grp[k] = (grp[k] || 0) + 1; }
    const grpTxt = Object.entries(grp).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: <b>${n}</b>`).join(' · ');
    let deck = '';
    const dead = M.deadOf(hero.concat(bd));
    for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = r * 4 + s, x = res.get(c); deck += `<button class="dk s${s}${dead[c] ? '' : x.eq >= .5 ? ' g' : rival ? ' r' : ' dim'}" data-c="${c}" ${dead[c] ? 'disabled' : ''} aria-label="${cname(c)}">${RK(M.RANKS[r])}<i>${M.SYM[s]}</i></button>`; }
    $('oR').innerHTML = `${head}${grpTxt ? `<p class="say">${grpTxt}</p>` : ''}<div class="deck" id="oDeck">${deck}</div>
      <p class="mute">${rival ? 'Verde: después de esa carta vas por delante. Rojo: vas por detrás.' : 'Verde: te mejora.'} Toca una carta para ver el detalle.</p><div class="say" id="oC"></div>`;
    $('oDeck').onclick = e => { const b = e.target.closest('[data-c]'); if (!b || b.disabled) return; const c = +b.dataset.c, x = res.get(c); $('oC').innerHTML = `${pcH(c, 'sm')} Con esa carta tienes <b>${M.CATS[x.makes].toLowerCase()}</b>${rival ? ` y tu equidad pasa a <b>${pct(x.eq)}</b>` : ''}.`; };
    if (dirty.length) { $('oD').hidden = false; $('oD').innerHTML = `<h3>Outs sucios: ${dirty.length}</h3><p class="say">Estas cartas te mejoran, pero <b>no te ponen por delante</b>: también ayudan al rival o él ya tiene algo mejor. No las cuentes como outs.</p><div class="combos">${dirty.map(c => pcH(c, 'sm')).join('')}</div>`; }
    const one = M.hitOne(N, U), two = M.hitTwo(N, U);
    $('oX').hidden = false;
    $('oX').innerHTML = `<h3>Regla del 2 y del 4 con ${N} outs</h3><table class="tbl"><tr><th></th><th>Cálculo rápido</th><th>Real</th></tr>
      <tr><td>La próxima carta</td><td>${N} × 2 = ${M.rule(N, false)} %</td><td>${pct(one)}</td></tr>
      ${bd.length === 3 ? `<tr><td>Hasta el river (si vas all-in)</td><td>${N} × 4${N > 8 ? ` − ${N - 8}` : ''} = ${M.rule(N, true)} %</td><td>${pct(two)}</td></tr>` : ''}</table>
      <p class="mute">El "real" es ${N} de ${U} cartas que no ves. ${N > 8 && bd.length === 3 ? 'Con más de 8 outs, al × 4 réstale (outs − 8) para no pasarte.' : ''}</p>
      ${!rival || behind ? `<button class="btn" id="oEV">Usar estos ${N} outs en Bote y EV</button>` : `<p class="mute">Vas por delante: estos ${N} son los outs del rival. Para decidir si pagas, usa tu equidad.</p><button class="btn" id="oEQ">Usar mi equidad (${pct(st.eqNow, 0)}) en Bote y EV</button>`}`;
    if ($('oEV')) $('oEV').onclick = () => { Object.assign(S, { eqPick: 'outs', outsN: N, outsU: U, outsTwo: false, tool: 'ev' }); save(); renderAn(); };
    if ($('oEQ')) $('oEQ').onclick = () => { LAST = { eq: st.eqNow, desc: hero.map(cname).join(' ') + ' en ' + bd.map(cname).join(' ') }; Object.assign(S, { eqPick: 'calc', tool: 'ev' }); save(); renderAn(); };
  });
}

// ----- Combos y bloqueadores -----
function comboStory(cell, dead) {
  const nm = M.cellName(cell), r1 = nm[0], r2 = nm[1];
  const left = r => 4 - [0, 1, 2, 3].filter(s => dead[M.RANKS.indexOf(r) * 4 + s]).length;
  if (r1 === r2) { const n = left(r1); return `Quedan <b>${n} ${PLURAL[r1]}</b> sin ver: ${n} × ${Math.max(n - 1, 0)} ÷ 2 = <b>${n * (n - 1) / 2}</b> combos de ${r1}${r1}.`; }
  const a = left(r1), b = left(r2);
  let s = 0; for (let x = 0; x < 4; x++) if (!dead[M.RANKS.indexOf(r1) * 4 + x] && !dead[M.RANKS.indexOf(r2) * 4 + x]) s++;
  return `Quedan <b>${a} ${PLURAL[r1]}</b> y <b>${b} ${PLURAL[r2]}</b>: ${a} × ${b} = <b>${a * b}</b> combos de ${r1}${r2} en total (<b>${s}</b> suited + <b>${a * b - s}</b> offsuit).`;
}
function outCb() {
  const bd = S.board, hero = hasHand(S.hero) ? S.hero.cards : [], seen = hero.concat(bd), dead = M.deadOf(seen), cell = S.cell;
  const ks = M.CELLS[cell], live = ks.filter(k => { const [a, b] = M.COMBOS[k]; return !dead[a] && !dead[b]; });
  const vw = weightsOf(S.vill), inR = ks.some(k => vw[k]);
  const why = k => { const [a, b] = M.COMBOS[k]; const c = [a, b].find(x => dead[x]); return c == null ? '' : hero.includes(c) ? 'tu mano' : 'el board'; };
  const tot = M.countRange(vw), liveR = M.liveCombos(vw, dead).length;
  let blk = '';
  if (bd.length >= 3 && hero.length) {
    const a = M.boardBreakdown(vw, bd, []), b = M.boardBreakdown(vw, bd, hero), rows = [];
    for (const [k, l] of M.MADE.concat(M.DRAWS)) { const x = (a.made[k] ?? a.draws[k]) || 0, y = (b.made[k] ?? b.draws[k]) || 0; if (x - y > 0) rows.push(`<tr><td>${l}</td><td>${x}</td><td>${y}</td><td>−${x - y}</td></tr>`); }
    blk = `<div class="card2"><h3>Lo que tus cartas le quitan</h3>${rows.length ? `<table class="tbl"><tr><th>Su mano</th><th>Sin tus cartas</th><th>Con ellas</th><th></th></tr>${rows.join('')}</table>
      <p class="mute">Si tus cartas le quitan manos fuertes (sets, colores, top pair), tu farol es más creíble y su apuesta tiene menos valor detrás.</p>` : '<p class="say">Tus cartas no le quitan nada importante en este board.</p>'}</div>`;
  }
  out(`<div class="card2"><h3>${M.cellName(cell)}</h3><div class="big">${live.length}<small>de ${ks.length} combos posibles</small></div>
      <div class="combos">${ks.map(k => { const [a, b] = M.COMBOS[k]; return `<span class="cmb${live.includes(k) ? '' : ' x'}${live.includes(k) && vw[k] ? ' vill' : ''}" title="${why(k) ? 'Lo quita ' + why(k) : ''}">${pcH(a, 'xs')}${pcH(b, 'xs')}</span>`; }).join('')}</div>
      <p class="say">${comboStory(cell, dead)}</p>
      <p class="mute">${seen.length ? `Ves: ${seen.map(cname).join(' ')}. Los combos tachados son imposibles porque una de sus cartas ya está en tu mano o en el board.` : 'Sin cartas vistas: par 6, suited 4, offsuit 12. Pon cartas en tu mano o en el board para ver cómo bajan.'} ${inR ? 'Con borde verde: combos que están en el rango del rival.' : 'Esta mano no está en el rango del rival elegido.'}</p></div>
    <div class="card2"><h3>Elige otra mano</h3><p class="mute">La parte coloreada de cada celda son los combos que siguen siendo posibles. Verde claro: la mano está en el rango del rival.</p>${gridHTML('cbG', 'bd-grid')}</div>
    <div class="card2"><h3>Rango del rival</h3><p class="say"><b>${esc(S.vill.label || 'Rango')}</b>: ${tot} combos → <b>${liveR}</b> con lo que ves (−${tot - liveR}).</p></div>${blk}`);
  for (const el of $('cbG').children) {
    const k = +el.dataset.k, all = M.CELLS[k], n = all.filter(x => { const [a, b] = M.COMBOS[x]; return !dead[a] && !dead[b]; }).length;
    el.classList.toggle('sel', k === cell); fillCell(el, n / all.length, vw && all.some(x => vw[x]) ? 'var(--hl)' : '#2f6b55');
  }
  $('cbG').onclick = e => { const el = e.target.closest('.c'); if (!el) return; S.cell = +el.dataset.k; save(); outCb(); };
}

// ----- Bote y EV -----
const SIZES = [['¼', .25], ['⅓', 1 / 3], ['½', .5], ['⅔', 2 / 3], ['¾', .75], ['Bote', 1], ['2×', 2]];
const QUICK = [['Color', 9], ['Escalera abierta', 8], ['Gutshot', 4], ['Color + escalera', 15], ['Dos overcards', 6]];
function eqNow() {
  if (S.eqPick === 'calc' && LAST) return LAST.eq;
  if (S.eqPick === 'outs') return S.outsTwo ? M.hitTwo(S.outsN, 47) : M.hitOne(S.outsN, S.outsU || 47);
  return S.man / 100;
}
function outEv() {
  const sz = k => `<div class="chips sm" data-sz="${k}">${SIZES.map(([l, f]) => `<button data-f="${f}">${l}</button>`).join('')}</div>`;
  out(`<div class="card2" id="evCall"><h3>¿Pago la apuesta?</h3>
      <div class="fld"><label>Bote antes de la apuesta<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="pot" value="${S.pot}"></label><label>Apuesta del rival<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="bet" value="${S.bet}"></label></div>
      <div class="mute">Tamaño rápido de la apuesta (fracción del bote):</div>${sz('bet')}
      <div class="mute">Tu equidad sale de:</div>
      <div class="chips sm" id="evPick">${LAST ? `<button data-p="calc">Lo calculado: ${pct(LAST.eq, 0)}</button>` : ''}<button data-p="outs">Mis outs</button><button data-p="man">A mano</button></div>
      <div id="evSrc"></div><div id="evRes" style="display:grid;gap:8px"></div></div>
    <div class="card2" id="evBl"><h3>¿Cuánto tiene que foldear mi farol?</h3>
      <div class="fld"><label>Bote<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="bpot" value="${S.bpot}"></label><label>Tu apuesta<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="bbet" value="${S.bbet}"></label></div>
      ${sz('bbet')}<div id="blRes" style="display:grid;gap:8px"></div></div>
    <div class="card2"><h3>Semifarol: apostar con proyecto</h3><p class="mute">Usa el bote y la apuesta de arriba. Suponemos que si te paga se ve el showdown sin más apuestas.</p>
      <div class="fld" style="flex-wrap:nowrap"><label style="min-width:150px">El rival foldea <b id="lF">${S.fold} %</b></label><input type="range" min="0" max="100" data-k="fold" value="${S.fold}" aria-label="Porcentaje de fold"></div>
      <div class="fld" style="flex-wrap:nowrap"><label style="min-width:150px">Tu equidad si paga <b id="lS">${S.sdeq} %</b></label><input type="range" min="0" max="100" data-k="sdeq" value="${S.sdeq}" aria-label="Equidad si paga"></div>
      <div id="sbRes" style="display:grid;gap:8px"></div></div>
    <div class="card2"><h3>SPR: ¿para cuánto vale mi mano?</h3>
      <div class="fld"><label>Stack efectivo<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="stack" value="${S.stack}"></label><label>Bote en el flop<br><input class="inp n" type="number" inputmode="decimal" min="0" data-k="spot" value="${S.spot}"></label></div><div id="spRes"></div></div>
    <div class="card2"><h3>Chuleta de tamaños</h3><table class="tbl"><tr><th>Apuesta</th><th>Para pagar necesitas</th><th>Tu farol necesita fold</th><th>Defensa mínima (MDF)</th><th>Faroles en el river</th></tr>
      ${SIZES.map(([l, f]) => `<tr><td>${l === 'Bote' ? 'Bote' : l + ' bote'}</td><td>${pct(M.potOdds(1, f), 0)}</td><td>${pct(M.foldNeeded(1, f), 0)}</td><td>${pct(M.mdf(1, f), 0)}</td><td>${pct(M.bluffShare(1, f), 0)}</td></tr>`).join('')}</table>
      <p class="mute">Apréndete la fila de ½ bote: 25 %, 33 %, 67 % y 25 %. Es el tamaño más común.</p></div>`);
  const root = $('anOut');
  root.oninput = e => { const k = e.target.dataset.k; if (!k) return; S[k] = Math.max(0, +e.target.value || 0); save(); upd(); };
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const box = b.parentElement;
    if (box.dataset.sz) { const k = box.dataset.sz, base = k === 'bet' ? S.pot : S.bpot; S[k] = Math.round(base * +b.dataset.f); root.querySelector(`[data-k="${k}"]`).value = S[k]; }
    else if (b.dataset.p) S.eqPick = b.dataset.p;
    else if (b.dataset.q) { S.eqPick = 'outs'; S.outsN = +b.dataset.q; S.outsU = 47; }
    else if (b.dataset.two) S.outsTwo = b.dataset.two === '1';
    else return;
    save(); upd();
  };
  function upd() {
    if (S.eqPick === 'calc' && !LAST) S.eqPick = 'man';
    $('evPick').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === S.eqPick));
    const src = $('evSrc');
    if (S.eqPick === 'outs') {
      if (!src.querySelector('[data-k="outsN"]')) src.innerHTML = `<div class="fld"><label>Outs<br><input class="inp n" type="number" inputmode="numeric" min="0" max="25" data-k="outsN" value="${S.outsN}"></label><div class="chips sm" id="evTwo"><button data-two="0">Una carta</button><button data-two="1">Hasta el river (all-in en el flop)</button></div></div><div class="chips sm">${QUICK.map(([l, n]) => `<button data-q="${n}">${l} · ${n}</button>`).join('')}</div>`;
      else src.querySelector('[data-k="outsN"]').value = S.outsN;
      src.querySelectorAll('[data-two]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.two === '1') === !!S.outsTwo));
    } else if (S.eqPick === 'man') { if (!src.querySelector('[data-k="man"]')) src.innerHTML = `<div class="fld" style="flex-wrap:nowrap"><label style="min-width:110px">Equidad <b id="lM"></b></label><input type="range" min="0" max="100" data-k="man" value="${S.man}" aria-label="Tu equidad"></div>`; $('lM').textContent = S.man + ' %'; }
    else src.innerHTML = `<p class="mute">Equidad de ${esc(LAST.desc)} contra el rival elegido en Equidad.</p>`;
    const P = S.pot, B = S.bet, e = eqNow(), need = B ? M.potOdds(P, B) : 0, ev = M.callEV(e, P, B);
    let h = `<div class="gauge"><span class="have" style="width:${e * 100}%"></span><span class="need" style="left:${need * 100}%" data-l="necesitas ${pct(need, 0)}"></span></div>
      <div class="verdict ${ev >= 0 ? 'ok' : 'bad'}">${B ? (ev >= 0 ? 'Paga' : 'Foldea') : '—'} <span style="font-size:18px">${B ? `(${ev >= 0 ? '+' : '−'}${nf(Math.abs(ev))} fichas de media)` : ''}</span></div>
      <p class="say">Pagas <b>${num(B)}</b> para llevarte un bote de <b>${num(P + 2 * B)}</b> (${num(P)} + ${num(B)} de él + ${num(B)} tuyos). Necesitas ganar <b>${pct(need, 0)}</b> de las veces: ${num(B)} ÷ ${num(P + 2 * B)}. Tienes <b>${pct(e)}</b>${S.eqPick === 'outs' ? ` (${S.outsN} outs${S.outsTwo ? ', dos cartas' : ', una carta'}; regla rápida: ${S.outsN} × ${S.outsTwo ? 4 : 2} ≈ ${M.rule(S.outsN, S.outsTwo)} %)` : ''}.</p>
      <p class="mute">EV = ${pct(e, 0)} × ${num(P + B)} − ${pct(1 - e, 0)} × ${num(B)} = ${ev >= 0 ? '+' : '−'}${nf(Math.abs(ev))}</p>`;
    if (ev < 0 && e > 0 && B) { const Wx = (1 - e) * B / e - (P + B); h += `<p class="say">Odds implícitas: para que pagar valga la pena tendrías que ganarle <b>${num(Wx)} fichas más</b> en las próximas calles cuando ligas.</p>`; }
    $('evRes').innerHTML = h;
    const bp = S.bpot, bb = S.bbet, fn = bb ? M.foldNeeded(bp, bb) : 0, md = M.mdf(bp, bb), bs = bb ? M.bluffShare(bp, bb) : 0;
    $('blRes').innerHTML = bb ? `<p class="say">Tu farol gana dinero si el rival foldea más del <b>${pct(fn, 0)}</b> de las veces: arriesgas ${num(bb)} para ganar ${num(bp)} → ${num(bb)} ÷ (${num(bp)} + ${num(bb)}).</p>
      <p class="say">Al revés, cuando te apuestan esto a ti: sigue (paga o sube) con al menos el <b>${pct(md, 0)}</b> de tu rango. Si foldeas más, cualquier farol suyo te gana dinero (MDF).</p>
      <p class="say">En el river, con este tamaño puedes tener <b>${pct(bs, 0)}</b> de faroles entre tus apuestas: 1 farol por cada ${nf((1 - bs) / bs)} apuestas de valor.</p>` : '<p class="mute">Pon el tamaño de tu apuesta.</p>';
    const f = S.fold / 100, se = S.sdeq / 100, evS = f * bp + (1 - f) * (se * (bp + 2 * bb) - bb), evP = f * bp - (1 - f) * bb;
    $('lF').textContent = S.fold + ' %'; $('lS').textContent = S.sdeq + ' %';
    $('sbRes').innerHTML = `<div class="verdict ${evS >= 0 ? 'ok' : 'bad'}">${evS >= 0 ? 'Apostar gana' : 'Apostar pierde'} ${nf(Math.abs(evS))} <span style="font-size:18px">fichas de media</span></div>
      <p class="mute">EV = ${pct(f, 0)} × ${num(bp)} + ${pct(1 - f, 0)} × (${pct(se, 0)} × ${num(bp + 2 * bb)} − ${num(bb)})</p>
      <p class="say">Como farol puro (sin proyecto) sería <b>${evP >= 0 ? '+' : '−'}${nf(Math.abs(evP))}</b>. La diferencia, <b>${nf(evS - evP)}</b> fichas, es lo que vale tu proyecto cuando te pagan.</p>`;
    const spr = S.spot ? S.stack / S.spot : 0;
    $('spRes').innerHTML = `<div class="big">${nf(spr)}<small>SPR</small></div><p class="say">${spr < 3 ? 'SPR bajo: con top pair buena o mejor normalmente juegas por todo el stack.' : spr <= 6 ? 'SPR medio: top pair buena vale para dos calles de apuestas. Para jugarte todo, mejor doble pareja o más.' : 'SPR alto: para jugarte todo el stack necesitas manos muy fuertes (sets, escaleras, colores). Con top pair, mantén el bote controlado.'}</p>`;
  }
  upd();
}

// ---------- Practicar: ejercicios ----------
const DKEY = 'rangosDr';
let SC = {}; try { SC = JSON.parse(localStorage.getItem(DKEY) || '{}'); } catch (e) {}
const DR = { combos: 'Combos', outs: 'Outs', odds: 'Pot odds', call: '¿Pagas?', eq: 'Equidad' };
let D = null;
function opts(ans, cands, fmt) {
  const set = new Set([ans]); for (const c of shuffle(cands.filter(x => x !== ans && x >= 0))) { if (set.size >= 4) break; set.add(c); }
  return shuffle([...set]).map(x => ({ l: fmt ? fmt(x) : String(x), ok: x === ans }));
}
const handH = cs => `<div class="hand">${cs.map(c => pcH(c, 'sm')).join('')}</div>`;
function genCombos() {
  const v = rint(3);
  if (v === 0) {
    const t = rint(4), hi = 12 - rint(5), lo = t === 0 ? hi : hi - 1 - rint(Math.min(5, hi));
    const r1 = M.RANKS[hi], r2 = M.RANKS[lo];
    const cells = t === 0 ? [M.cellOfName(r1 + r1)] : t === 1 ? [M.cellOfName(r1 + r2 + 's')] : t === 2 ? [M.cellOfName(r1 + r2 + 'o')] : [M.cellOfName(r1 + r2 + 's'), M.cellOfName(r1 + r2 + 'o')];
    const pool = []; for (const r of t === 0 ? [hi] : [hi, lo]) for (let s = 0; s < 4; s++) pool.push(r * 4 + s);
    const seen = shuffle(pool).slice(0, rint(3)); const dead = M.deadOf(seen);
    const ans = cells.reduce((a, c) => a + M.CELLS[c].filter(k => { const [x, y] = M.COMBOS[k]; return !dead[x] && !dead[y]; }).length, 0);
    const name = t === 0 ? r1 + r1 : t === 1 ? r1 + r2 + ' suited' : t === 2 ? r1 + r2 + ' offsuit' : r1 + r2 + ' (suited y offsuit)';
    const base = t === 0 ? 6 : t === 1 ? 4 : t === 2 ? 12 : 16;
    return { q: `¿Cuántos combos de <b>${name}</b> puede tener el rival?<small>${seen.length ? 'Estas cartas las ves tú (en tu mano o en el board):' : 'No ves ninguna de esas cartas.'}</small>`, vis: seen.length ? `<div>${handH(seen)}<span>cartas vistas</span></div>` : '',
      o: opts(ans, [base, base - 1, ans + 1, ans - 1, ans + 2, ans * 2, 1, 3, 4, 6, 8, 9, 12, 16]),
      exp: `${comboStory(cells[cells.length - 1], dead)}${t === 1 ? ` Suited: solo cuentan los palos en los que quedan las dos cartas → <b>${ans}</b>.` : t === 2 ? ` Offsuit: el total menos los suited → <b>${ans}</b>.` : ''} Sin cartas vistas serían ${base}.` };
  }
  if (v === 1) {
    const rs = shuffle([...Array(13).keys()]).slice(0, 3), flop = rs.map(r => r * 4 + rint(4)), holdOne = Math.random() < .5;
    let hero = []; if (holdOne) { const r = rs[rint(3)]; const s = [0, 1, 2, 3].filter(x => !flop.includes(r * 4 + x))[rint(3)]; hero = [r * 4 + s]; }
    const ans = rs.reduce((a, r) => { const left = 3 - (hero.length && hero[0] >> 2 === r ? 1 : 0); return a + left * (left - 1) / 2; }, 0);
    return { q: `¿Cuántos combos de <b>set</b> puede tener el rival en este flop?${hero.length ? '<small>Tú tienes una de esas cartas.</small>' : ''}`, vis: `<div>${handH(flop)}<span>flop</span></div>${hero.length ? `<div>${handH(hero)}<span>tu carta</span></div>` : ''}`,
      o: opts(ans, [9, 7, 6, 3, 12, 18, 5, 4, 8]),
      exp: `Por cada carta del board quedan 3 iguales en la baraja → 3 × 2 ÷ 2 = 3 combos de set por carta. ${hero.length ? `Como tienes un ${RK(M.RANKS[hero[0] >> 2])}, de ese solo queda 1 combo (2 × 1 ÷ 2). ` : ''}Total: <b>${ans}</b>.` };
  }
  const rs = shuffle([...Array(13).keys()]).slice(0, 3).sort((a, b) => b - a), flop = rs.map(r => r * 4 + rint(4)), holdOne = Math.random() < .5;
  let hero = []; if (holdOne) { const s = [0, 1, 2, 3].filter(x => x !== (flop[0] & 3))[rint(3)]; hero = [rs[0] * 4 + s]; }
  const a = 3 - hero.length, ans = a * 3;
  const n1 = RK(M.RANKS[rs[0]]), n2 = RK(M.RANKS[rs[1]]);
  return { q: `¿Cuántos combos de <b>doble pareja ${n1}-${n2}</b> (las dos cartas más altas) puede tener el rival?${hero.length ? `<small>Tú tienes un ${n1}.</small>` : ''}`, vis: `<div>${handH(flop)}<span>flop</span></div>${hero.length ? `<div>${handH(hero)}<span>tu carta</span></div>` : ''}`,
    o: opts(ans, [9, 6, 4, 3, 12, 16, 8]), exp: `Quedan ${a} ${PLURAL[M.RANKS[rs[0]]]} y 3 ${PLURAL[M.RANKS[rs[1]]]} (uno de cada uno está en el board): ${a} × 3 = <b>${ans}</b> combos de ${M.RANKS[rs[0]]}${M.RANKS[rs[1]]}.` };
}
function drawOuts(hero, bd) {
  const dead = M.deadOf(hero.concat(bd)), fl = [], st = [];
  for (let c = 0; c < 52; c++) {
    if (dead[c]) continue;
    const all = hero.concat(bd, [c]), cat = M.evalN(Int32Array.from(all), all.length) >> 20;
    const bonly = bd.length + 1 >= 5 ? M.evalN(Int32Array.from(bd.concat([c])), bd.length + 1) >> 20 : -1;
    if (cat >= 4 && cat > bonly) (cat === 5 || cat === 8 ? fl : st).push(c);
  }
  return { fl, st };
}
function genOuts() {
  for (let g = 0; g < 4000; g++) {
    const d = shuffle([...Array(52).keys()]), hero = d.slice(0, 2), bd = d.slice(2, 2 + (Math.random() < .65 ? 3 : 4));
    const now = M.evalN(Int32Array.from(hero.concat(bd)), 2 + bd.length) >> 20; if (now >= 2) continue;
    const { fl, st } = drawOuts(hero, bd), N = fl.length + st.length; if (N < 4) continue;
    const U = 50 - bd.length;
    return { q: `¿Cuántos <b>outs</b> tienes para ligar escalera o color?<small>Cuenta solo las cartas que te dan escalera o color.</small>`, vis: `<div>${handH(hero)}<span>tu mano</span></div><div>${handH(bd)}<span>${bd.length === 3 ? 'flop' : 'turn'}</span></div>`,
      o: opts(N, [N - 1, N + 1, N - 2, N + 2, N + 3, 4, 8, 9, 12, 15]),
      exp: `${fl.length ? `Color: <b>${fl.length}</b> (${fl.map(cname).join(' ')}). ` : ''}${st.length ? `Escalera: <b>${st.length}</b> (${st.map(cname).join(' ')}). ` : ''}Total <b>${N}</b>. Regla rápida: próxima carta ${N} × 2 ≈ ${N * 2} % (real ${pct(M.hitOne(N, U))})${bd.length === 3 ? `; hasta el river ${N} × 4${N > 8 ? ' − ' + (N - 8) : ''} ≈ ${M.rule(N, true)} % (real ${pct(M.hitTwo(N, U))})` : ''}.` };
  }
}
const POTS = [60, 120, 180, 240, 300];
function genOdds(vf) {
  const v = vf ?? rint(3), P = POTS[rint(5)], [lab, f] = SIZES[rint(SIZES.length)], B = Math.round(P * f), r = x => Math.round(x * 100);
  if (v === 0) { const ans = r(M.potOdds(P, B)); return { q: `Bote <b>${P}</b>. El rival apuesta <b>${B}</b> (${lab === 'Bote' ? 'bote' : lab + ' de bote'}). ¿Qué equidad necesitas para pagar?`, vis: '', o: opts(ans, [r(B / P), r(B / (P + B)), ans + 5, ans - 5, ans + 10, 17, 20, 25, 29, 33, 40]).map(x => ({ ...x, l: x.l + ' %' })), exp: `Pagas ${B} para un bote final de ${P + 2 * B} (${P} + ${B} + ${B}): ${B} ÷ ${P + 2 * B} = <b>${ans} %</b>. Atajo: ½ bote → 25 %, bote → 33 %.` }; }
  if (v === 1) { const ans = r(M.foldNeeded(P, B)); return { q: `Bote <b>${P}</b>. Apuestas <b>${B}</b> de farol. ¿Qué % de las veces tiene que foldear el rival para que ganes?`, vis: '', o: opts(ans, [r(M.potOdds(P, B)), r(M.mdf(P, B)), ans + 10, ans - 10, 25, 33, 40, 50, 67]).map(x => ({ ...x, l: x.l + ' %' })), exp: `Arriesgas ${B} para ganar ${P}: ${B} ÷ (${P} + ${B}) = <b>${ans} %</b>. Atajo: ½ bote → 33 %, bote → 50 %.` }; }
  const ans = r(M.mdf(P, B)); return { q: `Bote <b>${P}</b>. Te apuestan <b>${B}</b>. ¿Con qué % mínimo de tu rango debes seguir para que no te puedan farolear con cualquier cosa (MDF)?`, vis: '', o: opts(ans, [r(M.foldNeeded(P, B)), r(M.potOdds(P, B)), ans + 10, ans - 10, 50, 60, 67, 75]).map(x => ({ ...x, l: x.l + ' %' })), exp: `MDF = bote ÷ (bote + apuesta) = ${P} ÷ ${P + B} = <b>${ans} %</b>. Contra ½ bote defiendes el 67 %; contra bote, el 50 %.` };
}
const DRAWS_Q = [['proyecto de color', 9], ['proyecto de escalera abierta', 8], ['gutshot', 4], ['color + escalera abierta', 15], ['dos overcards', 6], ['color + una overcard', 12]];
function genCall() {
  for (let g = 0; g < 200; g++) {
    const [dn, o] = DRAWS_Q[rint(DRAWS_Q.length)], two = Math.random() < .3, P = POTS[rint(5)], [lab, f] = SIZES[1 + rint(SIZES.length - 1)], B = Math.round(P * f);
    const e = two ? M.hitTwo(o, 47) : M.hitOne(o, 46), need = M.potOdds(P, B); if (Math.abs(e - need) < .025) continue;
    const ok = e > need, ev = M.callEV(e, P, B);
    return { q: `${two ? 'Flop: el rival va <b>all-in</b>' : 'Turn: el rival apuesta'} <b>${B}</b> en un bote de <b>${P}</b>. Tienes <b>${dn}</b> (${o} outs). ¿Pagas?<small>Sin contar odds implícitas${two ? '' : ': queda una carta'}.</small>`, vis: '',
      o: shuffle([{ l: 'Pagar', ok }, { l: 'Foldear', ok: !ok }]),
      exp: `Necesitas ${B} ÷ ${P + 2 * B} = <b>${pct(need, 0)}</b>. Con ${o} outs ${two ? `y dos cartas: ${o} × 4${o > 8 ? ' − ' + (o - 8) : ''} ≈ ${M.rule(o, true)} %` : `y una carta: ${o} × 2 ≈ ${o * 2} %`} (real ${pct(e)}). ${ok ? 'Tienes más de lo que necesitas → <b>paga</b>' : 'Tienes menos de lo que necesitas → <b>foldea</b>'} (EV del call ${ev >= 0 ? '+' : '−'}${nf(Math.abs(ev))}).${!ok && !two ? ` Solo valdría la pena si cuando ligas le ganas ${num((1 - e) * B / e - (P + B))} fichas más (odds implícitas).` : ''}` };
  }
}
function genEq() {
  const top = M.ORDER.slice(0, 110);
  for (let g = 0; g < 100; g++) {
    const pick = () => { const h = top[rint(top.length)], ks = M.CELLS[M.cellOfName(h)]; return M.COMBOS[ks[rint(ks.length)]]; };
    const h = pick(), v = pick(); if (new Set([...h, ...v]).size < 4) continue;
    const st = M.runSync(M.equityJob([M.CIDX[h[0] * 52 + h[1]]], [M.CIDX[v[0] * 52 + v[1]]], [], { exactLimit: 0, samples: 20000 })), e = (st.win + st.tie / 2) / st.n;
    const c5 = Math.round(e * 20) * 5; if (c5 < 10 || c5 > 90) continue;
    const [name, rule] = matchup(h, v);
    return { q: `¿Qué equidad tiene <b>tu mano</b> contra la del rival antes del flop?`, vis: `<div>${handH(h)}<span>tú</span></div><div><b style="font:700 20px 'Barlow Condensed'">contra</b></div><div>${handH(v)}<span>rival</span></div>`,
      o: opts(c5, [c5 - 20, c5 - 10, c5 + 10, c5 + 20, c5 - 15, c5 + 15].filter(x => x >= 5 && x <= 95)).map(x => ({ ...x, l: '≈ ' + x.l + ' %' })),
      exp: `<b>${name}.</b> ${rule} Esta mano tiene <b>${pct(e)}</b>.` };
  }
}
const GEN = { combos: genCombos, outs: genOuts, odds: genOdds, call: genCall, eq: genEq };
function buildDrillBar() {
  $('drBar').innerHTML = `<button data-d="rangos">Rangos</button>${Object.entries(DR).map(([k, l]) => `<button data-d="${k}">${l}</button>`).join('')}`;
  $('drBar').onclick = e => { const d = e.target.dataset.d; if (!d) return; drill = d; try { localStorage.setItem('rangosDrill', d); } catch (x) {} go('practicar'); };
}
function newDrill() {
  D = null; for (let i = 0; i < 5 && !D; i++) D = GEN[drill]();
  D.done = false;
  const s = SC[drill] || { ok: 0, tot: 0, streak: 0, best: 0 };
  $('vDr').innerHTML = `<div class="dr"><div class="dr-q">${D.q}</div>${D.vis ? `<div class="dr-c">${D.vis}</div>` : ''}
    <div class="answers" id="drA">${D.o.map((o, i) => `<button data-i="${i}">${o.l}</button>`).join('')}</div><div id="drF" style="width:100%"></div>
    <div class="score"><div><b>${s.ok}</b>aciertos</div><div><b>${s.tot}</b>jugadas</div><div><b>${s.streak}</b>racha</div><div><b>${s.best}</b>mejor racha</div></div></div>`;
  $('drA').onclick = e => {
    const b = e.target.closest('button'); if (!b || D.done) return; D.done = true;
    const o = D.o[+b.dataset.i], s = SC[drill] = SC[drill] || { ok: 0, tot: 0, streak: 0, best: 0 };
    s.tot++; if (o.ok) { s.ok++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
    try { localStorage.setItem(DKEY, JSON.stringify(SC)); } catch (x) {}
    [...$('drA').children].forEach((x, i) => { if (D.o[i].ok) x.classList.add('okb'); else if (x === b) x.classList.add('badb'); });
    $('drF').innerHTML = `<div class="dr-fb"><div class="h ${o.ok ? 'ok' : 'bad'}">${o.ok ? 'Correcto' : 'No era esa'}</div><div>${D.exp}</div><div><button class="btn pri" id="drN">Siguiente</button></div></div>`;
    $('drN').onclick = newDrill; $('drN').focus({ preventScroll: true });
    const sc = $('vDr').querySelector('.score').children; sc[0].firstChild.textContent = s.ok; sc[1].firstChild.textContent = s.tot; sc[2].firstChild.textContent = s.streak; sc[3].firstChild.textContent = s.best;
  };
}

// ---------- Aprender ----------
const tb = (head, rows) => `<table class="tbl"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const LESSONS = [
  { t: 'Contar combos', s: 'Cada mano se puede recibir de un número fijo de formas.', b: () => `<p>Un <b>combo</b> es una forma concreta de tener una mano. Hay 4 ases, así que AA se puede tener de 6 formas: A♠A♥, A♠A♦, A♠A♣, A♥A♦, A♥A♣ y A♦A♣.</p>
      ${tb(['Mano', 'Combos'], [['Par (AA, 77…)', '6'], ['Suited (AKs)', '4'], ['Offsuit (AKo)', '12'], ['AK en total', '16'], ['Todas las manos', '1.326']])}
      <div class="box trick"><b class="k">Truco:</b> en manos con dos cartas distintas, multiplica las que quedan: AK = 4 ases × 4 reyes = 16. En pares: n × (n − 1) ÷ 2 → 4 × 3 ÷ 2 = 6.</div>
      <p>¿Para qué sirve? Para saber si el rival tiene más manos de valor o más faroles. AA + KK son 12 combos; AK solo, 16. Hay más AK que pares altos.</p>`,
    try: () => setEx({ h: null, b: '', cell: 'AKo' }, 'cb'), dr: 'combos' },
  { t: 'Bloqueadores', s: 'Lo que tú ves, el rival no lo puede tener.', b: () => `<p>Cada carta de tu mano o del board le quita combos al rival.</p>
      ${tb(['Tú ves', 'AA', 'AK'], [['Nada', '6', '16'], ['Un as', '3', '12'], ['Un as y un rey', '3', '9'], ['Dos ases', '1', '8']])}
      <div class="box trick"><b class="k">Truco:</b> un par pierde la mitad con una carta vista (6 → 3) y casi todo con dos (6 → 1).</div>
      <p>Uso de profesional: farolea cuando tus cartas bloquean sus manos fuertes. Con el A♥ en un board de tres corazones, el rival no puede tener el color al as.</p>`,
    try: () => setEx({ h: 'AhTc', b: 'Kh9h4h2c', cell: 'AKs', v: () => openOf('BTN') }, 'cb'), dr: 'combos' },
  { t: 'Su rango contra el board', s: 'No juegas contra una mano: juegas contra todas las que podría tener.', b: () => `<p>Piensa en el rival como una tabla de manos. Cuando sale el flop, esa tabla se reparte en 4 grupos:</p>
      <div class="box">${BUCK.map(([n, d, c]) => `<div><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-right:6px"></i><b>${n}</b>: ${d}</div>`).join('')}</div>
      <p>Un board seco como K♠7♦2♣ le pega poco a casi todos: la mayor parte del rango queda en aire. Uno conectado como 9♥8♥7♠ le da pareja o proyecto a muchísimas manos.</p>
      <div class="box trick"><b class="k">Truco:</b> sets: por cada carta distinta del board hay 3 combos (quedan 3 cartas iguales → 3 × 2 ÷ 2). En K-7-2 hay 9 combos de set.</div>`,
    try: () => setEx({ v: () => openOf('BTN'), b: 'Ks7d2c', h: null }, 'bd') },
  { t: 'Ventaja de rango', s: 'Quien tiene más manos fuertes en el board puede apostar más.', b: () => `<p>Compara tu rango con el suyo en el mismo board. El que abre desde UTG tiene muchos AA, KK y AK: en A♠K♦5♣ la ventaja es suya. El que paga desde la BB tiene más manos bajas y conectadas: en 7♠6♦5♣ la ventaja es de la BB.</p>
      <div class="box trick"><b class="k">Truco:</b> si tienes ventaja de rango, apuesta a menudo y pequeño. Si además tienes más manos máximas (sets, escaleras), puedes apostar grande.</div>`,
    try: () => setEx({ h: () => openOf('UTG'), v: () => bbCall(), b: '7s6d5c' }, 'bd') },
  { t: 'Equidad', s: 'Tu parte del bote si se ven todas las cartas.', b: () => `<p>Si tienes 60 % de equidad, de cada 100 veces que se juega hasta el river ganas 60 (los empates cuentan la mitad).</p>
      ${tb(['Enfrentamiento', 'Equidad'], [['Par mayor contra par menor (KK vs 77)', '80 / 20'], ['Par contra dos cartas mayores (JJ vs AK)', '57 / 43'], ['Par contra dos menores (99 vs 75)', '84 / 16'], ['Par contra una mayor y una menor (88 vs A5)', '69 / 31'], ['Mano dominada (AK vs AQ)', '74 / 26'], ['Dos altas contra dos bajas (AK vs 87)', '62 / 38'], ['AA contra conectores suited (AA vs 87s)', '77 / 23']])}
      <div class="box trick"><b class="k">Truco:</b> memoriza tres números: <b>80</b> (par contra par), <b>55</b> (par contra dos altas: moneda al aire) y <b>70</b> (mano dominada).</div>`,
    try: () => setEx({ h: 'JsJh', v: 'AdKc', b: '' }, 'eq'), dr: 'eq' },
  { t: 'Outs', s: 'Las cartas que te ponen por delante.', b: () => `${tb(['Tienes', 'Outs'], [['Proyecto de color', '9'], ['Proyecto de escalera abierta', '8'], ['Gutshot (escalera por dentro)', '4'], ['Color + escalera abierta', '15'], ['Dos overcards', '6'], ['Par → trío o doble pareja', '5'], ['Set → full o póker (en el flop)', '7']])}
      <p>Cuidado con los <b>outs sucios</b>: cartas que te mejoran pero le dan algo mejor al rival. Si tienes proyecto de color y el rival tiene set, las cartas que emparejan el board le dan full.</p>
      <div class="box trick"><b class="k">Truco:</b> color: 13 cartas del palo − las 4 que ves = 9. Escalera abierta: 4 cartas por cada punta = 8.</div>`,
    try: () => setEx({ h: 'AhQh', v: '7s7d', b: 'Kh7h2c' }, 'outs'), dr: 'outs' },
  { t: 'Regla del 2 y del 4', s: 'Outs × 2 = % para la próxima carta. Outs × 4 = % hasta el river.', b: () => `<p>El × 4 solo vale si vas a ver las dos cartas sin pagar más; por ejemplo, si vas all-in en el flop.</p>
      ${tb(['Outs', '× 2', 'Real', '× 4', 'Real'], [4, 8, 9, 12, 15].map(o => [o, o * 2 + ' %', pct(M.hitOne(o, 47), 0), M.rule(o, true) + ' %', pct(M.hitTwo(o, 47), 0)]))}
      <div class="box trick"><b class="k">Truco:</b> con más de 8 outs, al × 4 réstale (outs − 8). 15 outs: 60 − 7 = 53 % (el real es 54 %).</div>`,
    try: () => setEx({ h: '9h8h', v: 'AsKd', b: 'Ah6h2c' }, 'outs'), dr: 'outs' },
  { t: 'Pot odds', s: 'Cuánto necesitas ganar para que pagar no pierda dinero.', b: () => `<p>Fórmula: <b>lo que pagas ÷ el bote final</b> (contando tu call). Bote 100, te apuestan 50: pagas 50 para un bote de 200 → 25 %.</p>
      ${tb(['Te apuestan', 'Necesitas'], SIZES.map(([l, f]) => [l === 'Bote' ? 'Bote' : l + ' de bote', pct(M.potOdds(1, f), 0)]))}
      <div class="box trick"><b class="k">Truco:</b> compara con tu equidad. Proyecto de color en el turn (9 outs ≈ 20 %) contra medio bote (25 %): foldea, salvo que el rival te vaya a pagar mucho más cuando ligues.</div>`,
    try: () => setEx({ set: { pot: 100, bet: 50, eqPick: 'outs', outsN: 9, outsU: 46, outsTwo: false } }, 'ev'), dr: 'odds' },
  { t: 'EV: valor esperado', s: 'Lo que ganas o pierdes de media cada vez que tomas una decisión.', b: () => `<p>EV = (lo que ganas × las veces que ganas) − (lo que pierdes × las veces que pierdes).</p>
      <div class="box">Bote 100, te apuestan 50 y tienes 35 %. Si pagas: 0,35 × 150 − 0,65 × 50 = 52,5 − 32,5 = <b>+20 fichas</b> de media. Pagar es +EV aunque pierdas la mayoría de las veces.</div>
      <div class="box trick"><b class="k">Truco:</b> no mires si ganaste la mano; mira si la decisión era +EV. Una mano es suerte; el EV es lo que queda a largo plazo.</div>`,
    try: () => setEx({ set: { pot: 100, bet: 50, eqPick: 'man', man: 35 } }, 'ev'), dr: 'call' },
  { t: 'Odds implícitas', s: 'Lo que ganarás después, si ligas.', b: () => `<p>A veces pagar ahora es −EV, pero si ligas el rival te paga más en las calles siguientes. Eso son las odds implícitas.</p>
      <div class="box">Gutshot (4 outs, unos 9 %) contra medio bote (necesitas 25 %): pagar pierde. Pero si el rival tiene muchas fichas y te pagará cuando ligues, puede valer la pena. En <b>Bote y EV</b> verás cuántas fichas más tendrías que ganar.</div>
      <div class="box trick"><b class="k">Truco:</b> con un par chico buscando set (lo ligas un 12 % en el flop), paga solo si los stacks son unas 15 veces o más lo que pagas.</div>`,
    try: () => setEx({ set: { pot: 100, bet: 50, eqPick: 'outs', outsN: 4, outsU: 46, outsTwo: false } }, 'ev'), dr: 'call' },
  { t: 'Farol y defensa mínima (MDF)', s: 'Cuánto tiene que foldear el rival para que tu farol gane, y cuánto debes defender tú.', b: () => `<p>Tu farol gana si el rival foldea más de: <b>tu apuesta ÷ (bote + tu apuesta)</b>.</p>
      ${tb(['Apuestas', 'Tu farol necesita fold', 'Defensa mínima'], SIZES.slice(1).map(([l, f]) => [l === 'Bote' ? 'Bote' : l + ' de bote', pct(M.foldNeeded(1, f), 0), pct(M.mdf(1, f), 0)]))}
      <p>La <b>defensa mínima</b> (MDF) es lo contrario: cuando te apuestan a ti, sigue con al menos ese % de tu rango. Si foldeas más, te pueden farolear con cualquier cosa.</p>`,
    try: () => setEx({ set: { bpot: 100, bbet: 50 } }, 'ev'), dr: 'odds' },
  { t: 'Semifarol', s: 'Apostar con proyecto gana de dos formas: si foldean o si te pagan y ligas.', b: () => `<p>Un farol puro solo gana si el rival foldea. Con un proyecto, aunque te paguen todavía puedes ligar. Por eso los proyectos son los mejores faroles.</p>
      <div class="box">Bote 100, apuestas 75. El rival foldea el 40 % y, si te paga, tienes 35 %:<br>EV = 0,40 × 100 + 0,60 × (0,35 × 250 − 75) = <b>+47,5</b>.<br>El mismo farol sin proyecto: 0,40 × 100 − 0,60 × 75 = <b>−5</b>.</div>`,
    try: () => setEx({ set: { bpot: 100, bbet: 75, fold: 40, sdeq: 35 } }, 'ev') },
  { t: 'Valor y farol en el river', s: 'Por cada farol, tantas apuestas de valor.', b: () => `<p>En el river ya no hay proyectos: o ganas o pierdes. Para que el rival no sepa si pagar, mezcla valor y faroles según el tamaño de tu apuesta:</p>
      ${tb(['Apuestas', 'Faroles', 'Valor por cada farol'], SIZES.slice(2).map(([l, f]) => { const b = M.bluffShare(1, f); return [l === 'Bote' ? 'Bote' : l + ' de bote', pct(b, 0), nf((1 - b) / b)]; }))}
      <div class="box trick"><b class="k">Truco:</b> es el mismo número que las pot odds que le das al rival. Si le das 25 % de odds y pones 25 % de faroles, le da igual pagar que foldear.</div>`,
    try: () => setEx({ set: { bpot: 100, bbet: 100 } }, 'ev') },
  { t: 'SPR', s: 'Stack ÷ bote en el flop: te dice para cuánto vale tu mano.', b: () => `<p>SPR = stack efectivo ÷ bote cuando empieza el flop.</p>
      ${tb(['SPR', 'Qué hacer'], [['Menos de 3', 'Top pair buena o mejor: normalmente vas por todo.'], ['3 a 6', 'Top pair aguanta dos calles; para todo el stack, doble pareja o más.'], ['Más de 6', 'Para jugarte todo necesitas sets, escaleras o colores.']])}
      <div class="box trick"><b class="k">Truco:</b> pagar un 3-bet baja el SPR. Por eso los pares chicos pierden valor en botes de 3-bet: su gracia es ligar set con SPR alto.</div>`,
    try: () => setEx({ set: { stack: 300, spot: 60 } }, 'ev') }
];
// ---------- Ruta de aprendizaje por bloques ----------
// Nuevos generadores de preguntas para los bloques
const pc = x => x + ' %';
function gCombosBase() {
  const v = rint(5), hi = 12 - rint(8), lo = hi - 1 - rint(Math.min(6, hi)), a = M.RANKS[hi], b = M.RANKS[lo];
  const Q = [[`${a}${a} (un par)`, 6, `4 cartas de cada valor: 4 × 3 ÷ 2 = <b>6</b>.`],
    [`${a}${b} suited (mismo palo)`, 4, `Uno por palo: ♠ ♥ ♦ ♣ → <b>4</b>.`],
    [`${a}${b} offsuit (distinto palo)`, 12, `4 × 4 = 16 en total, menos 4 suited = <b>12</b>.`],
    [`${a}${b} (suited y offsuit)`, 16, `4 ${PLURAL[a]} × 4 ${PLURAL[b]} = <b>16</b>.`],
    [`todos los pares (22 a AA)`, 78, `13 pares × 6 combos = <b>78</b>.`]][v];
  return { q: `¿Cuántos combos hay de <b>${Q[0]}</b>?<small>Sin cartas vistas.</small>`, vis: '', o: opts(Q[1], [4, 6, 8, 12, 16, 24, 78, 52, 3]), exp: Q[2] + ' Recuerda: par 6, suited 4, offsuit 12, total 16.' };
}
function gOutsTipo() {
  const L = [['proyecto de color', 9, '13 cartas del palo − las 4 que ves = 9.'], ['proyecto de escalera abierta', 8, '4 cartas por cada punta = 8.'], ['gutshot (escalera por dentro)', 4, 'Solo te sirve un valor: sus 4 cartas.'], ['color + escalera abierta', 15, '9 del color + 8 de la escalera − 2 que se repiten = 15.'], ['dos overcards', 6, '3 cartas de cada una para hacer top pair = 6.'], ['un par en mano que quiere set', 2, 'Quedan 2 cartas de tu valor.']];
  const [n, o, why] = L[rint(L.length)];
  return { q: `Tienes <b>${n}</b>. ¿Cuántos outs son?`, vis: '', o: opts(o, [2, 4, 6, 8, 9, 12, 15]), exp: `${why} → <b>${o} outs</b>.` };
}
function gRule() {
  const o = [4, 6, 8, 9, 12, 15][rint(6)], two = Math.random() < .5, ans = two ? M.rule(o, true) : o * 2;
  return { q: `Tienes <b>${o} outs</b> ${two ? 'en el <b>flop</b> y vas all-in (ves turn y river)' : 'en el <b>turn</b> (queda una carta)'}. ¿Qué % de ligar, de cabeza?`, vis: '',
    o: opts(ans, [o * 2, o * 4, M.rule(o, true), o * 3, o * 2 + 4, Math.max(2, o * 2 - 4)]).map(x => ({ ...x, l: '≈ ' + pc(x.l) })),
    exp: two ? `Dos cartas → × 4: ${o} × 4${o > 8 ? ` − ${o - 8} (lo que pasa de 8)` : ''} = <b>${ans} %</b>. Real: ${pct(M.hitTwo(o, 47), 0)}.` : `Una carta → × 2: ${o} × 2 = <b>${ans} %</b>. Real: ${pct(M.hitOne(o, 46), 0)}.` };
}
function gEV() {
  const P = POTS[rint(5)], [lab, f] = SIZES[1 + rint(5)], B = Math.round(P * f), e = (2 + rint(13)) * 5 / 100;
  const ev = Math.round(e * (P + B) - (1 - e) * B), alt = [Math.round(e * P - (1 - e) * B), -ev, ev + 10, ev - 10, Math.round(e * (P + 2 * B)), ev + 20];
  return { q: `Bote <b>${P}</b>, te apuestan <b>${B}</b> y ganas el <b>${Math.round(e * 100)} %</b> de las veces. ¿Cuánto ganas o pierdes de media si pagas?`, vis: '',
    o: opts(ev, alt).map(x => ({ ...x, l: (+x.l > 0 ? '+' : '') + x.l })),
    exp: `Si ganas te llevas ${P} + ${B} = ${P + B}; si pierdes, pierdes tu ${B}. EV = ${nf(e, 2)} × ${P + B} − ${nf(1 - e, 2)} × ${B} = <b>${ev > 0 ? '+' : ''}${ev}</b>. ${ev > 0 ? 'Positivo: pagar gana a la larga.' : 'Negativo: pagar pierde a la larga.'}` };
}
function gImplied() {
  for (let g = 0; g < 50; g++) {
    const [dn, o] = [['gutshot', 4], ['proyecto de escalera abierta', 8], ['proyecto de color', 9], ['un par que busca set', 2]][rint(4)], P = POTS[rint(5)], B = Math.round(P * [.5, 2 / 3, 1][rint(3)]);
    const e = M.hitOne(o, 46), X = ((1 - e) * B - e * (P + B)) / e; if (X <= 0) continue;
    const ans = Math.round(X / 10) * 10;
    return { q: `Turn. Bote <b>${P}</b>, te apuestan <b>${B}</b> y tienes <b>${dn}</b> (${o} outs, ≈ ${pct(e, 0)}). ¿Cuántas fichas más tendrías que ganarle <b>cuando ligues</b> para que pagar valga la pena?`, vis: '',
      o: opts(ans, [ans * 2, Math.round(ans / 2 / 10) * 10, ans + 50, Math.max(10, ans - 50), B, P].filter(x => x > 0)).map(x => ({ ...x, l: '≈ ' + x.l })),
      exp: `Por cada vez que ligas fallas ${nf((1 - e) / e)} veces. Lo que pierdes al fallar (${nf((1 - e) / e)} × ${B}) tiene que cubrirlo lo que ganas al ligar: ${P + B} ahora + <b>≈ ${ans}</b> después. Si el rival no tiene esas fichas o no te las va a pagar, foldea.` };
  }
}
function gMade() {
  for (let g = 0; g < 500; g++) {
    const d = shuffle([...Array(52).keys()]), h = d.slice(0, 2), bd = d.slice(2, 2 + (Math.random() < .7 ? 3 : 4)), c = M.classify(h[0], h[1], bd);
    const draw = c.draws.find(x => x !== 'bdfd' && x !== 'overcards');
    if (Math.random() < .35 && draw) {
      const keys = ['combo', 'fd', 'oesd', 'gutshot'];
      return { q: `¿Qué <b>proyecto</b> tienes?`, vis: `<div>${handH(h)}<span>tu mano</span></div><div>${handH(bd)}<span>${bd.length === 3 ? 'flop' : 'turn'}</span></div>`,
        o: shuffle(keys.map(k => ({ l: DSHORT[k], ok: k === draw }))), exp: `Tienes <b>${DSHORT[draw]}</b>${DOUTS[draw] ? ` (${DOUTS[draw]} outs)` : ''}. ${draw === 'fd' || draw === 'combo' ? 'Cuatro cartas del mismo palo entre tu mano y el board.' : 'Cuenta qué valores te faltan para 5 seguidas.'}` };
    }
    if (c.made === 'nothing' && Math.random() < .7) continue;
    const pool = ['set', 'trips', 'twopair', 'overpair', 'tpgk', 'tpwk', 'middle', 'weak', 'ppbelow', 'acehigh', 'nothing', 'flush', 'straight', 'full'];
    const os = [c.made, ...shuffle(pool.filter(x => x !== c.made)).slice(0, 3)];
    return { q: `¿Qué <b>mano</b> tienes?`, vis: `<div>${handH(h)}<span>tu mano</span></div><div>${handH(bd)}<span>${bd.length === 3 ? 'flop' : 'turn'}</span></div>`,
      o: shuffle(os.map(k => ({ l: SHORT[k], ok: k === c.made }))), exp: `Tienes <b>${SHORT[c.made]}</b>.${c.made !== 'nothing' && MADEL[c.made] ? ' ' + MADEL[c.made] + '.' : ' Ni pareja ni proyecto.'}` };
  }
}
function gMatchup() {
  const top = M.ORDER.slice(0, 120);
  for (let g = 0; g < 100; g++) {
    const pick = () => { const hh = top[rint(top.length)], ks = M.CELLS[M.cellOfName(hh)]; return M.COMBOS[ks[rint(ks.length)]]; };
    const h = pick(), v = pick(); if (new Set([...h, ...v]).size < 4) continue;
    const [name, rule] = matchup(h, v), names = ['Par contra par', 'Par contra dos cartas mayores', 'Par contra dos cartas menores', 'Par contra una carta mayor y una menor', 'Mano dominada', 'Dos cartas altas contra dos bajas', 'Cartas intercaladas', 'Mismo par', 'Par contra una mano con su misma carta'];
    const os = [name, ...shuffle(names.filter(x => x !== name)).slice(0, 3)];
    return { q: `¿Qué <b>tipo de pelea</b> es?`, vis: `<div>${handH(h)}<span>tú</span></div><div><b style="font:700 20px 'Barlow Condensed'">contra</b></div><div>${handH(v)}<span>rival</span></div>`, o: shuffle(os.map(x => ({ l: x, ok: x === name }))), exp: `<b>${name}.</b> ${rule}` };
  }
}
let NORMAL = null;
function gBoard() {
  NORMAL = NORMAL || W(topText(.25));
  const d = shuffle([...Array(52).keys()]), bd = d.slice(0, 3), r = M.boardBreakdown(NORMAL, bd, []), tot = r.bucket.reduce((a, b) => a + b, 0);
  const ans = Math.round((r.bucket[0] + r.bucket[1]) / tot * 10) * 10;
  const ranks = bd.map(c => c >> 2).sort((a, b) => b - a), suits = new Set(bd.map(c => c & 3)).size, paired = new Set(ranks).size < 3, conn = ranks[0] - ranks[2] <= 4;
  const tex = [paired ? 'pareado' : '', suits === 1 ? 'monocolor' : suits === 2 ? 'con dos del mismo palo' : 'de tres palos', conn ? 'conectado' : 'seco', ranks[0] >= 9 ? 'con cartas altas' : 'bajo'].filter(Boolean).join(', ');
  return { q: `Un rival que juega <b>normal</b> (25 % de las manos) ve este flop. ¿Qué parte de sus manos tiene <b>pareja o algo mejor</b>?`, vis: `<div>${handH(bd)}<span>flop</span></div>`,
    o: opts(ans, [10, 20, 30, 40, 50, 60, 70, 80]).map(x => ({ ...x, l: '≈ ' + pc(x.l) })),
    exp: `Board ${tex}. Tiene pareja o más el <b>${pct((r.bucket[0] + r.bucket[1]) / tot, 0)}</b>, un ${pct(r.bucket[2] / tot, 0)} solo proyecto y un ${pct(r.bucket[3] / tot, 0)} nada. Truco: las cartas altas le pegan a los rangos que suben (llevan A, K, Q); los boards bajos y conectados, a los que pagan.` };
}
function gRiver() {
  const [lab, f] = SIZES[2 + rint(4)], ans = Math.round(M.bluffShare(1, f) * 100);
  return { q: `River. Apuestas <b>${lab === 'Bote' ? 'el bote' : lab + ' de bote'}</b>. ¿Qué parte de tus apuestas pueden ser faroles para que al rival le dé igual pagar o no?`, vis: '',
    o: opts(ans, [20, 25, 29, 33, 40, 50, 60]).map(x => ({ ...x, l: pc(x.l) })),
    exp: `Es lo mismo que las pot odds que le das: apuesta ÷ bote final = <b>${ans} %</b> faroles, o sea ${nf((100 - ans) / ans)} apuestas de valor por cada farol.` };
}
function gSPR() {
  if (Math.random() < .5) {
    const P = [50, 60, 80, 100, 120][rint(5)], S2 = P * [1.5, 2, 3, 4, 5, 8, 10][rint(7)], ans = Math.round(S2 / P * 10) / 10;
    return { q: `En el flop hay <b>${P}</b> en el bote y os quedan <b>${S2}</b> a cada uno. ¿Qué SPR hay?`, vis: '', o: opts(ans, [ans * 2, ans / 2, ans + 1, ans - 1, 3, 6].filter(x => x > 0).map(x => Math.round(x * 10) / 10), x => nf(x)), exp: `SPR = stack ÷ bote = ${S2} ÷ ${P} = <b>${nf(ans)}</b>.` };
  }
  const spr = [1.5, 2, 4, 5, 8, 12][rint(6)], k = spr < 3 ? 0 : spr <= 6 ? 1 : 2, L = ['Ir por todo con top pair buena', 'Top pair aguanta dos calles, no todo', 'Jugarte todo solo con set o mejor'];
  return { q: `SPR <b>${nf(spr)}</b> y tienes <b>top pair con buen kicker</b>. ¿Qué plan?`, vis: '', o: L.map((l, i) => ({ l, ok: i === k })), exp: `Menos de 3: top pair vale para todo el stack. De 3 a 6: dos calles de valor. Más de 6: para el stack entero hacen falta sets, escaleras o colores.` };
}
const gOdds0 = () => genOdds(0), gOdds12 = () => genOdds(1 + rint(2));

const RUTA = [
  { n: 'Las cuentas', d: 'Lo que tienes que hacer de cabeza sin pensar.', b: [
    { id: 'combos', t: 'Contar combos', l: 0, g: [gCombosBase], idea: 'Cada mano se puede recibir de un número fijo de formas. Saberlo te dice cuántas manos fuertes puede tener el rival.', ej: () => `<div class="ejc">${handH([51, 50])}${handH([51, 49])}${handH([51, 48])}${handH([50, 49])}${handH([50, 48])}${handH([49, 48])}</div><p class="mute">Las 6 formas de tener AA.</p>`, truco: 'Par = 6 · Suited = 4 · Offsuit = 12 · Total de una mano sin par = 16.',
      cards: [['Combos de un par (AA)', '6'], ['Combos de una mano suited (AKs)', '4'], ['Combos de una mano offsuit (AKo)', '12'], ['Combos de AK en total', '16']] },
    { id: 'block', t: 'Bloqueadores', l: 1, g: [genCombos], idea: 'Lo que tú ves (en tu mano o en el board), el rival no lo puede tener. Cada carta vista le quita combos.', ej: () => `<div class="ejc">${handH([51])}<span class="mute">→ AA baja de 6 a <b>3</b>, AK de 16 a <b>12</b></span></div>`, truco: 'Un par con una carta vista: 6 → 3. Con dos: 6 → 1. Sets en un flop sin pareja: 3 por carta → 9.',
      cards: [['AA si ves un as', '3'], ['AA si ves dos ases', '1'], ['AK si ves un as', '12'], ['Sets posibles en un flop sin pareja', '9']] },
    { id: 'outs', t: 'Outs', l: 5, g: [gOutsTipo, genOuts], idea: 'Los outs son las cartas que te mejoran a la mano ganadora. Contarlos es el primer paso para saber si pagar.', ej: () => `<div class="ejc">${handH([29, 25])}${handH([49, 17, 3])}</div><p class="mute">9♥8♥ en A♥6♥2♣: quedan 9 corazones.</p>`, truco: 'Color 9 · Escalera abierta 8 · Gutshot 4 · Color + escalera 15 · Dos overcards 6.',
      cards: [['Outs de un proyecto de color', '9'], ['Outs de escalera abierta', '8'], ['Outs de un gutshot', '4'], ['Outs de color + escalera abierta', '15']] },
    { id: 'rule', t: 'Regla del 2 y del 4', l: 6, g: [gRule], idea: 'Pasa outs a porcentaje sin calculadora. Una carta por venir: × 2. Dos cartas: × 4.', ej: () => `<div class="box">9 outs en el flop, all-in: 9 × 4 = <b>36 %</b> (real 35 %).<br>9 outs en el turn: 9 × 2 = <b>18 %</b> (real 20 %).</div>`, truco: 'Con más de 8 outs en el flop, réstale lo que pase de 8: 15 outs → 60 − 7 = 53 %.',
      cards: [['Una carta por venir (turn)', 'outs × 2'], ['Dos cartas por venir (flop, all-in)', 'outs × 4'], ['15 outs en el flop', '≈ 53 % (60 − 7)'], ['Color en el turn', '≈ 20 %']] },
    { id: 'odds', t: 'Pot odds', l: 7, g: [gOdds0], idea: 'Cuánto tienes que ganar para que pagar no pierda fichas: lo que pagas ÷ el bote final.', ej: () => `<div class="box">Bote 100, te apuestan 50. Si pagas, el bote final es 200 y tú pones 50: 50 ÷ 200 = <b>25 %</b>.</div>`, truco: '⅓ bote → 20 % · ½ → 25 % · ⅔ → 29 % · bote → 33 %. Son siempre los mismos: apréndetelos.',
      cards: [['Te apuestan ⅓ de bote: necesitas', '20 %'], ['Te apuestan ½ bote: necesitas', '25 %'], ['Te apuestan ⅔ de bote: necesitas', '29 %'], ['Te apuestan el bote: necesitas', '33 %']] }] },
  { n: 'Decidir', d: 'Unir las cuentas para tomar la decisión correcta.', b: [
    { id: 'call', t: '¿Pagar o foldear?', l: 7, g: [genCall], idea: 'Compara dos números: lo que ganas (outs → %) y lo que necesitas (pot odds). Si ganas más de lo que necesitas, pagas.', ej: () => `<div class="box">Color en el turn (≈ 20 %) contra ½ bote (25 %): 20 &lt; 25 → <b>foldea</b>.<br>Color en el flop all-in (≈ 36 %) contra bote (33 %): 36 &gt; 33 → <b>paga</b>.</div>`, truco: 'Primero cuenta outs, luego mira el tamaño de la apuesta, luego compara. Siempre en ese orden.',
      cards: [['¿Cuándo pagas?', 'Cuando tu % es mayor que lo que necesitas'], ['Color en el turn contra ½ bote, sin implícitas', 'Foldear (20 % < 25 %)']] },
    { id: 'ev', t: 'EV: ganar a la larga', l: 8, g: [gEV], idea: 'El EV es lo que ganas o pierdes de media con una decisión. Una mano es suerte; el EV es lo que queda.', ej: () => `<div class="box">Bote 100, te apuestan 50, ganas el 35 %:<br>0,35 × 150 − 0,65 × 50 = <b>+20</b> de media. Pagar es bueno aunque pierdas 2 de cada 3.</div>`, truco: 'EV = % que ganas × lo que ganas − % que pierdes × lo que pierdes.',
      cards: [['EV de pagar', '% gano × (bote + apuesta) − % pierdo × apuesta'], ['¿Ganar la mano significa que jugaste bien?', 'No: cuenta si la decisión era +EV']] },
    { id: 'impl', t: 'Odds implícitas', l: 9, g: [gImplied], idea: 'A veces pagar ahora pierde, pero si ligas el rival te paga más después. Esas fichas futuras son las odds implícitas.', ej: () => `<div class="box">Gutshot (≈ 9 %) contra ½ bote (25 %): pagar pierde ahora. Si cuando ligas le sacas su stack, puede valer la pena.</div>`, truco: 'Par chico buscando set: lo ligas 1 de cada 8 veces. Paga solo si los stacks son 15 veces o más lo que pagas.',
      cards: [['Ligar set con un par en el flop', '≈ 12 % (1 de cada 8)'], ['Stacks para pagar buscando set', '15 veces lo que pagas o más']] }] },
  { n: 'Leer las manos', d: 'Saber qué tienes tú, qué tiene él y quién manda.', b: [
    { id: 'made', t: '¿Qué tengo?', l: 2, g: [gMade], idea: 'Pon nombre a tu mano en cuanto ves el board: no es lo mismo top pair que segundo par, ni set que trío.', ej: () => `<div class="ejc">${handH([44, 30])}${handH([45, 18, 0])}</div><p class="mute">K♠9♦ en K♥6♦2♠: top pair con kicker débil.</p>`, truco: 'Top pair = par con la carta más alta del board. Overpair = par en mano mayor que todo el board. Set = par en mano + una en el board.',
      cards: [['Top pair', 'Par con la carta más alta del board'], ['Overpair', 'Par en mano más alto que el board'], ['Set contra trío', 'Set: par en mano + 1 en el board. Trío: 1 en mano + par en el board']] },
    { id: 'eq', t: 'Equidad antes del flop', l: 4, g: [gMatchup, genEq], idea: 'Casi todas las peleas antes del flop caen en 6 tipos, y cada tipo tiene un número de memoria.', ej: () => `<div class="ejc">${handH([39, 38])}<b>contra</b>${handH([51, 47])}</div><p class="mute">JJ contra AK: par contra dos altas → ≈ 55 %.</p>`, truco: 'Par contra par 80 · Par contra dos altas 55 · Dominada 70 · Altas contra bajas 60 · Par contra dos menores 85.',
      cards: [['Par mayor contra par menor', '80 / 20'], ['Par contra dos cartas más altas', '55 / 45'], ['Mano dominada (AK contra AQ)', '70 / 30'], ['Dos altas contra dos bajas', '60 / 40']] },
    { id: 'board', t: 'Su rango contra el board', l: 2, g: [gBoard], idea: 'No juegas contra una mano, sino contra todas las que podría tener. El board decide cuántas de ellas conectan.', ej: () => `<div class="ejc">${handH([44, 22, 3])}<span class="mute">seco: le pega a pocos</span></div><div class="ejc">${handH([20, 17, 15])}<span class="mute">conectado: le pega a muchos</span></div>`, truco: 'Cartas altas → favorecen al que subió. Boards bajos y conectados → al que pagó. Quien tiene ventaja apuesta seguido y pequeño.',
      cards: [['Board seco (K72 de tres palos)', 'Le pega a pocas manos'], ['Board bajo y conectado (765)', 'Favorece al que pagó desde la ciega'], ['Tienes ventaja de rango', 'Apuesta seguido y pequeño']] }] },
  { n: 'Jugar como profesional', d: 'Faroles, defensa y planificar la mano.', b: [
    { id: 'mdf', t: 'Farol y defensa', l: 10, g: [gOdds12], idea: 'Tu farol gana si el rival foldea más de: tu apuesta ÷ (bote + tu apuesta). Y cuando te apuestan a ti, defiende al menos lo contrario.', ej: () => `<div class="box">Farol de ½ bote: necesita que foldee el <b>33 %</b>. Si te apuestan ½ bote, sigue con al menos el <b>67 %</b> de tus manos.</div>`, truco: 'Farol ½ bote → 33 % de fold · bote → 50 %. Defensa ½ bote → 67 % · bote → 50 %.',
      cards: [['Farol de ½ bote: fold necesario', '33 %'], ['Farol del bote: fold necesario', '50 %'], ['Te apuestan ½ bote: defiende al menos', '67 %']] },
    { id: 'river', t: 'Valor y farol en el river', l: 12, g: [gRiver], idea: 'En el river ya no hay proyectos. Mezcla apuestas de valor y faroles en la proporción que le da igual al rival.', ej: () => `<div class="box">Apuesta del bote → 33 % faroles: 1 farol por cada 2 manos de valor.</div>`, truco: 'Los faroles que puedes tener = las pot odds que le das al rival. ½ bote → 25 % (1 de cada 4).',
      cards: [['Faroles con apuesta de ½ bote', '25 % (1 de cada 4)'], ['Faroles con apuesta del bote', '33 % (1 de cada 3)']] },
    { id: 'spr', t: 'SPR: para cuánto vale tu mano', l: 13, g: [gSPR], idea: 'SPR = stack ÷ bote en el flop. Te dice si con top pair te puedes jugar todo o no.', ej: () => `<div class="box">Bote 100 y quedan 250: SPR 2,5 → con top pair buena vas por todo.</div>`, truco: 'Menos de 3: top pair va por todo · 3 a 6: dos calles · más de 6: todo solo con set o mejor.',
      cards: [['SPR', 'Stack ÷ bote en el flop'], ['SPR menor que 3 con top pair buena', 'Ir por todo'], ['SPR mayor que 6', 'Todo el stack solo con set o mejor']] }] }
];
const BLK = RUTA.flatMap((lv, li) => lv.b.map(b => Object.assign(b, { lv: li })));
const RKEY = 'rangosRuta', DAY = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), GAPS = [1, 3, 7, 16, 35];
let R = { b: {}, c: {}, last: 0, streak: 0 };
try { R = Object.assign(R, JSON.parse(localStorage.getItem(RKEY) || '{}')); } catch (e) {}
const rsave = () => { try { localStorage.setItem(RKEY, JSON.stringify(R)); } catch (e) {} };
const mastered = id => !!(R.b[id] && R.b[id].m);
const unlocked = i => i === 0 || mastered(BLK[i - 1].id);
function touchDay() { const d = DAY(); if (R.last === d) return; R.streak = R.last === d - 1 ? R.streak + 1 : 1; R.last = d; rsave(); }
function dueCards() { const d = DAY(), out = []; for (const b of BLK) if (mastered(b.id)) b.cards.forEach((c, i) => { const k = b.id + i, s = R.c[k]; if (!s || s.due <= d) out.push([b, i, k]); }); return out; }
function grade(k, ok) { const s = R.c[k] || { box: 0 }; s.box = ok ? Math.min(GAPS.length - 1, (R.c[k] ? s.box + 1 : 1)) : 0; s.due = DAY() + GAPS[s.box]; R.c[k] = s; rsave(); }

// corre una serie de preguntas
function quiz(el, gens, n, title, onEnd) {
  let i = 0, ok = 0, Dq = null, fails = [];
  function next() {
    if (i >= n) return onEnd(ok, fails);
    Dq = null; for (let t = 0; t < 6 && !Dq; t++) Dq = gens[rint(gens.length)]();
    el.innerHTML = `<div class="dr"><div class="qz-h"><span>${title}</span><span>${i + 1} / ${n}</span></div><div class="qz-p">${Array.from({ length: n }, (_, j) => `<i class="${j < i ? (fails.includes(j) ? 'bad' : 'ok') : j === i ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="dr-q">${Dq.q}</div>${Dq.vis ? `<div class="dr-c">${Dq.vis}</div>` : ''}<div class="answers" id="qzA">${Dq.o.map((o, j) => `<button data-i="${j}">${o.l}</button>`).join('')}</div><div id="qzF" style="width:100%"></div></div>`;
    let done = false;
    $('qzA').onclick = e => {
      const b = e.target.closest('button'); if (!b || done) return; done = true;
      const o = Dq.o[+b.dataset.i]; if (o.ok) ok++; else fails.push(i);
      [...$('qzA').children].forEach((x, j) => { if (Dq.o[j].ok) x.classList.add('okb'); else if (x === b) x.classList.add('badb'); });
      $('qzF').innerHTML = `<div class="dr-fb"><div class="h ${o.ok ? 'ok' : 'bad'}">${o.ok ? 'Correcto' : 'No era esa'}</div><div>${Dq.exp}</div><div><button class="btn pri" id="qzN">${i + 1 < n ? 'Siguiente' : 'Ver resultado'}</button></div></div>`;
      $('qzN').onclick = () => { i++; next(); window.scrollTo({ top: 0 }); }; $('qzN').focus({ preventScroll: true });
    };
  }
  next();
}

let rView = null; // null = mapa · {b: índice} = bloque · 'rep' = repaso · 'mix' = mezcla
function renderAp() {
  const el = $('vAp');
  if (rView && rView.b != null) return renderBlock(rView.b);
  if (rView === 'rep') return renderReview();
  if (rView === 'mix') { const ms = BLK.filter(b => mastered(b.id)); return quiz(el, ms.flatMap(b => b.g), 10, 'Mezcla', (ok) => { touchDay(); el.innerHTML = `<div class="view"><div class="card2 verdict ${ok >= 8 ? 'go' : 'meh'}"><div class="vw">${ok} / 10</div><p class="vl">${ok >= 8 ? 'Muy bien: así se juega una mano real, mezclando todo.' : 'Bien. Las mezclas cuestan más: repite hasta sacar 8.'}</p><div class="sh-act" style="justify-content:center"><button class="btn pri" data-r="mix">Otra mezcla</button><button class="btn" data-r="map">Volver a la ruta</button></div></div></div>`; }); }
  const nm = BLK.filter(b => mastered(b.id)).length, due = dueCards().length, curI = BLK.findIndex((b, i) => unlocked(i) && !mastered(b.id));
  let html = `<div class="view"><div class="card2 rhead"><div class="rh-top"><div><div class="big">${nm}<small>de ${BLK.length} bloques</small></div><div class="bar thin"><span style="flex-basis:${nm / BLK.length * 100}%;background:var(--hl)"></span></div></div><div class="rh-st"><b>${R.last >= DAY() - 1 ? R.streak : 0}</b>días seguidos</div></div>
    <div class="rh-act">${due ? `<button class="btn pri" data-r="rep">Repaso de hoy · ${due} tarjetas</button>` : nm ? '<span class="mute">✓ Repaso de hoy hecho. Vuelve mañana.</span>' : ''}${curI >= 0 ? `<button class="btn ${due ? '' : 'pri'}" data-b="${curI}">${R.b[BLK[curI].id] ? 'Seguir' : 'Empezar'}: ${BLK[curI].t}</button>` : ''}${nm >= 3 ? '<button class="btn" data-r="mix">Mezcla de lo aprendido</button>' : ''}</div>
    <p class="mute">Cada bloque: una idea, un truco y 10 preguntas. Con 8 aciertos queda dominado y se abre el siguiente. Lo dominado vuelve en el repaso diario justo antes de que se te olvide.</p></div>`;
  let gi = 0;
  for (const lv of RUTA) {
    html += `<div class="lvl"><div class="lvl-h"><b>Nivel ${RUTA.indexOf(lv) + 1} · ${lv.n}</b><span class="mute">${lv.d}</span></div><div class="blks">`;
    for (const b of lv.b) {
      const i = gi++, m = mastered(b.id), u = unlocked(i), r = R.b[b.id];
      html += `<button class="blk ${m ? 'm' : u ? 'u' : 'x'}" data-b="${i}"><span class="bn">${m ? '✓' : u ? i + 1 : '🔒'}</span><span class="bt">${b.t}<small>${m ? 'Dominado' + (r.best ? ` · mejor ${r.best}/10` : '') : u ? (r ? `Mejor: ${r.best}/10 · necesitas 8` : 'Disponible') : 'Domina el anterior para abrirlo'}</small></span></button>`;
    }
    html += '</div></div>';
  }
  el.innerHTML = html + '</div>';
}
function renderBlock(i) {
  const b = BLK[i], r = R.b[b.id], L = LESSONS[b.l];
  $('vAp').innerHTML = `<div class="view"><button class="lnk" data-r="map">‹ Volver a la ruta</button>
    <div class="card2 blkc"><div class="mute">Nivel ${b.lv + 1} · Bloque ${i + 1} de ${BLK.length}</div><h3>${b.t}</h3>
      <div class="step"><span class="stp">1</span><div><b>La idea</b><p>${b.idea}</p></div></div>
      <div class="step"><span class="stp">2</span><div><b>Míralo</b>${b.ej()}</div></div>
      <div class="step"><span class="stp">3</span><div><b>El truco para recordarlo</b><div class="box trick">${b.truco}</div></div></div>
      <div class="step"><span class="stp">4</span><div><b>Demuéstralo</b><p>10 preguntas. Con 8 aciertos queda dominado${i + 1 < BLK.length ? ' y se abre el siguiente bloque' : ''}.</p><div class="sh-act"><button class="btn pri" data-go="${i}">${r ? 'Intentar otra vez' : 'Empezar las 10 preguntas'}</button>${L && L.try ? `<button class="btn" data-try="${b.l}">Verlo en el analizador</button>` : ''}</div>${r ? `<p class="mute">Tu mejor resultado: ${r.best}/10${r.m ? ' · dominado ✓' : ''}</p>` : ''}</div></div>
      ${L ? `<details class="lesson"><summary><span class="tt">Explicación completa<span>Con tablas y más ejemplos</span></span><span class="ar">›</span></summary><div class="body">${L.b()}</div></details>` : ''}</div></div>`;
}
function renderReview() {
  const el = $('vAp'), list = shuffle(dueCards()).slice(0, 12);
  if (!list.length) { rView = null; return renderAp(); }
  let k = 0, ok = 0;
  function show() {
    if (k >= list.length) {
      touchDay();
      const ms = BLK.filter(b => mastered(b.id));
      el.innerHTML = `<div class="view"><div class="card2 verdict go"><div class="vw">${ok} / ${list.length}</div><p class="vl">Repaso hecho. Lo que fallaste vuelve mañana; lo que sabías, en unos días.</p><div class="sh-act" style="justify-content:center">${ms.length ? '<button class="btn pri" data-r="mixs">3 preguntas para cerrar</button>' : ''}<button class="btn" data-r="map">Volver a la ruta</button></div></div></div>`;
      return;
    }
    const [b, ci, key] = list[k], [front, back] = b.cards[ci];
    el.innerHTML = `<div class="view"><div class="dr"><div class="qz-h"><span>Repaso · ${b.t}</span><span>${k + 1} / ${list.length}</span></div>
      <div class="fc" id="fc"><div class="fc-f">${front}</div><div class="fc-b" hidden>${back}</div></div>
      <p class="mute" id="fcH">Piensa la respuesta y después tócala para verla.</p>
      <div class="sh-act" id="fcA" hidden><button class="btn" data-g="0">No lo sabía</button><button class="btn pri" data-g="1">Lo sabía</button></div></div></div>`;
    $('fc').onclick = () => { $('fc').querySelector('.fc-b').hidden = false; $('fcA').hidden = false; $('fcH').hidden = true; };
    $('fcA').onclick = e => { const g = e.target.dataset.g; if (g == null) return; grade(key, g === '1'); if (g === '1') ok++; k++; show(); };
  }
  show();
}

function bindAp() {
  $('vAp').onclick = e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.r === 'map') { rView = null; renderAp(); window.scrollTo({ top: 0 }); }
    else if (d.r === 'rep') { rView = 'rep'; renderAp(); }
    else if (d.r === 'mix') { rView = 'mix'; renderAp(); }
    else if (d.r === 'mixs') { const ms = BLK.filter(x => mastered(x.id)); quiz($('vAp'), ms.flatMap(x => x.g), 3, 'Para cerrar', ok => { $('vAp').innerHTML = `<div class="view"><div class="card2 verdict go"><div class="vw">${ok} / 3</div><p class="vl">Listo por hoy.</p><div class="sh-act" style="justify-content:center"><button class="btn" data-r="map">Volver a la ruta</button></div></div></div>`; }); }
    else if (d.b != null) { const i = +d.b; if (!unlocked(i)) { t.classList.add('shake'); setTimeout(() => t.classList.remove('shake'), 400); return; } rView = { b: i }; renderAp(); window.scrollTo({ top: 0 }); }
    else if (d.go != null) {
      const i = +d.go, bk = BLK[i];
      quiz($('vAp'), bk.g, 10, bk.t, ok => {
        const st = R.b[bk.id] = R.b[bk.id] || { best: 0, m: false }; st.best = Math.max(st.best, ok); const nowM = ok >= 8 && !st.m; if (ok >= 8) st.m = true; rsave(); touchDay();
        const nx = i + 1 < BLK.length ? BLK[i + 1] : null;
        $('vAp').innerHTML = `<div class="view"><div class="card2 verdict ${ok >= 8 ? 'go' : 'meh'}"><div class="vw">${ok} / 10</div>
          <p class="vl">${ok >= 8 ? (nowM ? '¡Bloque dominado! ' + (nx ? 'Se abrió <b>' + nx.t + '</b>.' : 'Terminaste la ruta.') : 'Sigues dominándolo.') : 'Necesitas 8. Vuelve a mirar la idea y el truco, y repite: cada intento trae preguntas nuevas.'}</p>
          ${ok >= 8 ? '<div class="box trick">Sus tarjetas entran en tu <b>repaso diario</b>: te las preguntaré justo antes de que se te olviden.</div>' : ''}
          <div class="sh-act" style="justify-content:center">${ok >= 8 && nx ? `<button class="btn pri" data-b="${i + 1}">Siguiente: ${nx.t}</button>` : `<button class="btn pri" data-go="${i}">Intentar otra vez</button>`}<button class="btn" data-b="${i}">Ver la idea</button><button class="btn" data-r="map">Ruta</button></div></div></div>`;
      });
    }
    else if (d.try != null) { LESSONS[+d.try].try(); go('analizar'); }
  };
}

// ---------- navegación ----------
function go(v) {
  view = v; try { localStorage.setItem('rangosVista', v); } catch (e) {}
  $('tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  const quiz = v === 'practicar' && drill === 'rangos';
  $('mainR').hidden = !(v === 'rangos' || quiz);
  $('drBar').hidden = v !== 'practicar';
  $('drBar').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === drill));
  $('vAn').hidden = v !== 'analizar'; $('vDr').hidden = !(v === 'practicar' && !quiz); $('vAp').hidden = v !== 'aprender';
  tok++;
  RP.tab(quiz);
  if (v === 'analizar') renderAn();
  else if (v === 'practicar' && !quiz) newDrill();
  else if (v === 'aprender') { if (!(rView && rView.b != null)) rView = null; renderAp(); }
}
$('tabs').onclick = e => { const v = e.target.dataset.v; if (v) go(v); };
$('toAn').onclick = () => {
  const r = RP.curRange();
  S.vill = { mode: 'range', cards: [-1, -1], range: r.range, label: r.label };
  if (S.board.length < 3) S.board = randCards(3, used('board'));
  S.tool = 'bd'; save(); go('analizar');
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sh.hidden) closeSheet(); });
buildAn(); buildDrillBar(); bindAp();
go(['rangos', 'practicar', 'analizar', 'aprender'].includes(view) ? view : 'rangos');
})();
