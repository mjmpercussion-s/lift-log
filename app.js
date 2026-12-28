'use strict';
/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const copy = o => JSON.parse(JSON.stringify(o));
const val = x => { if (x === '' || x == null) return null; const n = parseFloat(String(x).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100);
const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
// "90" = 90 seconds, "130" = 1:30, "1:30" = 1:30
const secs = x => { x = String(x ?? '').trim(); if (!x) return null; if (x.includes(':')) return x.split(':').reduce((a, b) => a * 60 + (+b || 0), 0); const n = parseInt(x, 10); return !Number.isFinite(n) || n < 0 ? null : n < 100 ? n : Math.floor(n / 10000) * 3600 + Math.floor(n / 100) % 100 * 60 + n % 100; };
const day = t => new Date(t).toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
let toastT; const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 3200); };

/* ---------- Saved data (this phone first) ---------- */
const KEY = 'liftlog.data', AKEY = 'liftlog.active';
const FIELDS = ['w', 'r', 'd', 's', 'p']; // weight, reps, distance, seconds, RPE
const fresh = () => ({v: 1, custom: [], over: {}, routines: [], workouts: [], body: [], set: {unit: 'lb', dist: 'mi', bunit: 'lb', rest: 90, awake: true, sound: true, url: '', key: ''}, changed: 0, synced: 0});
const arr = x => Array.isArray(x) ? x : [];
const cleanSet = s => { const o = {t: ['N', 'W', 'D', 'F'].includes(s?.t) ? s.t : 'N'}; for (const f of FIELDS) { const n = val(s?.[f]); if (n != null) o[f] = n; } if (s?.ok) o.ok = 1; return o; };
const TAGS = {core: 'CORE', supp: 'SUPPLEMENTAL', none: 'none'};
const cleanEx = e => ({x: String(e.x), rest: Math.max(0, +e.rest || 0), note: String(e.note || ''), ...(TAGS[e.tag] ? {tag: e.tag} : {}), sets: arr(e.sets).map(cleanSet)});
function clean(o) {
  const f = fresh(); if (!o || typeof o !== 'object') return f;
  f.custom = arr(o.custom).filter(c => c && c.id && c.n).map(c => ({id: String(c.id), n: String(c.n), m: String(c.m || 'other'), e: String(c.e || 'other'), k: KINDS[c.k] ? c.k : 'wr'}));
  for (const [k, v] of Object.entries(o.over || {})) if (v && typeof v === 'object') { const q = {}; if (KINDS[v.k]) q.k = v.k; if (Number.isFinite(v.rest)) q.rest = v.rest; if (v.u === 'kg' || v.u === 'lb') q.u = v.u; if (+v.step > 0) q.step = +v.step; f.over[k] = q; }
  f.routines = arr(o.routines).filter(r => r && r.id).map(r => ({id: String(r.id), name: String(r.name || 'Routine'), mode: r.mode === 'preset' ? 'preset' : 'last', ex: arr(r.ex).map(cleanEx)}));
  f.workouts = arr(o.workouts).filter(w => w && w.id && +w.start).map(w => ({id: String(w.id), name: String(w.name || 'Workout'), rid: w.rid || null, start: +w.start, end: +w.end || +w.start, ex: arr(w.ex).map(cleanEx)})).sort((a, b) => b.start - a.start);
  f.body = arr(o.body).filter(b => b && +b.t && +b.w > 0).map(b => ({t: +b.t, w: +b.w})).sort((a, b) => b.t - a.t);
  Object.assign(f.set, o.set || {});
  // Older versions had one setting for all units
  const kg = f.set.unit === 'kg'; f.set.unit = kg ? 'kg' : 'lb'; if (!['mi', 'km'].includes(o.set?.dist)) f.set.dist = kg ? 'km' : 'mi'; if (!['lb', 'kg'].includes(o.set?.bunit)) f.set.bunit = f.set.unit;
  f.changed = +o.changed || 0; f.synced = +o.synced || 0;
  return f;
}
const KINDS = {wr: 'Weight and reps', r: 'Reps (added weight optional)', t: 'Time', dt: 'Distance and time'};
let S, A = null, loadBad = false;
try { S = clean(JSON.parse(localStorage.getItem(KEY))); }
catch (e) { S = fresh(); loadBad = true; try { localStorage.setItem(KEY + '.damaged', localStorage.getItem(KEY)); } catch (_) {} }
try { A = JSON.parse(localStorage.getItem(AKEY)); if (A) A.ex = arr(A.ex).map((e, i) => ({...cleanEx(e), hint: arr(e.hint)})); } catch (e) { A = null; }
function put(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Phone storage is full. Export a backup now.'); return false; } }
function save() { S.changed = Date.now(); const ok = put(KEY, S); clearTimeout(save.t); save.t = setTimeout(push, 2500); return ok; }
const saveA = () => put(AKEY, A);

/* ---------- Looks ---------- */
// Every look has a dark and a light background. `mode` is auto (follow the phone), light or dark.
const BGS = {board: ['Black', '#0f0f10'], chalk: ['Chalkboard green', '#26302d'], navy: ['Navy', '#0e1526']};
const BGL = {white: ['White', '#ffffff'], gray: ['Light gray', '#e9eaec'], sky: ['Light blue', '#e3edf8'], sage: ['Light green', '#e6eee6'], paper: ['Notebook paper', '#ece6d6']};
const MODES = {auto: 'Follow phone', light: 'Light', dark: 'Dark'};
const ACS = {yellow: '#ffde1a', orange: '#ff9f43', peach: '#f6c9b8', green: '#6fe39a', blue: '#7cc4ff', pink: '#ff9ad1', white: '#f4f4f4'};
// Darker versions of the same colors, readable on light backgrounds
const ACP = {yellow: '#17181a', orange: '#964300', peach: '#963d25', green: '#19603a', blue: '#1b4d8c', pink: '#952662', white: '#33363d'};
const lightQ = matchMedia('(prefers-color-scheme: light)'), isLight = () => S.set.mode === 'light' || (S.set.mode !== 'dark' && lightQ.matches);
const accOf = k => (isLight() ? ACP : ACS)[k];
// Yellow, orange and peach turn muddy when darkened, so their buttons stay bright on light backgrounds
const fillOf = k => isLight() && !['yellow', 'orange', 'peach'].includes(k) ? ACP[k] : ACS[k], inkOf = k => fillOf(k) === ACP[k] ? '#fff' : '#111';
const FONTS = {board: 'Scoreboard', plain: 'Plain', chalk: 'Chalk titles', pencil: 'Pencil titles'};
// dark background, light background, highlight, font
const LOOKS = {Scoreboard: ['board', 'white', 'yellow', 'board'], Chalkboard: ['chalk', 'sage', 'peach', 'chalk'], Notebook: ['board', 'paper', 'blue', 'pencil'], Blue: ['navy', 'sky', 'blue', 'board'], Simple: ['board', 'gray', 'white', 'plain']};
const lookOn = l => l[0] === S.set.bg && l[1] === S.set.bgl && l[2] === S.set.ac && l[3] === S.set.font;
function dress() {
  const s = S.set, r = document.documentElement, has = (o, k, d) => Object.hasOwn(o, k) ? k : d;
  s.mode = has(MODES, s.mode, 'auto'); s.bg = has(BGS, s.bg, 'board'); s.bgl = has(BGL, s.bgl, 'white'); s.ac = has(ACS, s.ac, 'yellow'); s.font = has(FONTS, s.font, 'board');
  const L = isLight(); r.dataset.mode = L ? 'light' : 'dark'; r.dataset.bg = L ? s.bgl : s.bg; r.dataset.font = s.font; r.style.setProperty('--ac', accOf(s.ac)); r.style.setProperty('--fill', fillOf(s.ac)); r.style.setProperty('--acink', inkOf(s.ac)); $('meta[name=theme-color]').content = (L ? BGL[s.bgl] : BGS[s.bg])[1];
}
// The phone switched between light and dark: recolor without redrawing, so nothing being typed is lost
lightQ.addEventListener('change', () => { dress(); document.querySelectorAll('.sw button').forEach(b => b.style.background = fillOf(b.dataset.n)); });

/* ---------- Exercises ---------- */
const BASE = new Map(LIB.map(a => [a[0], {id: a[0], n: a[1], m: a[2], e: a[3], k: a[4], m2: a[5], how: a[6]}]));
function EX(id) { const b = BASE.get(id) || S.custom.find(c => c.id === id) || {id, n: 'Deleted exercise', m: 'other', e: 'other', k: 'wr'}; const o = S.over[id]; return o && o.k ? {...b, k: o.k} : b; }
const allEx = () => [...S.custom.map(c => EX(c.id)), ...LIB.map(a => EX(a[0]))];
const restFor = id => S.over[id]?.rest ?? S.set.rest;
const setOver = (id, o) => { S.over[id] = {...S.over[id], ...o}; };
const usage = () => { const u = {}; for (const w of S.workouts) for (const e of w.ex) u[e.x] = (u[e.x] || 0) + 1; return u; };
const lastOf = (id, skip) => { for (const w of S.workouts) if (w.id !== skip) { const s = w.ex.filter(e => e.x === id).flatMap(e => e.sets); if (s.length) return s; } return null; };
const sessions = id => S.workouts.map(w => ({w, sets: w.ex.filter(e => e.x === id).flatMap(e => e.sets)})).filter(x => x.sets.length);
// Weights are always stored in pounds and distances in miles, then converted for display, so switching units never changes your data
// Lifting weight, distance and body weight each have their own unit. BW stands in for an exercise id.
const BW = '*body', U = id => id === BW ? S.set.bunit : (id && S.over[id]?.u) || S.set.unit, DU = () => S.set.dist;
const LB = 2.2046226218, KM = 1.609344;
const out = (f, v, id) => v == null ? v : f === 'w' && U(id) === 'kg' ? v / LB : f === 'd' && DU() === 'km' ? v * KM : v;
const into = (f, v, id) => v == null ? v : f === 'w' && U(id) === 'kg' ? v * LB : f === 'd' && DU() === 'km' ? v / KM : v;
const wt = (v, id) => `${fmt(out('w', v, id))} ${U(id)}`;
const oneRM = s => s.w && s.r && s.r <= 15 ? (s.r === 1 ? s.w : s.w * (1 + s.r / 30)) : 0;
const COL = {w: id => U(id), r: () => 'reps', d: () => DU(), s: () => 'time', p: () => 'RPE'};
const colsOf = k => ({wr: ['w', 'r'], r: ['w', 'r'], t: ['s'], dt: ['d', 's']})[k];
const show = (f, v, id) => v == null ? '' : f === 's' ? clock(v) : fmt(out(f, v, id));
function setText(s, k, id) {
  const p = [];
  if (k === 'wr' || k === 'r') p.push(s.w != null && (s.w || k === 'wr') ? `${k === 'r' ? '+' : ''}${fmt(out('w', s.w, id))} × ${fmt(s.r) || '–'}` : `${fmt(s.r) || '–'} reps`);
  else { if (s.d != null) p.push(`${fmt(out('d', s.d))} ${DU()}`); if (s.s != null) p.push(clock(s.s)); }
  return (p.join(', ') || '–') + (s.p ? ` @${fmt(s.p)}` : '');
}
// Each measure: [name, score of one set, how to show it]
const MEAS = {
  wr: [['Estimated 1-rep max', oneRM, (v, id) => `${Math.round(out('w', v, id))} ${U(id)}`], ['Heaviest weight', s => s.r ? s.w || 0 : 0, wt]],
  r: [['Most reps', s => s.r || 0, v => `${fmt(v)} reps`], ['Most added weight', s => s.r ? s.w || 0 : 0, wt]],
  t: [['Longest time', s => s.s || 0, clock]], dt: [['Longest distance', s => s.d || 0, v => `${fmt(out('d', v))} ${DU()}`], ['Longest time', s => s.s || 0, clock]]};
const best = (sets, f) => Math.max(0, ...sets.filter(s => s.t !== 'W').map(f));
const volume = w => w.ex.reduce((a, e) => a + (EX(e.x).k === 'wr' || EX(e.x).k === 'r' ? e.sets.reduce((b, s) => b + (s.t === 'W' ? 0 : (s.w || 0) * (s.r || 0)), 0) : 0), 0);

/* ---------- Screens ---------- */
let V = {s: 'home'}, stack = [], sheetOpen = false, guard = false;
const TABS = [['home', 'Workout'], ['history', 'History'], ['exercises', 'Exercises'], ['settings', 'Settings']];
function go(s, o = {}) { if (V.s !== s || o.id !== V.id) stack.push({...V, y: scrollY}); V = {s, ...o}; render(); scrollTo(0, 0); arm(); }
function tab(s) { stack = s === 'home' ? [] : [{s: 'home'}]; V = {s}; render(); scrollTo(0, 0); arm(); }
function back() { const p = stack.pop() || {s: 'home'}; V = p; render(); scrollTo(0, p.y || 0); }
// Android's back button: close a pop-up first, then go back one screen
function arm() { if (!guard && (sheetOpen || V.s !== 'home')) { history.pushState(1, ''); guard = true; } }
addEventListener('popstate', () => { guard = false; if (sheetOpen) closeSheet(); else if (V.s !== 'home') leave(); arm(); });
function leave() { if (V.s === 'pick') { pickDone = null; } if (V.s === 'routine' && R) return askLeaveRoutine(); if (V.s === 'edit') return askLeaveEdit(); if (LIST[V.s] && paired()) stack.pop(); back(); }
function sheet(h) { $('#sheet').innerHTML = h; $('#shade').classList.add('on'); sheetOpen = true; arm(); $('#sheet').scrollTop = 0; }
function closeSheet() { $('#shade').classList.remove('on'); sheetOpen = false; if (document.activeElement) document.activeElement.blur(); }
let askYes = null;
function ask(title, text, yes, fn, bad) { askYes = fn; sheet(`<h3>${esc(title)}</h3><p class="dim">${esc(text)}</p><button class="${bad ? 'bad' : 'pri'}" data-a="yes">${esc(yes)}</button><button data-a="close">Cancel</button>`); }
const SCREENS = {};
// Wide screens (Fold open): these tabs show their list on the left and the tapped item on the right
const LIST = {exercise: 'exercises', workout: 'history'}, DETAIL = {exercises: 'exercise', history: 'workout'};
const paired = () => wideQ.matches && !!(DETAIL[V.s] || (LIST[V.s] && stack[stack.length - 1]?.s === LIST[V.s]));
const openIn = (s, id) => { if (!paired() || (V.s !== s && DETAIL[V.s] !== s)) return go(s, {id}); if (V.s !== s) stack.push({...V, y: 0}); V = {s, id}; render(); arm(); };
const duo = (list, detail) => `<div class="duo"><div class="pane">${list}</div><div class="pane">${detail}</div></div>`;
const listTop = () => { scrollTo(0, 0); const e = $('.pane'); if (e) e.scrollTop = 0; };
let duoKey = '', duoId = '';
function render() {
  const pan = [...document.querySelectorAll('.duo>.pane')].map(e => [e.scrollTop, e.querySelector('.chips')?.scrollLeft || 0]);
  const pk = paired() ? DETAIL[V.s] || V.s : '';
  $('#app').innerHTML = SCREENS[V.s]();
  if (pk && pk === duoKey && pan.length) document.querySelectorAll('.duo>.pane').forEach((e, i) => { if (i && V.id !== duoId) return; e.scrollTop = pan[i][0]; const c = e.querySelector('.chips'); if (c) c.scrollLeft = pan[i][1]; });
  duoKey = pk; duoId = V.id;
  const cur = {active: 'home', routine: 'home', summary: 'home', body: 'home', workout: 'history', edit: 'history', exercise: 'exercises'}[V.s] || V.s;
  $('nav').innerHTML = V.s === 'pick' ? '' : TABS.map(t => `<button data-a="tab" data-s="${t[0]}" class="${cur === t[0] ? 'on' : ''}">${t[1]}</button>`).join('');
  tick();
}
const topBar = (t, right = '') => `<div class="top"><button data-a="back" aria-label="Back">←</button><h1>${esc(t)}</h1>${right}</div>`;
const exList = ex => ex.map(e => EX(e.x).n).join(', ');

SCREENS.home = () => `<div class="brand"><h1>Dear Deadlift,</h1><svg viewBox="0 0 218 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C38 2.5 71 7 108 4.2S178 6.4 216 3.4"/></svg><div class="dim">Your training log</div></div>
${loadBad ? '<div class="card bad">Your saved data could not be read. The damaged copy was kept. Restore from a backup in Settings before logging anything new.</div>' : ''}
<button class="pri wide" data-a="${A ? 'resume' : 'startEmpty'}">${A ? 'Continue current workout' : 'Start empty workout'}</button>
<div class="row"><h2 class="g">Routines</h2><button class="ghost" data-a="newRoutine">+ New routine</button></div>
${S.routines.length ? `<div class="cols">${S.routines.map(r => `<div class="card"><div class="row"><h3 class="g">${esc(r.name)}</h3><button data-a="routineMenu" data-id="${esc(r.id)}" aria-label="Options for ${esc(r.name)}">⋯</button></div>
<p class="dim sm">${esc(exList(r.ex)) || 'No exercises yet'}</p><button class="pri wide" data-a="startRoutine" data-id="${esc(r.id)}">Start</button></div>`).join('')}</div>`
: `<div class="card"><p>No routines yet. Make one here, or import your Hevy workouts in Settings and turn past workouts into routines.</p></div>`}
<h2>Body weight</h2><button class="card" data-a="body">${S.body[0] ? `<b class="num">${wt(S.body[0].w, BW)}</b> <span class="dim">on ${day(S.body[0].t)}</span>` : 'Log your body weight'}</button>`;

/* ---------- Set table, shared by workouts, routines and edits ---------- */
// ctx: 'a' = live workout, 'r' = routine editor, 'e' = editing an old workout
const target = c => c === 'a' ? A : c === 'r' ? R : E;
function setRow(c, e, i, j) {
  const s = e.sets[j], k = EX(e.x).k, cols = colsOf(k), h = c === 'a' ? (e.hint[j] || {}) : {};
  const n = e.sets.slice(0, j + 1).filter(x => x.t !== 'W').length;
  const prev = c === 'a' ? (e.prev ||= lastOf(e.x) || []) : [];
  const grid = `grid-template-columns:38px ${c === 'a' ? 'minmax(58px,1.2fr) ' : ''}${cols.map(() => 'minmax(0,1fr)').join(' ')} 48px ${c === 'a' ? '46px' : '40px'}`;
  const inp = f => `<input inputmode="${f === 's' || f === 'r' ? 'numeric' : 'decimal'}" data-in="${f}" aria-label="${COL[f](e.x)}" value="${esc(show(f, s[f], e.x))}" placeholder="${esc(show(f, h[f], e.x) || '–')}">`;
  const row = `<div class="sg num ${s.ok && c === 'a' ? 'ok' : ''}" style="${grid}" data-c="${c}" data-i="${i}" data-j="${j}">
<button class="ty ${s.t}" data-a="setType" aria-label="Set type">${s.t === 'N' ? n : s.t}</button>${c === 'a' ? `<button class="pv" data-a="usePrev">${prev[j] ? esc(setText(prev[j], k, e.x)) : '–'}</button>` : ''}${cols.map(inp).join('')}
<select data-in="p" aria-label="RPE"><option value="">${h.p ? '@' + fmt(h.p) : '–'}</option>${[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(v => `<option ${s.p === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
${c === 'a' ? `<button class="ck" data-a="check" aria-label="Set done" aria-pressed="${!!s.ok}">✓</button>` : `<button data-a="delSet" aria-label="Remove set">×</button>`}</div>`;
  return (j ? '' : `<div class="sg hd" style="${grid}"><span>Set</span>${c === 'a' ? '<span>Previous</span>' : ''}${cols.map(f => `<span>${f === 'w' && k === 'r' ? '+' : ''}${COL[f](e.x)}</span>`).join('')}<span>RPE</span><span></span></div>`) + row;
}
const exCard = (c, e, i) => `<div class="card" data-c="${c}" data-i="${i}"><div class="row"><h3 class="g">${esc(EX(e.x).n)}</h3><button data-a="exMenu" aria-label="Options for ${esc(EX(e.x).n)}">⋯</button></div>
${c === 'e' ? '' : `<button class="ghost sm" data-a="restMenu">Rest: ${e.rest ? clock(e.rest) : 'off'}</button>`}${e.note ? `<p class="dim sm nt" data-a="noteTog">${esc(e.note)}</p>` : ''}
${e.sets.map((s, j) => setRow(c, e, i, j)).join('')}<button class="wide" style="margin-top:8px" data-a="addSet">+ Add set</button></div>`;
const refreshCard = (c, i) => { if (c === 'a' && !S.set.table) { const y = scrollY; render(); scrollTo(0, y); return; } const el = $(`.card[data-c="${c}"][data-i="${i}"]`); if (el) el.outerHTML = exCard(c, target(c).ex[i], i); };
const saveCtx = c => { if (c === 'a') saveA(); };

/* ---------- Live workout ---------- */
const wideQ = matchMedia('(min-width:680px)'); wideQ.addEventListener('change', () => { if (V.s === 'active' || DETAIL[V.s] || LIST[V.s]) render(); });
let sel = null; // set picked by hand in the big view; otherwise the first one not done
const tagOf = e => e.tag === 'none' ? '' : e.tag || (/\bSUPPLEMENTAL\b/.test(e.note) ? 'supp' : /\bCORE\b/.test(e.note) ? 'core' : '');
const doneN = e => e.sets.filter(s => s.ok).length, allDone = e => e.sets.length > 0 && doneN(e) === e.sets.length;
const skipped = e => !!A.short && tagOf(e) === 'supp' && !doneN(e);
const isTodo = e => !skipped(e) && !allDone(e);
function curEx() { if (!(A.cur >= 0 && A.cur < A.ex.length) || skipped(A.ex[A.cur])) { const i = A.ex.findIndex(isTodo); A.cur = i >= 0 ? i : A.ex.findIndex(e => !skipped(e)); } return A.cur; }
function curSet(e) { if (sel != null && e.sets[sel]) return sel; const j = e.sets.findIndex(s => !s.ok); return j >= 0 ? j : e.sets.length - 1; }
SCREENS.active = () => { if (!A) return SCREENS.home(); const supp = A.ex.some(e => tagOf(e) === 'supp'), hid = A.ex.filter(skipped).length;
  return `<div class="stick"><div class="row"><button data-a="back" aria-label="Back">←</button><div class="g"><b>${esc(A.name)}</b><div class="dim sm num" id="el"></div></div><button class="pri" data-a="finish">Finish</button></div></div>
<div class="chips"><button data-a="short" class="${A.short ? 'on' : ''}" aria-pressed="${!!A.short}">Short on time${A.short ? ' ✓' : ''}</button><button data-a="tableTog">${S.set.table ? 'Big view' : 'Table view'}</button><button data-a="aMenu" aria-label="Workout options">⋯</button></div>
${S.set.table ? `<div class="cols">${A.ex.map((e, i) => skipped(e) ? '' : exCard('a', e, i)).join('')}</div>` : liveHtml()}
${hid ? `<button class="wide dim" style="margin-top:10px" data-a="short">${hid} supplemental exercise${hid > 1 ? 's' : ''} hidden for today. Show</button>` : ''}
<button class="pri wide" style="margin-top:14px" data-a="addEx" data-c="a">+ Add exercise</button>`; };
function liveHtml() {
  const c = curEx(), next = A.ex.findIndex((e, i) => i > c && isTodo(e)), two = wideQ.matches, L = A.ex.map((e, i) => skipped(e) ? '' : i === c && !two ? bigCard(e, i) : mini(e, i, i === c, i === next)).join('');
  return c < 0 ? '' : two ? `<div class="live two"><div class="lst">${L}</div>${bigCard(A.ex[c], c)}</div>` : `<div class="live">${L}</div>`;
}
const tagHtml = e => tagOf(e) ? `<span class="tag">${tagOf(e) === 'supp' ? 'EXTRA' : 'CORE'}</span>` : '';
function mini(e, i, on, next) {
  const n = e.sets.length, d = doneN(e), ws = [...new Set(e.sets.map((s, j) => s.w ?? e.hint[j]?.w).filter(v => v))], lo = Math.min(...ws), hi = Math.max(...ws);
  return `<button class="mini ${on ? 'sel' : ''}" data-a="focusEx" data-n="${i}"><span class="row"><b class="g">${esc(EX(e.x).n)}${allDone(e) ? ' ✓' : ''}</b><span class="dim">${tagHtml(e)}</span></span><span class="dim">${next ? 'Next · ' : ''}${d ? d === n ? `${n} set${n > 1 ? 's' : ''} done` : `${d} of ${n} sets` : `${n} set${n === 1 ? '' : 's'}`}${ws.length ? ` · ${lo === hi ? '' : fmt(out('w', lo, e.x)) + '–'}${wt(hi, e.x)}` : ''}</span></button>`;
}
const numStyle = v => { const n = Math.max(1, String(v).length); return `width:${(n * (S.set.font === 'plain' ? 0.62 : 0.5) + 0.12).toFixed(2)}em;font-size:${n <= 3 ? 82 : n === 4 ? 68 : n === 5 ? 56 : 44}px`; };
const BIGL = {w: 'Weight', r: 'Reps', d: 'Distance', s: 'Time (min:sec)'};
function bigCard(e, i) {
  const x = EX(e.x), j = curSet(e), s = e.sets[j], h = e.hint[j] || {}, lab = k => e.sets[k].t === 'N' ? e.sets.slice(0, k + 1).filter(y => y.t !== 'W').length : e.sets[k].t;
  const top = `<div class="row"><h3 class="g">${esc(x.n)}</h3>${tagHtml(e)}<button data-a="exMenu" aria-label="Options for ${esc(x.n)}">⋯</button></div>${e.note ? `<p class="dim sm nt" data-a="noteTog">${esc(e.note)}</p>` : ''}`;
  if (!s) return `<div class="cur card-a" data-c="a" data-i="${i}">${top}<button class="wide" data-a="addSet">+ Add set</button></div>`;
  const t = tip(e, j), aim = goal(e, j), name = {N: `set ${lab(j)}`, W: 'warm-up', D: 'drop set', F: 'set to failure'}[s.t], half = s.p && s.p % 1, lo = aim && aim[0] < 6 && !(s.p >= Math.floor(aim[0]) + 5) ? Math.floor(aim[0]) : 6;
  const row = f => { const v = show(f, s[f], e.x), g = show(f, h[f], e.x) || '0'; return `<div class="lbl">${f === 'w' && x.k === 'r' ? 'Added weight' : BIGL[f]}</div><div class="big"><button data-a="step" data-f="${f}" data-n="-1" aria-label="Less ${COL[f](e.x)}">−</button><label><input data-in="${f}" inputmode="${f === 's' || f === 'r' ? 'numeric' : 'decimal'}" aria-label="${COL[f](e.x)}" value="${esc(v)}" placeholder="${esc(g)}" style="${numStyle(v || g)}">${f === 'w' || f === 'd' ? COL[f](e.x) : ''}</label><button data-a="step" data-f="${f}" data-n="1" aria-label="More ${COL[f](e.x)}">+</button></div>`; };
  return `<div class="cur card-a" data-c="a" data-i="${i}">${top}
<div class="sch">${e.sets.map((q, k) => `<button data-a="selSet" data-n="${k}" class="${q.ok ? 'ok' : ''} ${k === j ? 'on' : ''}" aria-label="Set ${k + 1}${q.ok ? ', done' : ''}">${{N: `Set ${lab(k)}`, W: 'Warm-up', D: 'Drop set', F: 'To failure'}[q.t]}${q.ok ? ' ✓' : ''}</button>`).join('')}<button class="add" data-a="addSet">+ Set</button></div>
<div data-j="${j}">${colsOf(x.k).map(row).join('')}
${t ? `<button class="tip" data-a="${t.use ? 'useTip' : 'none'}">${t.aim ? `<b>${esc(t.aim)}</b> ` : ''}${esc(t.text)}${t.use ? ' <u>Use it</u>' : ''}</button>` : ''}
<div class="rpe"><span class="dim sm">RPE</span>${[0, 1, 2, 3, 4].map(n => lo + n).map(v => `<button data-a="rpe" data-n="${v}" class="${s.p && Math.floor(s.p) === v ? 'on' : aim && v >= Math.floor(aim[0]) && v <= aim[1] ? 'aim' : ''}">${s.p && half && Math.floor(s.p) === v ? fmt(s.p) : v}</button>`).join('')}<button data-a="rpe" data-n="half" class="${half ? 'on' : ''}" aria-label="Add a half">+½</button></div>
<button class="wide go ${s.ok ? '' : 'pri'}" data-a="check">${s.ok ? `Undo ${name}` : `Done with ${name}`}</button>
<div class="row"><button class="ghost sm" data-a="restMenu">Rest: ${e.rest ? clock(e.rest) : 'off'}</button><span class="g"></span><button class="ghost sm" data-a="setType">Set type</button></div></div></div>`;
}
/* RPE coaching. Targets come from the routine's own RPE, or from the exercise note ("first working set RPE 8"). */
function goal(e, j) {
  const s = e.sets[j]; if (s.t === 'D' || s.t === 'F') return null; if (e.hint[j]?.p) return [e.hint[j].p, e.hint[j].p];
  const num = m => m && [+m[1], +(m[2] || m[1])], R = '[^.]*?RPE\\s*(\\d+(?:\\.5)?)(?:\\s*[–-]\\s*(\\d+(?:\\.5)?))?', get = p => num(e.note.match(new RegExp(p + R, 'i')));
  if (s.t === 'W') return get('warm-?up sets?');
  const n = e.sets.slice(0, j + 1).filter(q => q.t === 'N').length, O = ['first', 'second', 'third', 'fourth', 'fifth'];
  for (let k = Math.min(n, 5); k > 0; k--) { const g = get(`${O[k - 1]} working set`); if (g) return g; }
  return get('goal effort:\\s*');
}
const rng = g => g[0] === g[1] ? fmt(g[0]) : `${fmt(g[0])}–${fmt(g[1])}`;
const stepOf = id => S.over[id]?.step || (U(id) === 'kg' ? 2.5 : 5);
function tip(e, j) {
  const s = e.sets[j], g = goal(e, j), k = EX(e.x).k, p = (e.prev ||= lastOf(e.x) || [])[j], aim = g ? `Aim for RPE ${rng(g)}.` : '';
  if (s.ok) return null;
  if (!p || (p.t === 'W') !== (s.t === 'W')) return aim ? {aim, text: ''} : null;
  const last = `Last time: ${setText({...p, p: null}, k, e.x)}${p.p ? ` at RPE ${fmt(p.p)}` : ''}.`;
  if (!g || !p.p || s.t !== 'N' || (k !== 'wr' && k !== 'r') || !p.r) return {aim, text: last};
  const d = p.p < g[0] ? g[0] - p.p : p.p > g[1] ? g[1] - p.p : 0, repsOnly = k === 'r' || /add reps before load|progress gradually/i.test(e.note), up = v => into('w', Math.max(0, Math.round((out('w', p.w || 0, e.x) + v * stepOf(e.x)) * 100) / 100), e.x);
  if (d <= -1.5 && k === 'wr' && p.w) return {aim, text: `${last} That was harder than the goal. Try ${wt(up(-1), e.x)}.`, use: {w: up(-1), r: p.r}};
  if (d < 0) return {aim, text: `${last} Match it.`, use: {w: p.w, r: p.r}};
  if (!repsOnly && p.w && (d >= 2 || (d >= 1 && p.r >= 12))) return {aim, text: `${last} That was easy. Try ${wt(up(1), e.x)}.`, use: {w: up(1), r: p.r}};
  return {aim, text: `${last} Try for ${p.r + 1} reps.`, use: {w: p.w, r: p.r + 1}};
}
function toCur() { const el = $('.cur'); if (el && !wideQ.matches) el.scrollIntoView({block: 'start', behavior: 'smooth'}); }
function makeActiveEx(x, preset, mode, rest, note) {
  const last = lastOf(x) || [], sets = preset?.length ? preset : last.length ? last : [{}, {}, {}], hint = [];
  const out = sets.map((s, j) => {
    const l = last[j] || last[last.length - 1] || {}, h = {};
    for (const f of ['w', 'r', 'd', 's']) { const a = mode === 'preset' ? s[f] : l[f], b = mode === 'preset' ? l[f] : s[f]; if ((a ?? b) != null) h[f] = a ?? b; }
    if (s.p && preset) h.p = s.p;
    hint.push(h); return {t: s.t || 'N'};
  });
  return {x, rest: rest ?? restFor(x), note: note || '', sets: out, hint};
}
function startWorkout(name, rid, ex) { unlockSound(); sel = null; A = {id: uid(), name, rid, start: Date.now(), ex}; saveA(); wake(); go('active'); }
function startRoutine(id) { const r = S.routines.find(r => r.id === id); if (r) startWorkout(r.name, r.id, r.ex.map(e => ({...makeActiveEx(e.x, e.sets, r.mode, e.rest, e.note), ...(e.tag ? {tag: e.tag} : {})}))); }
const HARD = {wr: ['r'], r: ['r'], t: ['s'], dt: []};
function check(i, j) {
  const e = A.ex[i], s = e.sets[j], k = EX(e.x).k, h = e.hint[j] || {};
  if (s.ok) { delete s.ok; saveA(); refreshCard('a', i); return; }
  for (const f of colsOf(k)) if (s[f] == null && h[f] != null) s[f] = h[f];
  if (HARD[k].some(f => s[f] == null) || (k === 'dt' && s.d == null && s.s == null)) { saveA(); refreshCard('a', i); return toast(k === 't' ? 'Enter a time first' : k === 'dt' ? 'Enter a distance or time first' : 'Enter reps first'); }
  s.ok = 1; sel = null; unlockSound();
  let moved = false; if (!S.set.table && allDone(e)) { let n = A.ex.findIndex((q, k) => k > i && isTodo(q)); if (n < 0) n = A.ex.findIndex(isTodo); if (n >= 0) { A.cur = n; moved = true; } }
  saveA(); refreshCard('a', i); if (moved) toCur(); else if (!A.ex.some(isTodo)) toast('All sets done. Tap Finish to save.');
  if (e.rest && A.ex.some(isTodo)) startRest(e.rest); else stopRest();
}
function finish() {
  const done = A.ex.reduce((n, e) => n + e.sets.filter(s => s.ok).length, 0), open = A.ex.reduce((n, e) => n + (skipped(e) ? 0 : e.sets.filter(s => !s.ok).length), 0);
  if (!done) return ask('No sets checked off', 'There is nothing to save yet. Discard this workout?', 'Discard workout', discard, true);
  ask('Finish workout?', open ? `${open} set${open > 1 ? 's are' : ' is'} not checked off and won't be saved.` : `All ${done} sets are done.`, 'Finish and save', doFinish);
}
function discard() { A = null; saveA(); stopRest(); unwake(); stack = []; V = {s: 'home'}; render(); }
let lastDone = null; // the finished workout as planned, for updating its routine
function doFinish() {
  const w = {id: A.id, name: A.name, rid: A.rid, start: A.start, end: Date.now(), ex: A.ex.map(e => ({x: e.x, rest: e.rest, note: e.note, sets: e.sets.filter(s => s.ok).map(({ok, ...s}) => s)})).filter(e => e.sets.length)};
  const prs = [], wins = [];
  for (const id of new Set(w.ex.map(e => e.x))) {
    const old = sessions(id).flatMap(s => s.sets); if (!old.length) continue;
    const now = w.ex.filter(e => e.x === id).flatMap(e => e.sets);
    let win = ''; for (const [n, f, sh] of MEAS[EX(id).k]) { const a = best(old, f), b = best(now, f); if (b > a + 0.01) prs.push(`${EX(id).n}: ${n.toLowerCase()} ${sh(b, id)} (was ${a ? sh(a, id) : 'none'})`), win = `${EX(id).n} (${n.toLowerCase()} ${sh(b, id)})`; }
    if (win) wins.push(win);
  }
  const r = S.routines.find(r => r.id === A.rid), sig = ex => JSON.stringify(ex.map(e => [e.x, e.rest, e.note || '', e.tag || '', e.sets.map(s => s.t)]));
  lastDone = {id: w.id, prs, wins, plan: A.ex.map(cleanEx), changed: !!r && sig(r.ex) !== sig(A.ex), rid: r ? r.id : null, msg: ''};
  S.workouts.unshift(w); S.workouts.sort((a, b) => b.start - a.start);
  if (!save()) { S.workouts = S.workouts.filter(x => x !== w); return; }  // storage full: keep the live workout
  A = null; saveA(); stopRest(); unwake(); stack = [{s: 'home'}]; V = {s: 'summary'}; render(); scrollTo(0, 0);
}
// The finished workout as a short letter, also used for sharing
function letter(w, wins = []) {
  const n = w.ex.reduce((a, e) => a + e.sets.length, 0), m = Math.round((w.end - w.start) / 60000), v = Math.round(out('w', volume(w))), out1 = new Date(w.start).toDateString() === new Date().toDateString() ? 'Today' : `On ${day(w.start)}`;
  const l = [`${out1} I did ${w.name}: ${n} set${n === 1 ? '' : 's'}${m > 0 ? ` in ${m} minute${m === 1 ? '' : 's'}` : ''}${v ? `, ${v.toLocaleString()} ${U()} in total` : ''}.`];
  if (wins.length) l.push(`New best${wins.length > 1 ? 's' : ''}: ${wins.slice(0, 3).join(', ')}${wins.length > 3 ? `, and ${wins.length - 3} more` : ''}.`);
  return ['Dear Deadlift,', ...l];
}
const page = (w, wins) => `<div class="page">${letter(w, wins).map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
SCREENS.summary = () => {
  const w = lastDone && S.workouts.find(w => w.id === lastDone.id); if (!w) return SCREENS.home();
  const r = S.routines.find(r => r.id === lastDone.rid);
  return `<div class="top"><h1>Workout saved</h1><button data-a="share" data-id="${esc(w.id)}">Share</button></div>${page(w, lastDone.wins)}
${lastDone.prs.length ? `<div class="card"><h3>New personal records</h3>${lastDone.prs.map(p => `<p>🏆 ${esc(p)}</p>`).join('')}</div>` : ''}
${lastDone.msg ? `<div class="card">${esc(lastDone.msg)}</div>` : r ? `<div class="card"><h3>${lastDone.changed ? `You changed “${esc(r.name)}”` : 'Routine'}</h3>
<p class="dim">${lastDone.changed ? 'Update the routine to match today\'s exercises, order, sets, rest timers and notes, or keep the original?' : 'Want today\'s numbers to become the routine\'s preset weights and reps?'}</p>
<div class="stack">${lastDone.changed ? '<button class="pri" data-a="updR">Update routine</button><button data-a="keepR">Keep original</button>' : ''}<button data-a="updRV">${lastDone.changed ? 'Update routine and its preset numbers' : 'Update preset numbers'}</button></div></div>`
: '<div class="card"><p>Want to do this workout again?</p><button class="wide" data-a="toRoutine" data-id="' + esc(w.id) + '">Save as a routine</button></div>'}
<button class="pri wide" data-a="tab" data-s="home">Done</button>`;
};
function updateRoutine(numbers) {
  const r = S.routines.find(r => r.id === lastDone.rid); if (!r) return;
  const pool = copy(r.ex);
  r.ex = lastDone.plan.map(e => {
    const at = pool.findIndex(o => o.x === e.x), old = at >= 0 ? pool.splice(at, 1)[0] : null;
    return {x: e.x, rest: e.rest, note: e.note, ...(e.tag ? {tag: e.tag} : {}), sets: e.sets.map((s, j) => { const {ok, ...did} = s, o = old?.sets[j]; return numbers ? (ok ? {...did, ...(o?.p ? {p: o.p} : {p: undefined})} : {...o, t: s.t}) : {...(o || {...did, p: undefined}), t: s.t}; }).map(cleanSet)};
  });
  save(); lastDone.msg = numbers ? 'Routine updated, including preset numbers.' : 'Routine updated.'; render();
}
const stats = w => `<div class="stat"><div><b>${clock((w.end - w.start) / 1000)}</b><span class="dim sm">time</span></div><div><b>${Math.round(out('w', volume(w))).toLocaleString()}</b><span class="dim sm">${U()} lifted</span></div><div><b>${w.ex.reduce((a, e) => a + e.sets.length, 0)}</b><span class="dim sm">sets</span></div></div>`;

/* ---------- Rest timer ---------- */
let rest = null, wl = null, ac = null;
try { rest = JSON.parse(sessionStorage.getItem('liftlog.rest')); } catch (e) {}
const keepRest = () => { try { sessionStorage.setItem('liftlog.rest', JSON.stringify(rest)); } catch (e) {} };
function startRest(n) { rest = {end: Date.now() + n * 1000, len: n, rang: false}; keepRest(); tick(); }
function stopRest() { rest = null; keepRest(); tick(); }
function unlockSound() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
// The Android version will replace this one function with a real phone alarm
function ring() {
  if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 500]);
  if (S.set.sound && ac) for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.28; o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.25); }
}
function tick() {
  const el = $('#rest'), m = $('#mini');
  if (rest) {
    const left = (rest.end - Date.now()) / 1000;
    if (left <= 0 && !rest.rang) { rest.rang = true; keepRest(); if (left > -20) ring(); }
    if (left < -8) { rest = null; keepRest(); }
    else { el.classList.toggle('done', left <= 0); el.querySelector('b').textContent = left > 0 ? clock(Math.ceil(left)) : 'Go!'; el.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, left / rest.len))})`; }
  }
  el.classList.toggle('on', !!rest && V.s !== 'pick');
  if (A && $('#el')) $('#el').textContent = `${clock((Date.now() - A.start) / 1000)} · ${A.ex.reduce((n, e) => n + e.sets.filter(s => s.ok).length, 0)} done`;
  m.style.display = A && !rest && !['active', 'pick', 'home'].includes(V.s) ? 'block' : 'none';
  if (A) m.firstElementChild.textContent = `Back to ${A.name} · ${clock((Date.now() - A.start) / 1000)}`;
}
setInterval(tick, 250);
async function wake() { try { if (A && S.set.awake && !wl && navigator.wakeLock && document.visibilityState === 'visible') { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) {} }
function unwake() { if (wl) wl.release().catch(() => {}); wl = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); tick(); push(); } });
document.addEventListener('pointerdown', () => { if (A) { wake(); unlockSound(); } });

/* ---------- Routine editor ---------- */
let R = null, R0 = '';
function editRoutine(r) { R = copy(r); R0 = JSON.stringify(R); go('routine', {id: r.id}); }
SCREENS.routine = () => !R ? SCREENS.home() : `${topBar(S.routines.some(r => r.id === R.id) ? 'Edit routine' : 'New routine', '<button class="pri" data-a="saveR">Save</button>')}
<label class="f"><span>Name</span><input data-r="name" value="${esc(R.name)}" placeholder="Push day"></label>
<label class="f"><span>Fill in weights and reps from</span><select data-r="mode"><option value="last" ${R.mode === 'last' ? 'selected' : ''}>My last workout</option><option value="preset" ${R.mode === 'preset' ? 'selected' : ''}>The numbers I set here</option></select></label>
<div class="cols">${R.ex.map((e, i) => exCard('r', e, i)).join('')}</div><button class="pri wide" style="margin-top:14px" data-a="addEx" data-c="r">+ Add exercise</button>`;
function saveRoutine() {
  R.name = R.name.trim(); if (!R.name) return toast('Give the routine a name');
  const i = S.routines.findIndex(r => r.id === R.id), r = {...R, ex: R.ex.map(cleanEx)}; i < 0 ? S.routines.push(r) : S.routines[i] = r; save(); R = null; back(); toast('Routine saved');
}
function askLeaveRoutine() { if (JSON.stringify(R) === R0) { R = null; return back(); } ask('Leave without saving?', 'Your changes to this routine will be lost.', 'Leave without saving', () => { R = null; back(); }, true); }

/* ---------- Body weight ---------- */
SCREENS.body = () => `${topBar('Body weight')}<div class="cols"><div class="lst"><div class="card"><label class="f"><span>Today's weight (${U(BW)})</span><input id="bw" inputmode="decimal" placeholder="${S.body[0] ? fmt(out('w', S.body[0].w, BW)) : '–'}"></label><button class="pri wide" data-a="bwAdd">Save</button></div>
${S.body.length > 1 ? `<div class="card"><h3>Body weight over time</h3><p class="dim sm num" id="tip">Tap the chart to see each entry</p>${chart([...S.body].reverse().map(b => ({t: b.t, v: b.w})), v => `${fmt(Math.round(out('w', v, BW) * 10) / 10)} ${U(BW)}`)}</div>` : ''}
</div><div>${S.body.map(b => `<div class="li"><button data-a="none">${day(b.t)} &nbsp; <b class="num">${wt(b.w, BW)}</b></button><button data-a="bwDel" data-t="${b.t}" aria-label="Delete entry">×</button></div>`).join('')}</div></div>`;

/* ---------- History ---------- */
let histN = 30;
const histHtml = on => `<div class="top"><h1>History</h1></div>${S.workouts.length ? `<div class="cols">${S.workouts.slice(0, histN).map(w => `<button class="card ${w.id === on ? 'sel' : ''}" data-a="openW" data-id="${esc(w.id)}"><h3>${esc(w.name)}</h3><span class="dim sm">${day(w.start)} · ${clock((w.end - w.start) / 1000)} · ${Math.round(out('w', volume(w))).toLocaleString()} ${U()}</span><p class="sm">${esc(exList(w.ex))}</p></button>`).join('')}</div>${S.workouts.length > histN ? '<button class="wide" style="margin-top:12px" data-a="more">Show more</button>' : ''}` : '<div class="card"><p>Finished workouts show up here.</p></div>'}`;
const histDuo = () => { const w = S.workouts.find(w => w.id === V.id) || S.workouts[0]; return duo(histHtml(w.id), workoutHtml(w, `<div class="top"><h1>${esc(w.name)}</h1></div>`)); };
SCREENS.history = () => paired() && S.workouts.length ? histDuo() : histHtml();
SCREENS.workout = () => { const w = S.workouts.find(w => w.id === V.id); return !w ? SCREENS.history() : paired() ? histDuo() : workoutHtml(w, topBar(w.name)); };
const workoutHtml = (w, top) => {
  return `${top}<p class="dim">${day(w.start)}, ${new Date(w.start).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</p>${stats(w)}
<div class="cols">${w.ex.map(e => `<div class="card"><h3>${esc(EX(e.x).n)}</h3>${e.note ? `<p class="dim sm nt" data-a="noteTog">${esc(e.note)}</p>` : ''}${e.sets.map((s, j) => `<p class="num"><span class="dim">${s.t === 'N' ? 'Set ' + e.sets.slice(0, j + 1).filter(x => x.t !== 'W').length : ({W: 'Warm-up', D: 'Drop set', F: 'To failure'})[s.t]}</span> &nbsp;${esc(setText(s, EX(e.x).k, e.x))}</p>`).join('')}</div>`).join('')}</div>
<div class="stack" style="margin-top:14px"><button class="pri" data-a="repeatW" data-id="${esc(w.id)}">Do this workout again</button><button data-a="toRoutine" data-id="${esc(w.id)}">Save as a routine</button><button data-a="share" data-id="${esc(w.id)}">Share</button><button data-a="editW" data-id="${esc(w.id)}">Edit workout</button><button class="bad" data-a="delW" data-id="${esc(w.id)}">Delete workout</button></div>`; };
let E = null, E0 = '';
SCREENS.edit = () => !E ? SCREENS.history() : `${topBar('Edit workout', '<button class="pri" data-a="saveE">Save</button>')}<label class="f"><span>Name</span><input data-e="name" value="${esc(E.name)}"></label>
<div class="cols">${E.ex.map((e, i) => exCard('e', e, i)).join('')}</div><button class="wide" style="margin-top:14px" data-a="addEx" data-c="e">+ Add exercise</button>`;
function askLeaveEdit() { if (!E || JSON.stringify(E) === E0) { E = null; return back(); } ask('Leave without saving?', 'Your changes to this workout will be lost.', 'Leave without saving', () => { E = null; back(); }, true); }

/* ---------- Exercise list, picker and detail ---------- */
let Q = '', M = '', picked = [], pickDone = null, pickOne = false;
const filtered = () => { const q = Q.toLowerCase().split(/\s+/).filter(Boolean), u = usage();
  return allEx().filter(x => (!M || x.m === M) && q.every(w => `${x.n} ${x.m} ${x.e}`.toLowerCase().includes(w))).sort((a, b) => (u[b.id] || 0) - (u[a.id] || 0) || a.n.localeCompare(b.n)); };
const MUS = [...new Set(LIB.map(a => a[2]))].sort();
const listHtml = pick => { const f = filtered(); return f.slice(0, 80).map(x => `<div class="li ${picked.includes(x.id) || (!pick && x.id === V.id) ? 'sel' : ''}"><button data-a="${pick ? 'pick' : 'openX'}" data-id="${esc(x.id)}">${picked.includes(x.id) ? '✓ ' : ''}${esc(x.n)}<br><span class="dim sm">${esc(x.m)} · ${esc(x.e)}</span></button></div>`).join('') + (f.length > 80 ? `<p class="dim">Showing 80 of ${f.length}. Search to narrow it down.</p>` : '') + (f.length ? '' : '<p class="dim">Nothing matches. Create it as a new exercise.</p>') + '<button class="wide" style="margin-top:12px" data-a="newX">+ Create new exercise</button>'; };
const finder = pick => `<div class="stick"><input type="search" data-q placeholder="Search name, muscle or equipment" value="${esc(Q)}"><div class="chips"><button data-a="mus" data-m="" class="${M ? '' : 'on'}">All</button>${MUS.map(m => `<button data-a="mus" data-m="${m}" class="${M === m ? 'on' : ''}">${m}</button>`).join('')}</div>${pick && !pickOne ? `<button class="pri wide" data-a="pickDone" id="pd">Add ${picked.length || ''} exercise${picked.length === 1 ? '' : 's'}</button>` : ''}</div><div id="xl">${listHtml(pick)}</div>`;
const exTab = () => `<div class="top"><h1>Exercises</h1></div>${finder(false)}`;
SCREENS.exercises = () => paired() ? duo(exTab(), '<div class="card dim">Tap an exercise to see your progress, past sets and how to do it.</div>') : exTab();
SCREENS.exercise = () => paired() ? duo(exTab(), exerciseHtml(V.id, `<div class="top"><h1>${esc(EX(V.id).n)}</h1></div>`)) : exerciseHtml(V.id, topBar(EX(V.id).n));
SCREENS.pick = () => `${topBar(pickOne ? 'Swap for…' : 'Add exercises')}${finder(true)}`;
function openPicker(one, fn) { Q = ''; M = ''; picked = []; pickOne = one; pickDone = fn; go('pick'); }
let chartM = 0;
const exerciseHtml = (id, top) => { const x = EX(id), ss = sessions(id), ms = MEAS[x.k], m = ms[Math.min(chartM, ms.length - 1)], all = ss.flatMap(s => s.sets);
  const pts = ss.map(s => ({t: s.w.start, v: best(s.sets, m[1])})).filter(p => p.v > 0).reverse();
  return `${top}<p class="dim">${esc(x.m)}${x.m2?.length ? ` (also ${esc(x.m2.join(', '))})` : ''} · ${esc(x.e)}</p>
${all.length ? `<div class="stat">${ms.map(q => `<div><b>${best(all, q[1]) ? q[2](best(all, q[1]), x.id) : '–'}</b><span class="dim sm">${q[0]}</span></div>`).join('')}</div>` : ''}
${ms.length > 1 && all.length ? `<div class="chips">${ms.map((q, i) => `<button data-a="chartM" data-n="${i}" class="${q === m ? 'on' : ''}">${q[0]}</button>`).join('')}</div>` : ''}
${pts.length > 1 ? `<div class="card"><h3>${m[0]} per workout</h3><p class="dim sm num" id="tip">Tap the chart to see each workout</p>${chart(pts, v => m[2](v, x.id))}</div>` : all.length ? '<p class="dim">Your chart appears after two workouts with this exercise.</p>' : '<div class="card">You haven\'t logged this one yet.</div>'}
${ss.length ? `<h2>Past sets</h2><table><tr><th>Date</th><th>Sets</th></tr>${ss.slice(0, 40).map(s => `<tr><td>${day(s.w.start)}</td><td class="num">${s.sets.map(q => esc((q.t === 'W' ? 'W ' : '') + setText(q, x.k, x.id))).join('<br>')}</td></tr>`).join('')}</table>` : ''}
${x.how?.length ? `<h2>How to do it</h2><ol>${x.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>` : ''}
<h2>Settings</h2><label class="f"><span>What to track</span><select data-kind="${esc(x.id)}">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${x.k === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
${x.k === 'wr' || x.k === 'r' ? `<label class="f"><span>Weight unit for this exercise</span><select data-xunit="${esc(x.id)}">${[['', `Same as the app (${S.set.unit})`], ['lb', 'Pounds'], ['kg', 'Kilograms']].map(o => `<option value="${o[0]}" ${(S.over[x.id]?.u || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label><label class="f"><span>Weight change for the + and − buttons</span><select data-xstep="${esc(x.id)}">${[1, 2.5, 5, 10, 20, 25, 45].map(n => `<option value="${n}" ${stepOf(x.id) === n ? 'selected' : ''}>${n} ${U(x.id)}</option>`).join('')}</select></label>` : ''}
<label class="f"><span>Default rest timer (minutes:seconds, 0 for off)</span><input inputmode="numeric" data-xrest="${esc(x.id)}" value="${clock(restFor(x.id))}"></label>
${S.custom.some(c => c.id === x.id) ? `<button class="wide" data-a="editX" data-id="${esc(x.id)}">Edit name and muscle</button>` : ''}`; };
let CH = null;
function chart(p, f) {
  const W = 360, H = 180, l = 8, r = 64, t = 14, b = 24; let lo = Math.min(...p.map(q => q.v)), hi = Math.max(...p.map(q => q.v)); if (hi === lo) { hi += hi * 0.1 || 1; lo -= lo * 0.1; } const pad = (hi - lo) * 0.1; hi += pad; lo = Math.max(0, lo - pad);
  const t0 = p[0].t, t1 = p[p.length - 1].t, X = v => l + (W - l - r) * (t1 === t0 ? 0.5 : (v - t0) / (t1 - t0)), Y = v => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
  CH = {p: p.map(q => ({...q, x: X(q.t), y: Y(q.v)})), f}; const e = CH.p[p.length - 1], ticks = [lo + (hi - lo) * 0.08, (lo + hi) / 2, hi - (hi - lo) * 0.08];
  return `<svg viewBox="0 0 ${W} ${H}" id="ch" role="img" aria-label="Line chart. Values are listed in the table below.">${ticks.map(v => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${W - r + 8}" y="${Y(v) + 4}">${f(v)}</text>`).join('')}
<polyline fill="none" stroke="var(--ac)" stroke-width="2" stroke-linejoin="round" points="${CH.p.map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')}"/><g id="dot"><line x1="${e.x}" x2="${e.x}" y1="${t}" y2="${H - b}" stroke="#a5abaf" stroke-width="0"/><circle cx="${e.x}" cy="${e.y}" r="5" fill="var(--ac)" stroke="var(--card)" stroke-width="2"/></g>
<text x="${l}" y="${H - 5}">${day(t0)}</text><text x="${W - r}" y="${H - 5}" text-anchor="end">${day(t1)}</text></svg>`;
}
function chartAt(ev) { const s = ev.target.closest && ev.target.closest('#ch'); if (!s || !CH) return; const b = s.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * 360, q = CH.p.reduce((a, c) => Math.abs(c.x - x) < Math.abs(a.x - x) ? c : a);
  const [l, c] = $('#dot').children; l.setAttribute('x1', q.x); l.setAttribute('x2', q.x); l.setAttribute('stroke-width', 1); c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); $('#tip').textContent = `${day(q.t)}: ${CH.f(q.v)}`; }
document.addEventListener('pointerdown', chartAt); document.addEventListener('pointermove', chartAt);
let xAfter = null;
function exForm(id) { const c = S.custom.find(c => c.id === id) || {n: id ? '' : Q, m: M || 'chest', e: 'machine', k: 'wr'}; const eq = [...new Set(LIB.map(a => a[3]))].sort();
  sheet(`<h3>${id ? 'Edit exercise' : 'New exercise'}</h3><label class="f"><span>Name</span><input id="xn" value="${esc(c.n)}"></label><label class="f"><span>Main muscle</span><select id="xm">${[...MUS, 'other'].map(m => `<option ${m === c.m ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label class="f"><span>Equipment</span><select id="xe">${eq.map(m => `<option ${m === c.e ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
${id ? '' : `<label class="f"><span>What to track</span><select id="xk">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>`}<button class="pri" data-a="saveX" data-id="${esc(id || '')}">Save exercise</button>`); }

/* ---------- Settings, backup and import ---------- */
const syncText = () => !S.set.url ? 'Not set up yet. Until it is, your data is only on this phone.' : syncErr ? `Not backed up: ${syncErr}. It will retry.` : S.synced >= S.changed && S.synced ? `Backed up ${new Date(S.synced).toLocaleString()}.` : 'Changes waiting to be backed up.';
SCREENS.settings = () => `<div class="top"><h1>Settings</h1></div><div class="cols"><div class="card"><h3>Look</h3><div class="chips" style="flex-wrap:wrap">${Object.entries(MODES).map(([k, n]) => `<button data-a="mode" data-n="${k}" aria-pressed="${S.set.mode === k}" class="${S.set.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div><p class="dim sm">Color scheme</p><div class="chips" style="flex-wrap:wrap">${Object.entries(LOOKS).map(([n, l]) => `<button data-a="look" data-n="${n}" class="${lookOn(l) ? 'on' : ''}">${n}</button>`).join('')}</div>
${S.set.mode === 'light' ? '' : `<label class="f"><span>Dark background</span><select data-s="bg">${Object.entries(BGS).map(([k, b]) => `<option value="${k}" ${S.set.bg === k ? 'selected' : ''}>${b[0]}</option>`).join('')}</select></label>`}${S.set.mode === 'dark' ? '' : `<label class="f"><span>Light background</span><select data-s="bgl">${Object.entries(BGL).map(([k, b]) => `<option value="${k}" ${S.set.bgl === k ? 'selected' : ''}>${b[0]}</option>`).join('')}</select></label>`}<label class="f"><span>Font</span><select data-s="font">${Object.entries(FONTS).map(([k, n]) => `<option value="${k}" ${S.set.font === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
<p class="dim sm">Highlight color</p><div class="sw">${Object.keys(ACS).map(k => `<button data-a="accent" data-n="${k}" aria-label="${k}" style="background:${fillOf(k)}" class="${S.set.ac === k ? 'on' : ''}"></button>`).join('')}</div></div><div class="card"><h3>Workout</h3>
<label class="f"><span>Lifting weight</span><select data-s="unit"><option value="lb" ${S.set.unit === 'lb' ? 'selected' : ''}>Pounds</option><option value="kg" ${S.set.unit === 'kg' ? 'selected' : ''}>Kilograms</option></select></label><label class="f"><span>Distance</span><select data-s="dist"><option value="mi" ${S.set.dist === 'mi' ? 'selected' : ''}>Miles</option><option value="km" ${S.set.dist === 'km' ? 'selected' : ''}>Kilometers</option></select></label><label class="f"><span>Body weight</span><select data-s="bunit"><option value="lb" ${S.set.bunit === 'lb' ? 'selected' : ''}>Pounds</option><option value="kg" ${S.set.bunit === 'kg' ? 'selected' : ''}>Kilograms</option></select></label><p class="dim sm">Saved numbers convert automatically. To use a different weight unit for one exercise, open it under Exercises.</p>
<label class="f"><span>Default rest timer (minutes:seconds)</span><input inputmode="numeric" data-s="rest" value="${clock(S.set.rest)}"></label>
<label class="c"><input type="checkbox" data-s="awake" ${S.set.awake ? 'checked' : ''}>Keep the screen on during workouts</label><label class="c"><input type="checkbox" data-s="sound" ${S.set.sound ? 'checked' : ''}>Play a sound when rest is over</label><button class="wide" data-a="testRing">Test the alert</button></div>
<div class="card"><h3>Google Sheet backup</h3><p class="dim" id="sync">${esc(syncText())}</p><label class="f"><span>Sheet web app link</span><input data-s="url" value="${esc(S.set.url)}" placeholder="https://script.google.com/…/exec" autocapitalize="off"></label><label class="f"><span>Private code</span><input data-s="key" type="password" autocomplete="off" value="${esc(S.set.key)}"></label><div class="stack"><button class="pri" data-a="syncNow">Back up now</button><button data-a="sheetLoad">Restore from Google Sheet</button></div></div>
<div class="card"><h3>Add routines from a file</h3><p class="dim">For a routine file made from your screenshots. It adds to what you have.</p><button class="wide" data-a="file" data-f="json">Choose routine file</button></div>
<div class="card"><h3>Backup file</h3><p class="dim">Saves everything in one file you can keep or move to another phone.</p><div class="stack"><button data-a="export">Export backup</button><button data-a="file" data-f="json">Restore from backup file</button></div></div>
<div class="card"><h3>Import from Hevy</h3><p class="dim">In Hevy: Profile, Settings, Export &amp; Import Data, Export Data, Export Workouts. Then pick that file here. Importing twice won't make duplicates.</p><button class="wide" data-a="file" data-f="csv">Choose Hevy file</button></div></div>
<input type="file" id="fi" hidden><p class="dim sm">Dear Deadlift version 1 · ${S.workouts.length} workouts · exercise list from <a href="https://github.com/yuhonas/free-exercise-db">free-exercise-db</a></p>`;
let syncErr = '', pushing = false;
const dump = () => { const o = copy(S); o.set.url = o.set.key = ''; return o; };
async function call(body) { const c = new AbortController(), t = setTimeout(() => c.abort(), 45000); try { const r = await fetch(S.set.url, {method: 'POST', body: JSON.stringify({key: S.set.key, ...body}), signal: c.signal}); const j = await r.json(); if (!j.ok) throw Error(j.msg || 'sheet error'); return j; } finally { clearTimeout(t); } }
const why = e => e.message === 'wrong code' ? 'the private code doesn\'t match the sheet' : navigator.onLine === false ? 'no internet' : 'couldn\'t reach the sheet';
async function push(force) {
  if (!S.set.url || pushing || loadBad || (!force && S.synced >= S.changed) || (!S.workouts.length && !S.routines.length && !S.body.length)) return;
  pushing = true; const at = S.changed;
  try { await call({action: 'save', data: JSON.stringify(dump()), rows: S.workouts.flatMap(w => w.ex.flatMap(e => e.sets.map((s, j) => [w.start, w.name, EX(e.x).n, j + 1, ({N: 'Normal', W: 'Warm-up', D: 'Drop', F: 'Failure'})[s.t], s.w == null ? '' : wt(s.w, e.x), s.r ?? '', s.p ?? '', s.d == null ? '' : show('d', s.d) + ' ' + DU(), s.s ?? '', e.note, w.id])))}); syncErr = ''; S.synced = Date.now(); if (S.changed !== at) S.synced = at; put(KEY, S); }
  catch (e) { syncErr = why(e); }
  pushing = false; if ($('#sync')) $('#sync').textContent = syncText();
}
addEventListener('online', () => push()); setInterval(() => push(), 120000);
// A routine pack adds routines without touching anything else: {pack: 'routines', routines: [{name, mode, ex: [{n: 'Exercise name', k, rest, note, sets}]}]}
function addPack(o) {
  const rs = arr(o.routines).filter(r => r && r.name); if (!rs.length) return toast('No routines found in that file');
  ask(`Add ${rs.length} routine${rs.length > 1 ? 's' : ''}?`, rs.map(r => r.name).join(', ') + '. Nothing you already have will change.', 'Add routines', () => {
    for (const r of rs) S.routines.push({id: uid(), name: String(r.name), mode: r.mode === 'preset' ? 'preset' : 'last', ex: arr(r.ex).map(e => {
      let x = allEx().find(a => a.n.toLowerCase() === String(e.n).toLowerCase());
      if (!x) { x = {id: 'c' + uid(), n: String(e.n), m: String(e.m || 'other'), e: String(e.e || 'other'), k: KINDS[e.k] ? e.k : 'wr'}; S.custom.push(x); }
      if (S.over[x.id]?.rest == null && e.rest != null) setOver(x.id, {rest: +e.rest || 0});
      return cleanEx({x: x.id, rest: e.rest ?? restFor(x.id), note: e.note, tag: e.tag, sets: e.sets}); })});
    save(); tab('home'); toast('Routines added'); });
}
function restore(text) { let o; try { o = JSON.parse(text); } catch (e) { return toast('That isn\'t a Dear Deadlift backup file'); } if (o && o.pack === 'routines') return addPack(o); if (!o || !Array.isArray(o.workouts) || !Array.isArray(o.routines)) return toast('That isn\'t a Dear Deadlift backup file');
  ask('Replace everything on this phone?', `The backup has ${o.workouts.length} workouts and ${o.routines.length} routines. This phone has ${S.workouts.length} and ${S.routines.length}.`, 'Replace with backup', () => { const {url, key} = S.set; S = clean(o); S.set.url = url; S.set.key = key; dress(); loadBad = false; save(); render(); toast('Backup restored'); }); }
function csv(t) { const out = []; let row = [], f = '', q = false; t = t.replace(/^\uFEFF/, ''); for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c; } if (f || row.length) { row.push(f); out.push(row); } return out; }
function importHevy(text) {
  const rows = csv(text), H = (rows.shift() || []).map(h => h.trim().toLowerCase()), at = n => H.indexOf(n), T = at('exercise_title'), st = at('start_time');
  if (T < 0 || st < 0) return toast('That doesn\'t look like a Hevy workout export');
  const wk = at('weight_lbs') < 0 && at('weight_lb') < 0 ? 'kg' : 'lb', dk = at('distance_miles') < 0 ? 'km' : 'mi', wc = at(wk === 'kg' ? 'weight_kg' : at('weight_lbs') >= 0 ? 'weight_lbs' : 'weight_lb'), dc = at(dk === 'km' ? 'distance_km' : 'distance_miles');
  const wf = wk === 'kg' ? LB : 1, df = dk === 'km' ? 1 / KM : 1;
  const by = new Map(), g = (r, i) => i < 0 ? '' : (r[i] ?? '').trim(), kinds = {}; let skipped = 0;
  const when = s => { const t = Date.parse(s.replace(/,/g, ' ')); return Number.isFinite(t) ? t : null; };
  for (const r of rows) { if (r.length < 2) continue; const n = g(r, T), t = when(g(r, st)); if (!n || t == null) { skipped++; continue; }
    const s = cleanSet({t: ({warmup: 'W', dropset: 'D', drop_set: 'D', failure: 'F'})[g(r, at('set_type')).toLowerCase()] || 'N', r: g(r, at('reps')), p: g(r, at('rpe')), s: g(r, at('duration_seconds'))}); const w = val(g(r, wc)), d = val(g(r, dc)); if (w != null) s.w = w * wf; if (d != null) s.d = d * df;
    if (FIELDS.every(f => s[f] == null)) { skipped++; continue; }
    const id = `hevy-${t}-${g(r, at('title'))}`; let W = by.get(id); if (!W) by.set(id, W = {id, name: g(r, at('title')) || 'Workout', rid: null, start: t, end: when(g(r, at('end_time'))) || t, ex: []});
    let e = W.ex[W.ex.length - 1]; if (!e || e.n !== n || (g(r, at('set_index')) === '0' && e.sets.length)) W.ex.push(e = {n, note: g(r, at('exercise_notes')), rest: 0, sets: []}); e.sets.push(s);
    const k = kinds[n] ||= {}; for (const f of ['w', 'r', 'd', 's']) if (s[f]) k[f] = 1; }
  if (!by.size) return toast('No workouts found in that file');
  const have = new Set(S.workouts.map(w => w.id)), add = [...by.values()].filter(w => !have.has(w.id));
  if (!add.length) return toast('Those workouts are already here');
  const names = new Set(add.flatMap(w => w.ex.map(e => e.n))), ids = {}; let made = 0;
  for (const n of names) { const m = allEx().find(x => x.n.toLowerCase() === n.toLowerCase()); if (m) { ids[n] = m.id; continue; }
    const k = kinds[n], eq = (n.match(/\(([^)]+)\)\s*$/) || [])[1]?.toLowerCase(); ids[n] = null; kinds[n].c = {id: 'c' + uid(), n, m: 'other', e: ['barbell', 'dumbbell', 'cable', 'machine'].includes(eq) ? eq : 'other', k: k.r ? (k.w ? 'wr' : 'r') : k.d ? 'dt' : k.s ? 't' : 'wr'}; made++; }
  ask('Import from Hevy?', `Found ${add.length} new workouts, from ${day(Math.min(...add.map(w => w.start)))} to ${day(Math.max(...add.map(w => w.start)))}. ${made} exercises will be added under their Hevy names.${skipped ? ` ${skipped} rows had nothing usable and will be skipped.` : ''}`, 'Import', () => {
    const before = copy(S); for (const n of names) if (!ids[n]) { S.custom.push(kinds[n].c); ids[n] = kinds[n].c.id; }
    S.workouts.push(...add.map(w => ({...w, ex: w.ex.map(({n, ...e}) => ({x: ids[n], ...e}))}))); S.workouts.sort((a, b) => b.start - a.start);
    if (!save()) { S = before; put(KEY, S); return; } tab('history'); toast(`Imported ${add.length} workouts`); });
}
let fileFor = '';

/* ---------- Taps ---------- */
const ctxOf = el => { const r = el.closest('[data-j]'), c = el.closest('.card[data-c], .card-a') || r; return {c: c?.dataset.c, i: +c?.dataset.i, j: r ? +r.dataset.j : -1}; };
let mctx = null; // which exercise or set an open pop-up is about
const fromWorkout = w => ({id: uid(), name: w.name, mode: 'last', ex: w.ex.map(e => ({...copy(e), rest: e.rest || restFor(e.x)}))});
const ACT = {
  tab: d => { const f = () => { R = E = null; tab(d.s); }; if ((V.s === 'routine' && R && JSON.stringify(R) !== R0) || (V.s === 'edit' && E && JSON.stringify(E) !== E0)) ask('Leave without saving?', 'Your changes will be lost.', 'Leave without saving', f, true); else f(); },
  back: () => leave(), close: closeSheet, yes: () => { const f = askYes; closeSheet(); f && f(); },
  resume: () => { if (V.s === 'routine' || V.s === 'edit') return toast('Save or leave this screen first'); stack = [{s: 'home'}]; V = {s: 'active'}; render(); scrollTo(0, 0); wake(); arm(); },
  startEmpty: () => startWorkout('Workout', null, []),
  startRoutine: d => A ? ask('A workout is already running', `“${A.name}” isn't finished. Discard it and start this one?`, 'Discard and start', () => { discard(); startRoutine(d.id); }, true) : startRoutine(d.id),
  newRoutine: () => editRoutine({id: uid(), name: '', mode: 'last', ex: []}),
  routineMenu: d => sheet(`<h3>${esc(S.routines.find(r => r.id === d.id).name)}</h3><button data-a="rEdit" data-id="${d.id}">Edit</button><button data-a="rDup" data-id="${d.id}">Duplicate</button><button data-a="rUp" data-id="${d.id}">Move up</button><button class="bad" data-a="rDel" data-id="${d.id}">Delete</button>`),
  rEdit: d => { closeSheet(); editRoutine(S.routines.find(r => r.id === d.id)); },
  rDup: d => { closeSheet(); const i = S.routines.findIndex(r => r.id === d.id), r = copy(S.routines[i]); r.id = uid(); r.name += ' copy'; S.routines.splice(i + 1, 0, r); save(); render(); },
  rUp: d => { closeSheet(); const i = S.routines.findIndex(r => r.id === d.id); if (i > 0) { S.routines.splice(i - 1, 0, S.routines.splice(i, 1)[0]); save(); render(); } },
  rDel: d => { const r = S.routines.find(r => r.id === d.id); ask(`Delete “${r.name}”?`, 'Your past workouts stay in History.', 'Delete routine', () => { S.routines = S.routines.filter(x => x !== r); save(); render(); }, true); },
  saveR: saveRoutine, finish, discard: () => ask('Discard this workout?', 'Every set you logged in it will be lost.', 'Discard workout', discard, true),
  renameA: () => { sheet(`<h3>Rename workout</h3><label class="f"><span>Name</span><input id="nm" value="${esc(A.name)}"></label><button class="pri" data-a="renameOk">Save name</button>`); },
  renameOk: () => { A.name = $('#nm').value.trim() || A.name; saveA(); closeSheet(); render(); },
  check: (d, el) => { const {i, j} = ctxOf(el); check(i, j); },
  usePrev: (d, el) => { const {i, j} = ctxOf(el), e = A.ex[i], p = e.prev?.[j], s = e.sets[j]; if (!p || s.ok) return; for (const f of colsOf(EX(e.x).k)) if (p[f] != null) s[f] = p[f]; saveA(); refreshCard('a', i); },
  addSet: (d, el) => { const {c, i} = ctxOf(el), e = target(c).ex[i], l = e.sets[e.sets.length - 1] || {}; if (c === 'a') { const h = {...(e.hint[e.sets.length - 1] || {})}; for (const f of ['w', 'r', 'd', 's']) if (l[f] != null) h[f] = l[f]; e.hint[e.sets.length] = h; e.sets.push({t: 'N'}); } else { const {ok, ...n} = l; e.sets.push({...n, t: 'N'}); } saveCtx(c); refreshCard(c, i); },
  delSet: (d, el) => { const {c, i, j} = ctxOf(el); target(c).ex[i].sets.splice(j, 1); saveCtx(c); refreshCard(c, i); },
  setType: (d, el) => { mctx = ctxOf(el); sheet(`<h3>Set type</h3>${[['N', 'Normal set'], ['W', 'Warm-up (not counted in records)'], ['D', 'Drop set'], ['F', 'To failure']].map(t => `<button data-a="setT" data-t="${t[0]}">${t[1]}</button>`).join('')}<button class="bad" data-a="rmSet">Remove this set</button>`); },
  setT: d => { const {c, i, j} = mctx; target(c).ex[i].sets[j].t = d.t; saveCtx(c); closeSheet(); refreshCard(c, i); },
  rmSet: () => { const {c, i, j} = mctx, e = target(c).ex[i]; e.sets.splice(j, 1); if (e.hint) e.hint.splice(j, 1); if (e.prev) e.prev.splice(j, 1); sel = null; saveCtx(c); closeSheet(); refreshCard(c, i); },
  exMenu: (d, el) => { mctx = ctxOf(el); const n = target(mctx.c).ex.length; sheet(`<h3>${esc(EX(target(mctx.c).ex[mctx.i].x).n)}</h3><button data-a="swap">Swap for another exercise</button>${mctx.i > 0 ? '<button data-a="mv" data-n="-1">Move up</button>' : ''}${mctx.i < n - 1 ? '<button data-a="mv" data-n="1">Move down</button>' : ''}<button data-a="note">Note</button>${mctx.c === 'e' ? '' : '<button data-a="pri">Priority</button>'}${mctx.c === 'a' ? '<button data-a="seeX">Records and how-to</button>' : ''}<button class="bad" data-a="rmEx">Remove exercise</button>`); },
  mv: d => { const {c, i} = mctx, L = target(c).ex, k = i + +d.n; [L[i], L[k]] = [L[k], L[i]]; if (c === 'a') A.cur = k; saveCtx(c); closeSheet(); render(); },
  rmEx: () => { const {c, i} = mctx; const f = () => { target(c).ex.splice(i, 1); if (c === 'a') { if (A.cur > i) A.cur--; sel = null; } saveCtx(c); closeSheet(); render(); }; const n = c === 'a' ? A.ex[i].sets.filter(s => s.ok).length : 0; n ? ask('Remove exercise?', `${n} finished set${n > 1 ? 's' : ''} will be removed too.`, 'Remove exercise', f, true) : f(); },
  seeX: () => { closeSheet(); go('exercise', {id: A.ex[mctx.i].x}); },
  note: () => { const e = target(mctx.c).ex[mctx.i]; sheet(`<h3>Note</h3><label class="f"><span>${esc(EX(e.x).n)}</span><textarea id="nt" rows="3">${esc(e.note)}</textarea></label><button class="pri" data-a="noteOk">Save note</button>`); },
  noteOk: () => { const {c, i} = mctx; target(c).ex[i].note = $('#nt').value.trim(); saveCtx(c); closeSheet(); refreshCard(c, i); },
  swap: () => { const {c, i} = mctx; closeSheet(); openPicker(true, ([x]) => { const L = target(c).ex, e = L[i];
    if (c !== 'a') { L[i] = {x, rest: e.rest, note: '', sets: e.sets.map(s => c === 'e' ? cleanSet(s) : {t: s.t})}; return; }
    const done = e.sets.filter(s => s.ok), left = e.sets.filter(s => !s.ok), n = makeActiveEx(x, (left.length ? left : [{}]).map(s => ({t: s.t})), 'last', e.rest);
    if (done.length) { e.hint = e.sets.map((s, j) => s.ok ? e.hint[j] || {} : null).filter(Boolean); e.sets = done; L.splice(i + 1, 0, n); A.cur = i + 1; toast('Kept your finished sets and added the new exercise after them'); } else { L[i] = n; A.cur = i; } sel = null; saveA(); }); },
  addEx: d => openPicker(false, ids => { for (const x of ids) if (d.c === 'a') A.ex.push(makeActiveEx(x, null, 'last')); else target(d.c).ex.push({x, rest: restFor(x), note: '', sets: d.c === 'r' ? (lastOf(x) || [{}, {}, {}]).map(s => ({...cleanSet(s), p: undefined})) : [{t: 'N'}]}); if (d.c === 'a') { if (!A.ex[A.cur] || allDone(A.ex[A.cur])) A.cur = A.ex.findIndex(isTodo); saveA(); } }),
  pick: d => { if (pickOne) { const f = pickDone; f([d.id]); return back(); } picked = picked.includes(d.id) ? picked.filter(x => x !== d.id) : [...picked, d.id]; $('#xl').innerHTML = listHtml(true); $('#pd').textContent = `Add ${picked.length || ''} exercise${picked.length === 1 ? '' : 's'}`; },
  pickDone: () => { if (!picked.length) return toast('Tap the exercises you want first'); pickDone(picked); picked = []; back(); },
  mus: d => { M = d.m; const x = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = x; listTop(); },
  openX: d => { chartM = 0; openIn('exercise', d.id); }, chartM: d => { chartM = +d.n; render(); },
  newX: () => exForm(''), editX: d => exForm(d.id),
  saveX: d => { const n = $('#xn').value.trim(); if (!n) return toast('Give the exercise a name'); let c = S.custom.find(c => c.id === d.id); if (!c) S.custom.push(c = {id: 'c' + uid(), k: $('#xk').value}); Object.assign(c, {n, m: $('#xm').value, e: $('#xe').value}); save(); closeSheet(); if (V.s === 'pick') { if (pickOne) return ACT.pick({id: c.id}); picked.push(c.id); Q = ''; M = ''; } render(); },
  restMenu: (d, el) => { mctx = ctxOf(el); const e = target(mctx.c).ex[mctx.i]; sheet(`<h3>Rest timer: ${esc(EX(e.x).n)}</h3><div class="chips" style="flex-wrap:wrap">${[0, 30, 45, 60, 90, 120, 150, 180, 240, 300].map(n => `<button data-a="restSet" data-n="${n}" class="${n === e.rest ? 'on' : ''}">${n ? clock(n) : 'Off'}</button>`).join('')}</div><label class="f"><span>Or type a time (minutes:seconds)</span><input id="rt" inputmode="numeric" value="${clock(e.rest)}"></label><button class="pri" data-a="restSet">Save time</button>`); },
  restSet: d => { const n = d.n != null ? +d.n : secs($('#rt').value) ?? 0, {c, i} = mctx, e = target(c).ex[i]; e.rest = n; setOver(e.x, {rest: n}); save(); saveCtx(c); closeSheet(); refreshCard(c, i); },
  restAdd: d => { if (!rest) return; const n = +d.n; if (rest.rang && n < 0) return; rest.end = Math.max(Date.now() + (n > 0 ? 1000 : 0), (rest.rang ? Date.now() : rest.end) + n * 1000); if (n > 0) { rest.rang = false; rest.len = Math.max(rest.len, (rest.end - Date.now()) / 1000); } keepRest(); tick(); },
  restSkip: stopRest, updR: () => updateRoutine(false), updRV: () => updateRoutine(true), keepR: () => { lastDone.msg = 'Kept the original routine.'; render(); },
  toRoutine: d => editNew(fromWorkout(S.workouts.find(w => w.id === d.id))),
  repeatW: d => { const w = S.workouts.find(w => w.id === d.id), f = () => startWorkout(w.name, S.routines.some(r => r.id === w.rid) ? w.rid : null, w.ex.map(e => makeActiveEx(e.x, e.sets.map(({p, ...s}) => s), 'preset', e.rest || restFor(e.x), e.note))); A ? toast('Finish or discard your current workout first') : f(); },
  openW: d => openIn('workout', d.id), more: () => { histN += 30; const y = scrollY; render(); scrollTo(0, y); },
  editW: d => { E = copy(S.workouts.find(w => w.id === d.id)); E0 = JSON.stringify(E); go('edit', {id: 'e' + d.id}); },
  saveE: () => { E.ex = E.ex.map(cleanEx).map(e => ({...e, sets: e.sets.filter(s => FIELDS.some(f => s[f] != null))})).filter(e => e.sets.length); if (!E.ex.length) return toast('A workout needs at least one set'); E.name = E.name.trim() || 'Workout'; S.workouts[S.workouts.findIndex(w => w.id === E.id)] = E; E = null; save(); back(); toast('Workout updated'); },
  delW: d => ask('Delete this workout?', 'It will be removed from your history and charts.', 'Delete workout', () => { S.workouts = S.workouts.filter(w => w.id !== d.id); save(); back(); }, true),
  focusEx: d => { A.cur = +d.n; sel = null; saveA(); const y = scrollY; render(); scrollTo(0, y); toCur(); }, selSet: d => { sel = +d.n; refreshCard('a'); },
  step: (d, el) => { const {i, j} = ctxOf(el), e = A.ex[i], s = e.sets[j], f = d.f, k = EX(e.x).k, by = {w: stepOf(e.x), r: 1, d: 0.1, s: k === 'dt' ? 30 : 5}[f], now = out(f, s[f] ?? e.hint[j]?.[f] ?? 0, e.x); s[f] = into(f, Math.max(0, Math.round((now + by * +d.n) * 100) / 100), e.x); saveA(); const n = el.parentNode.querySelector('input'); n.value = show(f, s[f], e.x); n.style.cssText = numStyle(n.value); },
  rpe: (d, el) => { const {i, j} = ctxOf(el), s = A.ex[i].sets[j]; if (d.n === 'half') { if (!s.p) return toast('Pick an RPE first'); if (s.p < 10) s.p = s.p % 1 ? Math.floor(s.p) : s.p + 0.5; } else if (Math.floor(s.p || 0) === +d.n) delete s.p; else s.p = +d.n; saveA(); refreshCard('a', i); },
  useTip: (d, el) => { const {i, j} = ctxOf(el), e = A.ex[i], t = tip(e, j); if (t?.use) { for (const f of ['w', 'r']) if (t.use[f] != null) e.sets[j][f] = t.use[f]; saveA(); refreshCard('a', i); } },
  short: () => { if (!A.short && !A.ex.some(e => tagOf(e) === 'supp')) return toast('First mark exercises as extra: tap ⋯ on one, then Priority'); A.short = !A.short; sel = null; saveA(); render(); if (A.short) toast('Extra exercises hidden for today'); },
  tableTog: () => { S.set.table = !S.set.table; save(); render(); scrollTo(0, 0); },
  aMenu: () => sheet('<h3>Workout options</h3><button data-a="renameA">Rename workout</button><button class="bad" data-a="discard">Discard workout</button>'),
  pri: () => { const e = target(mctx.c).ex[mctx.i], t = tagOf(e); sheet(`<h3>Priority</h3><p class="dim">“Short on time” hides extra exercises for the day.</p>${[['core', 'Core'], ['supp', 'Extra (supplemental)'], ['none', 'No priority']].map(o => `<button data-a="priSet" data-t="${o[0]}">${o[1]}${(t || 'none') === o[0] ? ' ✓' : ''}</button>`).join('')}`); },
  priSet: d => { const {c, i} = mctx; target(c).ex[i].tag = d.t; saveCtx(c); closeSheet(); c === 'a' ? render() : refreshCard(c, i); },
  look: d => { [S.set.bg, S.set.bgl, S.set.ac, S.set.font] = LOOKS[d.n]; dress(); save(); const y = scrollY; render(); scrollTo(0, y); }, mode: d => { S.set.mode = d.n; dress(); save(); const y = scrollY; render(); scrollTo(0, y); }, accent: d => { S.set.ac = d.n; dress(); save(); const y = scrollY; render(); scrollTo(0, y); },
  none: () => {}, noteTog: (d, el) => el.classList.toggle('open'), body: () => go('body'),
  bwAdd: () => { const v = into('w', val($('#bw').value), BW); if (!v) return toast('Enter a weight first'); S.body = S.body.filter(b => new Date(b.t).toDateString() !== new Date().toDateString()); S.body.unshift({t: Date.now(), w: v}); save(); render(); toast('Weight saved'); },
  bwDel: d => ask('Delete this entry?', 'It will be removed from your body weight log.', 'Delete entry', () => { S.body = S.body.filter(b => b.t !== +d.t); save(); render(); }, true),
  share: async d => { const w = S.workouts.find(w => w.id === d.id), text = letter(w, lastDone?.id === w.id ? lastDone.wins : []).join('\n'); try { if (navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied, ready to paste'); } } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn\'t work on this browser'); } },
  testRing: () => { unlockSound(); setTimeout(ring, 80); },
  syncNow: async () => { if (!S.set.url) return toast('Add your sheet link first'); toast('Backing up…'); await push(true); toast(syncErr ? `Not backed up: ${syncErr}` : 'Backed up'); },
  sheetLoad: async () => { if (!S.set.url) return toast('Add your sheet link first'); toast('Loading…'); try { const j = await call({action: 'load'}); j.data ? restore(j.data) : toast('The sheet has no backup yet'); } catch (e) { toast(`Couldn't load: ${why(e)}`); } },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump())], {type: 'application/json'})); a.download = `dear-deadlift-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  file: d => { fileFor = d.f; const f = $('#fi'); f.value = ''; f.click(); }
};
function editNew(r) { R = r; R0 = ''; go('routine', {id: r.id}); }
document.addEventListener('click', ev => { if (ev.target.id === 'shade') return closeSheet(); const el = ev.target.closest('[data-a]'); if (el) ACT[el.dataset.a](el.dataset, el); });

/* ---------- Typing ---------- */
document.addEventListener('input', ev => { const el = ev.target, d = el.dataset;
  if (d.in) { const {c, i, j} = ctxOf(el), x = target(c).ex[i], s = x.sets[j], v = d.in === 's' ? secs(el.value) : into(d.in, val(el.value), x.x); v == null ? delete s[d.in] : s[d.in] = v; saveCtx(c); if (el.closest('.big')) el.style.cssText = numStyle(el.value || el.placeholder); }
  else if ('q' in d) { Q = el.value; $('#xl').innerHTML = listHtml(V.s === 'pick'); if ($('.duo')) listTop(); }
  else if (d.r) R[d.r] = el.value; else if (d.e) E[d.e] = el.value; });
document.addEventListener('change', async ev => { const el = ev.target, d = el.dataset;
  if (d.in === 's') { el.value = show('s', secs(el.value)); if (el.closest('.big')) el.style.cssText = numStyle(el.value || el.placeholder); }
  else if (d.s) { S.set[d.s] = el.type === 'checkbox' ? el.checked : d.s === 'rest' ? secs(el.value) ?? 90 : el.value.trim(); if (d.s === 'url' || d.s === 'key') { syncErr = ''; S.synced = 0; } save(); if (d.s === 'awake' && !S.set.awake) unwake(); if (d.s === 'bg' || d.s === 'bgl' || d.s === 'font') { dress(); render(); } if (['rest', 'unit', 'dist', 'bunit'].includes(d.s)) render(); }
  else if (d.kind) { setOver(d.kind, {k: el.value}); save(); render(); } else if (d.xstep) { setOver(d.xstep, {step: +el.value || undefined}); save(); } else if (d.xunit) { setOver(d.xunit, {u: el.value || undefined}); save(); render(); } else if (d.xrest) { setOver(d.xrest, {rest: secs(el.value) ?? 0}); save(); el.value = clock(restFor(d.xrest)); }
  else if (el.id === 'fi' && el.files[0]) { const t = await el.files[0].text(); fileFor === 'csv' ? importHevy(t) : restore(t); } });
document.addEventListener('focusin', ev => { if (ev.target.dataset.in && ev.target.select) ev.target.select(); });

if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
dress(); render(); if (A) { ACT.resume(); } push();
// A link ending in #add=... opens the app and offers to add those routines
if (location.hash.startsWith('#add=')) { try { const b = atob(location.hash.slice(5).replace(/-/g, '+').replace(/_/g, '/')); const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0)))); history.replaceState(null, '', location.pathname); addPack(o); } catch (e) { toast('That routine link is incomplete'); } }
