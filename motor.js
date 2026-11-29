// motor.js: evaluador de manos, combos, rangos, equidad, clasificación contra el board y outs.
// Sin DOM: se usa en el navegador (window.Motor) y en node (module.exports) para probarlo.
(function (root) {
'use strict';
const RANKS = '23456789TJQKA', SUITS = 'shdc', SYM = ['♠', '♥', '♦', '♣'];
const APPR = 'AKQJT98765432'; // orden de la matriz 13x13 de la app (fila 0 = A)
const card = s => RANKS.indexOf(s[0].toUpperCase()) * 4 + SUITS.indexOf(s[1].toLowerCase());
const cstr = c => RANKS[c >> 2] + SUITS[c & 3];
const rankOf = c => c >> 2, suitOf = c => c & 3;

// ---------- evaluador de 5 a 7 cartas ----------
function straightOf(m) {
  for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
  return (m & 0x100F) === 0x100F ? 3 : -1; // rueda A-2-3-4-5
}
const STR = new Int8Array(8192);
for (let m = 0; m < 8192; m++) STR[m] = straightOf(m);
const CNT = new Uint8Array(13);
function top(m, n) { let v = 0; for (let r = 12; r >= 0 && n; r--) if (m >> r & 1) { v = v << 4 | r; n--; } return v; }
const hi = m => 31 - Math.clz32(m);
function evalN(cs, n) {
  CNT.fill(0);
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, n0 = 0, n1 = 0, n2 = 0, n3 = 0;
  for (let i = 0; i < n; i++) {
    const c = cs[i], r = c >> 2, b = 1 << r; CNT[r]++;
    switch (c & 3) { case 0: s0 |= b; n0++; break; case 1: s1 |= b; n1++; break; case 2: s2 |= b; n2++; break; default: s3 |= b; n3++; }
  }
  // con 7 cartas o menos, si hay color no puede haber full ni póker
  const fm = n0 >= 5 ? s0 : n1 >= 5 ? s1 : n2 >= 5 ? s2 : n3 >= 5 ? s3 : 0;
  if (fm) { const h = STR[fm]; return h >= 0 ? (8 << 20 | h) : (5 << 20 | top(fm, 5)); }
  const all = s0 | s1 | s2 | s3;
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const k = CNT[r]; if (!k) continue;
    if (k === 4) q = r;
    else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (q >= 0) return 7 << 20 | q << 4 | hi(all & ~(1 << q));
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 << 20 | t1 << 4 | Math.max(t2, p1);
  const h = STR[all]; if (h >= 0) return 4 << 20 | h;
  if (t1 >= 0) return 3 << 20 | t1 << 8 | top(all & ~(1 << t1), 2);
  if (p2 >= 0) return 2 << 20 | p1 << 8 | p2 << 4 | hi(all & ~(1 << p1) & ~(1 << p2));
  if (p1 >= 0) return 1 << 20 | p1 << 12 | top(all & ~(1 << p1), 3);
  return top(all, 5);
}
const catOf = s => s >> 20;
const CATS = ['Carta alta', 'Pareja', 'Doble pareja', 'Trío', 'Escalera', 'Color', 'Full', 'Póker', 'Escalera de color'];

// ---------- combos ----------
const COMBOS = [], CIDX = new Int16Array(52 * 52).fill(-1), CELL = new Uint8Array(1326);
const CELLS = Array.from({ length: 169 }, () => []);
for (let a = 51; a >= 0; a--) for (let b = a - 1; b >= 0; b--) {
  const k = COMBOS.length; COMBOS.push([a, b]); CIDX[a * 52 + b] = CIDX[b * 52 + a] = k;
  const ia = 12 - (a >> 2), ib = 12 - (b >> 2);
  const cell = ia === ib ? ia * 13 + ia : (a & 3) === (b & 3) ? ia * 13 + ib : ib * 13 + ia;
  CELL[k] = cell; CELLS[cell].push(k);
}
const cellName = k => { const i = Math.floor(k / 13), j = k % 13; return i === j ? APPR[i] + APPR[j] : i < j ? APPR[i] + APPR[j] + 's' : APPR[j] + APPR[i] + 'o'; };
const cellOfName = h => { const i = APPR.indexOf(h[0]), j = APPR.indexOf(h[1]); if (i === j) return i * 13 + i; const a = Math.min(i, j), b = Math.max(i, j); return h[2] === 's' ? a * 13 + b : b * 13 + a; };
const comboName = k => { const [a, b] = COMBOS[k]; return cstr(a) + cstr(b); };

// ---------- rangos: Uint8Array(1326) con 1 = combo dentro ----------
function parseRange(str, expand) {
  const w = new Uint8Array(1326);
  for (let t of String(str || '').split(',')) {
    t = t.trim(); if (!t) continue;
    const m = t.match(/^([2-9TJQKA])([shdc])([2-9TJQKA])([shdc])$/i);
    if (m) { const a = card(m[1] + m[2]), b = card(m[3] + m[4]); if (a !== b) w[CIDX[a * 52 + b]] = 1; continue; }
    for (const h of expand(t.split('').map(ch => 'sSoO'.includes(ch) ? ch.toLowerCase() : ch.toUpperCase()).join(''))) for (const k of CELLS[cellOfName(h)]) w[k] = 1;
  }
  return w;
}
function rangeText(w) {
  const full = new Uint8Array(169), parts = [];
  for (let c = 0; c < 169; c++) { const ks = CELLS[c]; let n = 0; for (const k of ks) n += w[k]; full[c] = n === ks.length ? 1 : 0; }
  const runs = (list, fmt) => { // list: índices consecutivos
    let s = 0; while (s < list.length) { let e = s; while (e + 1 < list.length && list[e + 1] === list[e] + 1) e++; fmt(list[s], list[e]); s = e + 1; }
  };
  const pr = []; for (let i = 0; i < 13; i++) if (full[i * 13 + i]) pr.push(i);
  runs(pr, (a, b) => parts.push(a === 0 && b > 0 ? APPR[b] + APPR[b] + '+' : a === b ? APPR[a] + APPR[a] : APPR[a] + APPR[a] + '-' + APPR[b] + APPR[b]));
  for (const suf of ['s', 'o']) for (let i = 0; i < 12; i++) {
    const ks = []; for (let j = i + 1; j < 13; j++) if (full[suf === 's' ? i * 13 + j : j * 13 + i]) ks.push(j);
    runs(ks, (a, b) => {
      const H = APPR[i];
      if (a === b) parts.push(H + APPR[a] + suf);
      else if (a === i + 1) parts.push(H + APPR[b] + suf + '+');
      else parts.push(H + APPR[a] + suf + '-' + H + APPR[b] + suf);
    });
  }
  for (let c = 0; c < 169; c++) if (!full[c]) for (const k of CELLS[c]) if (w[k]) parts.push(comboName(k));
  return parts.join(',');
}
const countRange = w => { let n = 0; for (let k = 0; k < 1326; k++) n += w[k]; return n; };
// combos del rango que no chocan con las cartas muertas
function liveCombos(w, dead) {
  const out = [];
  for (let k = 0; k < 1326; k++) if (w[k]) { const [a, b] = COMBOS[k]; if (!dead[a] && !dead[b]) out.push(k); }
  return out;
}
const deadOf = cards => { const d = new Uint8Array(52); for (const c of cards) if (c >= 0) d[c] = 1; return d; };

// ---------- equidad ----------
function choose(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return Math.round(r); }
// heroList/villList: índices de combos ya filtrados por el board
function equityJob(heroList, villList, board, opt) {
  opt = opt || {};
  const need = 5 - board.length, bl = board.length;
  const st = { win: 0, tie: 0, lose: 0, n: 0, hc: new Float64Array(9), vc: new Float64Array(9), done: false, exact: false, total: 0 };
  if (!heroList.length || !villList.length) { st.done = true; return { st, step() { return st; } }; }
  const cs = new Int32Array(7), vs = new Int32Array(7);
  for (let i = 0; i < bl; i++) { cs[2 + i] = board[i]; vs[2 + i] = board[i]; }
  const deckSize = 52 - bl - 4, work = heroList.length * villList.length * choose(deckSize, need);
  const maxSamples = opt.samples || 250000;
  function score(h, v) {
    const ha = COMBOS[h], va = COMBOS[v];
    cs[0] = ha[0]; cs[1] = ha[1]; vs[0] = va[0]; vs[1] = va[1];
    for (let i = bl; i < 5; i++) { vs[2 + i] = cs[2 + i]; }
    const a = evalN(cs, 7), b = evalN(vs, 7);
    st.hc[a >> 20]++; st.vc[b >> 20]++; st.n++;
    if (a > b) st.win++; else if (a < b) st.lose++; else st.tie++;
  }
  if (work <= (opt.exactLimit || 2500000)) {
    st.exact = true;
    // enumeración exacta: pares compatibles x todas las salidas
    const pairs = [];
    for (const h of heroList) { const [a, b] = COMBOS[h]; for (const v of villList) { const [c, d] = COMBOS[v]; if (c !== a && c !== b && d !== a && d !== b) pairs.push(h, v); } }
    st.total = pairs.length / 2 * choose(deckSize, need);
    let pi = 0, idx = null, deck = null;
    return {
      st, step(budget) {
        while (budget > 0 && pi < pairs.length) {
          const h = pairs[pi], v = pairs[pi + 1];
          if (need === 0) { score(h, v); budget--; pi += 2; continue; }
          if (!idx) {
            const used = deadOf(board); const [a, b] = COMBOS[h], [c, d] = COMBOS[v]; used[a] = used[b] = used[c] = used[d] = 1;
            deck = []; for (let x = 0; x < 52; x++) if (!used[x]) deck.push(x);
            idx = []; for (let i = 0; i < need; i++) idx.push(i);
          }
          for (let i = 0; i < need; i++) cs[2 + bl + i] = deck[idx[i]];
          score(h, v); budget--;
          // siguiente combinación
          let i = need - 1; while (i >= 0 && idx[i] === deck.length - need + i) i--;
          if (i < 0) { idx = null; pi += 2; } else { idx[i]++; for (let j = i + 1; j < need; j++) idx[j] = idx[j - 1] + 1; }
        }
        if (pi >= pairs.length) st.done = true;
        return st;
      }
    };
  }
  // Monte Carlo
  st.total = maxSamples;
  const used = new Int32Array(52); let stamp = 1;
  for (const c of board) used[c] = -1;
  const HL = heroList.length, VL = villList.length;
  return {
    st, step(budget) {
      let guard = 0;
      while (budget > 0 && st.n < maxSamples) {
        const h = heroList[(Math.random() * HL) | 0], v = villList[(Math.random() * VL) | 0];
        const [a, b] = COMBOS[h], [c, d] = COMBOS[v];
        if (c === a || c === b || d === a || d === b) { if (++guard > 1e6) break; continue; }
        stamp++; used[a] = used[b] = used[c] = used[d] = stamp;
        for (let i = 0; i < need; i++) { let x; do x = (Math.random() * 52) | 0; while (used[x] === stamp || used[x] === -1); used[x] = stamp; cs[2 + bl + i] = x; }
        score(h, v); budget--;
      }
      if (st.n >= maxSamples || guard > 1e6) st.done = true;
      return st;
    }
  };
}
function runSync(job) { while (!job.st.done) job.step(1e6); return job.st; }

// ---------- clasificación de una mano contra el board (estilo Flopzilla) ----------
const MADE = [
  ['sf', 'Escalera de color'], ['quads', 'Póker'], ['full', 'Full'], ['flush', 'Color'], ['straight', 'Escalera'],
  ['set', 'Set (par en mano + 1 en el board)'], ['trips', 'Trío (1 en mano + par en el board)'], ['twopair', 'Doble pareja'],
  ['overpair', 'Overpair (par en mano mayor que el board)'], ['tpgk', 'Top pair, buen kicker (T o más)'], ['tpwk', 'Top pair, kicker débil'],
  ['ppbelow', 'Par en mano por debajo de la carta alta'], ['middle', 'Segundo par'], ['weak', 'Par bajo'],
  ['acehigh', 'As alto sin pareja'], ['nothing', 'Nada']
];
const DRAWS = [
  ['combo', 'Proyecto doble: color + escalera'], ['fd', 'Proyecto de color (4 del mismo palo)'], ['oesd', 'Proyecto de escalera abierta (8 outs)'],
  ['gutshot', 'Gutshot: escalera por dentro (4 outs)'], ['overcards', 'Dos overcards (más altas que el board)'], ['bdfd', 'Backdoor de color (3 del palo en el flop)']
];
const STRONG = new Set(['sf', 'quads', 'full', 'flush', 'straight', 'set', 'trips', 'twopair']);
const PAIR = new Set(['overpair', 'tpgk', 'tpwk', 'ppbelow', 'middle', 'weak']);
const TMP = new Int32Array(7);
function classify(a, b, board) {
  const bl = board.length; TMP[0] = a; TMP[1] = b; for (let i = 0; i < bl; i++) TMP[2 + i] = board[i];
  const s = evalN(TMP, 2 + bl), cat = s >> 20;
  const ra = a >> 2, rb = b >> 2, bc = new Uint8Array(13); let bmask = 0, bmax = -1;
  for (const c of board) { bc[c >> 2]++; bmask |= 1 << (c >> 2); bmax = Math.max(bmax, c >> 2); }
  let made;
  let playsBoard = false;
  if (bl === 5 && cat >= 4) { for (let i = 0; i < 5; i++) TMP[i] = board[i]; playsBoard = evalN(TMP, 5) === s; }
  if (cat >= 4 && !playsBoard) made = ['', '', '', '', 'straight', 'flush', 'full', 'quads', 'sf'][cat];
  else if (ra === rb && bc[ra] >= 1) made = 'set';
  else if (ra !== rb && (bc[ra] >= 2 || bc[rb] >= 2)) made = 'trips';
  else if (ra === rb) made = ra > bmax ? 'overpair' : 'ppbelow';
  else {
    const ma = bc[ra] > 0, mb = bc[rb] > 0;
    if (ma && mb) made = 'twopair';
    else if (ma || mb) {
      const r = ma ? ra : rb, kick = ma ? rb : ra;
      const ranks = []; for (let x = 12; x >= 0; x--) if (bc[x]) ranks.push(x);
      const pos = ranks.indexOf(r);
      made = pos === 0 ? (kick >= 8 ? 'tpgk' : 'tpwk') : pos === 1 ? 'middle' : 'weak';
    } else made = ra === 12 || rb === 12 ? 'acehigh' : 'nothing';
  }
  const draws = [];
  if (bl >= 3 && bl < 5) {
    let fd = false, bd = false;
    if (cat < 5) for (let su = 0; su < 4; su++) {
      let h = ((a & 3) === su) + ((b & 3) === su), t = h; for (const c of board) if ((c & 3) === su) t++;
      if (h && t === 4) fd = true; else if (bl === 3 && h === 2 && t === 3) bd = true;
    }
    let sd = 0;
    if (cat < 4) {
      const m = bmask | 1 << ra | 1 << rb;
      for (let r = 0; r < 13; r++) { if (m >> r & 1) continue; if (STR[m | 1 << r] > STR[bmask | 1 << r]) sd++; }
    }
    const st = sd >= 2 ? 'oesd' : sd === 1 ? 'gutshot' : '';
    if (fd && st) draws.push('combo');
    if (fd) draws.push('fd');
    if (st) draws.push(st);
    if (bd) draws.push('bdfd');
    if (!PAIR.has(made) && !STRONG.has(made) && ra > bmax && rb > bmax) draws.push('overcards');
  }
  const bucket = STRONG.has(made) ? 0 : PAIR.has(made) ? 1 : draws.some(d => d === 'fd' || d === 'oesd' || d === 'gutshot') ? 2 : 3;
  return { made, draws, bucket };
}
// reparte un rango por categorías en un board
function boardBreakdown(w, board, dead) {
  const d = deadOf(board.concat(dead || [])), list = liveCombos(w, d);
  const made = {}, draws = {}, bucket = [0, 0, 0, 0], per = new Map();
  for (const k of list) {
    const [a, b] = COMBOS[k], r = classify(a, b, board);
    made[r.made] = (made[r.made] || 0) + 1; bucket[r.bucket]++;
    for (const x of r.draws) draws[x] = (draws[x] || 0) + 1;
    per.set(k, r);
  }
  return { total: list.length, made, draws, bucket, per, list };
}

// ---------- outs: qué carta te pone por delante ----------
// devuelve un objeto con step() para no bloquear la pantalla
function outsJob(hero, villList, board) {
  const bl = board.length, dead = deadOf(board.concat(hero));
  const cards = []; for (let c = 0; c < 52; c++) if (!dead[c]) cards.push(c);
  const res = new Map(); let i = 0; let W = 0, T = 0, N = 0;
  const cs = new Int32Array(7), vs = new Int32Array(7);
  cs[0] = hero[0]; cs[1] = hero[1];
  for (let k = 0; k < bl; k++) { cs[2 + k] = board[k]; vs[2 + k] = board[k]; }
  function eqAfter(c) {
    let w = 0, t = 0, n = 0;
    cs[2 + bl] = c; vs[2 + bl] = c;
    const rivers = bl === 3 ? cards.filter(x => x !== c) : [null];
    for (const r of rivers) {
      if (r !== null) { cs[6] = r; vs[6] = r; }
      const a = evalN(cs, 7);
      for (const v of villList) {
        const [x, y] = COMBOS[v]; if (x === c || y === c || x === r || y === r) continue;
        vs[0] = x; vs[1] = y; const b = evalN(vs, 7); n++;
        if (a > b) w++; else if (a === b) t++;
      }
    }
    return { w, t, n };
  }
  function improve(c) { // sin rival: ¿mejora tu categoría usando tus cartas?
    const now = Array.from(cs.slice(0, 2 + bl)), nx = now.concat([c]), bd = board.concat([c]);
    const before = evalN(Int32Array.from(now), now.length) >> 20, after = evalN(Int32Array.from(nx), nx.length) >> 20;
    const bonly = bd.length >= 5 ? evalN(Int32Array.from(bd), bd.length) >> 20 : -1;
    return after > before && after > bonly && after >= 2;
  }
  const st = { res, done: false, cards, eqNow: null, mode: villList && villList.length ? 'rival' : 'mejora' };
  return {
    st, step(budget) {
      while (i < cards.length && budget-- > 0) {
        const c = cards[i++];
        const nx = new Int32Array(7); nx[0] = hero[0]; nx[1] = hero[1]; for (let k = 0; k < bl; k++) nx[2 + k] = board[k]; nx[2 + bl] = c;
        const makes = evalN(nx, 3 + bl) >> 20;
        if (st.mode === 'rival') {
          const r = eqAfter(c); W += r.w; T += r.t; N += r.n;
          res.set(c, { eq: r.n ? (r.w + r.t / 2) / r.n : 0, makes });
        } else res.set(c, { eq: improve(c) ? 1 : 0, makes });
      }
      if (i >= cards.length) { st.done = true; if (st.mode === 'rival') st.eqNow = N ? (W + T / 2) / N : 0; }
      return st;
    }
  };
}

// ---------- matemáticas rápidas ----------
const potOdds = (pot, bet) => bet / (pot + 2 * bet); // pagar / bote final
const callEV = (eq, pot, bet) => eq * (pot + bet) - (1 - eq) * bet;
const foldNeeded = (pot, bet) => bet / (pot + bet); // lo que tu farol necesita que foldeen
const mdf = (pot, bet) => pot / (pot + bet);
const bluffShare = (pot, bet) => bet / (pot + 2 * bet); // proporción de faroles en el river
const hitOne = (outs, unseen) => outs / unseen;
const hitTwo = (outs, unseen) => 1 - (unseen - outs) * (unseen - outs - 1) / (unseen * (unseen - 1));
const rule = (outs, two) => two ? (outs > 8 ? outs * 4 - (outs - 8) : outs * 4) : outs * 2;

// ---------- orden de las 169 manos por fuerza (equidad contra una mano al azar, calculado con este motor) ----------
const ORDER = 'AA,KK,QQ,JJ,TT,99,88,AKs,77,AQs,AKo,AJs,ATs,AQo,AJo,KQs,66,A9s,KJs,ATo,A8s,KTs,KQo,A7s,A9o,KJo,QJs,55,A8o,A6s,A5s,K9s,KTo,QTs,A4s,A7o,K8s,A3s,QJo,K9o,A5o,A6o,A2s,K7s,Q9s,QTo,JTs,44,K6s,A4o,K8o,Q8s,K5s,J9s,Q9o,A3o,K7o,JTo,K4s,A2o,Q7s,T9s,K3s,K6o,J8s,Q6s,Q8o,33,J9o,K2s,K5o,Q5s,T8s,K4o,J7s,Q7o,T9o,Q4s,K3o,J8o,Q6o,98s,Q3s,J6s,22,T7s,K2o,Q2s,Q5o,T8o,J5s,J7o,97s,Q4o,J4s,T6s,Q3o,87s,T7o,J3s,J6o,98o,96s,J2s,T5s,J5o,Q2o,T4s,J4o,86s,97o,95s,T6o,T3s,J3o,76s,T2s,87o,85s,96o,J2o,T5o,94s,86o,T4o,75s,93s,65s,84s,T3o,95o,76o,92s,74s,T2o,85o,64s,54s,94o,83s,75o,82s,65o,63s,93o,73s,53s,84o,92o,43s,54o,74o,72s,64o,62s,52s,83o,82o,42s,73o,63o,32s,53o,43o,62o,52o,72o,42o,32o'.split(',');

const Motor = {
  RANKS, SUITS, SYM, APPR, card, cstr, rankOf, suitOf, evalN, catOf, CATS, COMBOS, CIDX, CELL, CELLS, cellName, cellOfName, comboName,
  parseRange, rangeText, countRange, liveCombos, deadOf, choose, equityJob, runSync, classify, boardBreakdown, MADE, DRAWS, STRONG, PAIR,
  outsJob, potOdds, callEV, foldNeeded, mdf, bluffShare, hitOne, hitTwo, rule, ORDER
};
if (typeof module !== 'undefined' && module.exports) module.exports = Motor; else root.Motor = Motor;
})(typeof self !== 'undefined' ? self : this);
