// Plays through the app like a person would. Run: node tools/test.js [folder for screenshots]
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2]; let fails = 0;
const ok = (c, m) => { console.log((c ? 'pass ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let sheet = null, codeOK = true;
  const srv = http.createServer((q, r) => {
    if (q.method === 'POST') { let b = ''; q.on('data', c => b += c).on('end', () => { const d = JSON.parse(b); r.setHeader('Content-Type', 'application/json'); if (!codeOK) return r.end('{"ok":false,"msg":"wrong code"}'); if (d.action === 'save') sheet = d; r.end(JSON.stringify(d.action === 'load' ? {ok: true, data: sheet.data} : {ok: true})); }); return; }
    const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json'}[path.extname(f)] || 'text/plain'); r.end(fs.readFileSync(f)); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), cx = await b.newContext({viewport: {width: 372, height: 860}, hasTouch: true, isMobile: true, deviceScaleFactor: 2, acceptDownloads: true});
  const p = await cx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const t = (s, n = 0) => p.locator(s).nth(n).click(), a = (x, n) => t(`[data-a="${x}"]`, n), txt = s => p.locator(s).first().innerText(), D = k => p.evaluate(k => JSON.parse(localStorage.getItem('liftlog.' + k)), k);
  const shot = async n => { if (shots) await p.screenshot({path: `${shots}/${n}.png`}); };
  const wide = async n => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the screen: ' + n);
  const inp = (i, j, f) => p.locator(`.sg[data-i="${i}"][data-j="${j}"] [data-in="${f}"]`);
  const find = async (q, n) => { await p.fill('[data-q]', q); await p.locator('[data-a="pick"]', {hasText: n}).first().click(); };
  await p.goto(url);
  // Routine
  await a('newRoutine'); await p.fill('[data-r="name"]', 'Push day'); await a('addEx');
  await find('bench press barbell medium', 'Barbell Bench Press - Medium Grip'); await find('plank', 'Plank'); await a('pickDone');
  for (let j = 0; j < 3; j++) { await inp(0, j, 'w').fill('135'); await inp(0, j, 'r').fill('8'); } await inp(0, 0, 'p').selectOption('8');
  await inp(1, 0, 's').fill('130'); await inp(1, 0, 's').blur(); ok(await inp(1, 0, 's').inputValue() === '1:30', 'typing 130 means 1:30');
  await a('restMenu', 0); await t('[data-a="restSet"][data-n="120"]'); await wide('routine editor'); await shot('routine'); await a('saveR');
  // Workout 1
  await p.evaluate(() => { S.set.table = true; save(); }); await a('startRoutine'); ok(await inp(0, 0, 'w').getAttribute('placeholder') === '135', 'preset weight is suggested');
  await a('check', 0); let A = await D('active'); ok(A.ex[0].sets[0].ok && A.ex[0].sets[0].w === 135 && !A.ex[0].sets[0].p, 'one tap logs the suggested set without inventing an RPE');
  ok((await txt('#rest b')).match(/^(2:00|1:5\d)$/), 'rest timer starts at the exercise\'s own time'); await inp(0, 1, 'w').fill('140'); await inp(0, 1, 'p').selectOption('8.5'); await a('check', 1); await wide('live workout'); await shot('workout');
  await p.reload(); A = await D('active'); ok(A.ex[0].sets[1].w === 140 && await p.locator('.sg.ok').count() === 2, 'closing the app mid-workout loses nothing');
  await a('exMenu', 1); await a('swap'); await find('side bridge', 'Side Bridge'); ok((await D('active')).ex[1].x === 'Side_Bridge', 'swap an exercise mid-workout');
  await a('exMenu', 0); await a('swap'); await find('dumbbell bench press', 'Dumbbell Bench Press'); A = await D('active'); ok(A.ex.length === 3 && A.ex[0].sets.length === 2 && A.ex[1].sets.length === 1, 'swapping a half-done exercise keeps the finished sets');
  await inp(1, 0, 'r').fill('10'); await inp(1, 0, 'w').fill('50'); await p.locator('.sg[data-i="1"] [data-a="check"]').click();
  await a('finish'); ok((await txt('#sheet')).includes('3 sets are not checked off'), 'warns about unfinished sets'); await a('yes'); await wide('summary'); await shot('summary');
  let S = await D('data'); ok(S.workouts[0].ex.length === 2 && S.routines[0].ex.length === 2, 'original routine untouched until you choose');
  await a('updR'); S = await D('data'); ok(S.routines[0].ex.length === 3 && S.routines[0].ex[0].sets[0].w === 135, 'Update routine works'); ok(await D('active') === null, 'finished workout is closed'); await t('#app [data-a="tab"]');
  // Workout 2: last time's numbers, and a record
  await a('startRoutine'); ok(await inp(0, 1, 'w').getAttribute('placeholder') === '140' && (await txt('.sg[data-j="1"] .pv')).includes('140 × 8 @8.5'), 'fills in from last workout');
  await inp(0, 0, 'w').fill('155'); await a('check', 0); await a('finish'); await a('yes'); ok((await txt('#app')).includes('heaviest weight 155 lb (was 140 lb)'), 'spots a personal record'); await a('updRV'); S = await D('data'); ok(S.routines[0].ex[0].sets[0].w === 155 && S.routines[0].ex[0].sets[1].w === 135, 'preset numbers update only for sets you did');
  // Kilos
  await t('nav button', 3); await p.selectOption('[data-s="unit"]', 'kg'); await t('nav button', 1); await a('openW', 0); ok((await txt('#app')).includes('70.31 × 8'), 'kilos convert'); 
  await t('nav button', 3); await p.selectOption('[data-s="unit"]', 'lb'); await t('nav button', 1); await a('openW', 0); ok((await txt('#app')).includes('155 × 8'), 'switching back is exact'); await shot('detail');
  await t('nav button', 2); await p.fill('[data-q]', 'leg press'); await a('openX', 0); await p.selectOption('[data-xunit]', 'kg'); const lp = await p.getAttribute('[data-xunit]', 'data-xunit'); ok((await D('data')).over[lp].u === 'kg', 'one exercise can use kilos');
  // Edit history
  await t('nav button', 1); await a('openW', 0); await a('editW'); await inp(0, 0, 'r').fill('9'); await a('saveE'); ok((await D('data')).workouts[0].ex[0].sets[0].r === 9, 'edit an old workout');
  // Body weight
  await t('nav button', 0); await a('body'); await p.fill('#bw', '180.5'); await a('bwAdd'); ok((await D('data')).body[0].w === 180.5, 'body weight log');
  // Each unit is its own choice
  await t('nav button', 3); await p.selectOption('[data-s="dist"]', 'km'); await p.selectOption('[data-s="bunit"]', 'kg'); await shot('units'); const un = await p.evaluate(() => [U(), DU(), wt(100), wt(180.5, BW), COL.d(), show('d', 1), into('d', 5), clean({set: {unit: 'kg'}}).set, clean({set: {unit: 'lb'}}).set, clean({set: {unit: 'lb', dist: 'km', bunit: 'kg'}}).set]);
  ok(un[0] === 'lb' && un[1] === 'km' && un[2] === '100 lb' && un[3] === '81.87 kg' && un[4] === 'km' && +un[5] === 1.61 && Math.abs(un[6] - 3.10686) < 1e-4, 'pounds for lifting, km for distance, kilos for body weight ' + JSON.stringify(un.slice(0, 7)));
  ok(un[7].dist === 'km' && un[7].bunit === 'kg' && un[8].dist === 'mi' && un[8].bunit === 'lb' && un[9].dist === 'km' && un[9].bunit === 'kg', 'older saved settings keep their units');
  await t('nav button', 0); ok((await txt('#app')).includes('81.87 kg'), 'body weight shows in its own unit'); await a('body'); await p.fill('#bw', '80'); await a('bwAdd'); ok(Math.abs((await D('data')).body[0].w - 176.37) < 0.01, 'body weight typed in kilos'); await t('nav button', 3); await p.selectOption('[data-s="bunit"]', 'lb'); await p.selectOption('[data-s="dist"]', 'mi'); await t('nav button', 0); await a('body');
  // Hevy import (made-up sample in Hevy's column layout)
  await t('nav button', 3); const H = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"\n';
  const day = n => ['Leg ""A"" day', `${n} Nov 2026, 17:20`, `${n} Nov 2026, 18:10`, ''].map(x => `"${x}"`).join(',');
  const csv = H + [3, 10, 17].flatMap((n, k) => [`${day(n)},"Squat (Barbell)",,"felt good, solid",0,"warmup",45,10,,,`, `${day(n)},"Squat (Barbell)",,"felt good, solid",1,"normal",${225 + k * 10},5,,,8.5`, `${day(n)},"Running",,"",0,"normal",,,1.5,720,`]).join('\n');
  const up = async (k, name, body) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), t(`[data-f="${k}"]`)]); await c.setFiles({name, mimeType: 'text/plain', buffer: Buffer.from(body)}); await p.waitForTimeout(300); };
  await up('csv', 'h.csv', csv); ok((await txt('#sheet')).includes('3 new workouts'), 'reads a Hevy file'); await a('yes'); S = await D('data'); const w = S.workouts.find(w => w.name === 'Leg "A" day'); ok(S.workouts.length === 5 && w.ex[0].sets[1].w === 245 && w.ex[0].sets[1].p === 8.5 && w.ex[1].sets[0].d === 1.5 && w.end - w.start === 3e6, 'imports weights, RPE, distance and times'); await wide('history'); await shot('history');
  await t('nav button', 3); await up('csv', 'h.csv', csv); ok((await D('data')).workouts.length === 5, 'importing twice makes no duplicates');
  await t('nav button', 2); await p.fill('[data-q]', 'squat (barbell)'); await a('openX', 0); ok(await p.locator('#ch').count() === 1, 'progress chart'); await p.locator('#ch').click({position: {x: 20, y: 60}}); ok((await txt('#tip')).includes('263 lb'), 'tapping the chart shows a value'); await wide('exercise'); await shot('exercise');
  // Routine pack by link
  const pack = {pack: 'routines', routines: [{name: 'Pull day', mode: 'preset', ex: [{n: 'Barbell Deadlift', rest: 180, sets: [{w: 225, r: 5}]}, {n: 'Lat Pulldown (Cable)', rest: 60, sets: [{t: 'W', w: 60, r: 12}]}]}]};
  await p.goto('about:blank'); await p.goto(url + '#add=' + Buffer.from(JSON.stringify(pack)).toString('base64url')); await a('yes'); S = await D('data'); ok(S.routines.length === 2 && S.routines[1].ex[0].x === 'Barbell_Deadlift' && S.routines[1].ex[1].rest === 60, 'adds routines from a link'); await shot('home');
  // Sheet backup and restore
  await t('nav button', 3); codeOK = false; await p.fill('[data-s="url"]', url + 'exec'); await p.fill('[data-s="key"]', 'secret'); await p.locator('[data-s="key"]').blur(); await a('syncNow'); await p.waitForTimeout(400); ok((await txt('#sync')).includes('private code'), 'says so when backup fails'); codeOK = true; await a('syncNow'); await p.waitForTimeout(500);
  ok(sheet && sheet.rows.every(r => r.length === 12) && !sheet.data.includes('secret') && (await txt('#sync')).startsWith('Backed up'), 'backs up to the sheet'); await wide('settings'); await shot('settings');
  const [dl] = await Promise.all([p.waitForEvent('download'), a('export')]); const file = fs.readFileSync(await dl.path(), 'utf8');
  await p.evaluate(() => { const s = JSON.parse(localStorage['liftlog.data']); s.workouts = []; s.routines = []; localStorage['liftlog.data'] = JSON.stringify(s); }); await p.reload(); await t('nav button', 3); await a('sheetLoad'); await a('yes'); ok((await D('data')).workouts.length === 5, 'restores from the sheet');
  await up('json', 'b.json', file); await a('yes'); ok((await D('data')).workouts.length === 5, 'restores from a file');
  // Fold open: list on the left, details on the right
  { const top = i => p.locator('.pane').nth(i).evaluate(e => e.scrollTop), pane = i => p.locator('.pane').nth(i).innerText();
  await p.setViewportSize({width: 750, height: 830}); await t('nav button', 1); ok(await p.locator('.pane').count() === 2 && await p.locator('.card.sel').count() === 1 && (await pane(1)).includes('Do this workout again'), 'Fold open: history shows the newest workout beside the list'); await wide('history pair'); await p.waitForFunction(() => !document.querySelector('#toast.on')); await shot('duo-history');
  await a('openW', 1); const nm = await p.locator('.card.sel h3').innerText(); ok((await pane(1)).startsWith(nm) && await p.locator('[data-a="openW"]').nth(1).evaluate(e => e.classList.contains('sel')), 'tapping another workout swaps the right side'); await p.setViewportSize({width: 372, height: 830}); await p.waitForTimeout(150); ok(await p.locator('.pane').count() === 0 && (await txt('h1')) === nm, 'folding shut keeps the open workout'); await a('back'); ok((await txt('h1')) === 'History', 'then back goes to the list');
  await p.setViewportSize({width: 750, height: 830}); await t('nav button', 2); await p.fill('[data-q]', 'press'); ok((await pane(1)).includes('Tap an exercise'), 'exercise list with a hint'); await p.locator('.pane').first().evaluate(e => e.scrollTop = 500); await p.waitForTimeout(50); await p.locator('.pane .li button').nth(12).click(); const xn = (await p.locator('.li.sel').innerText()).split('\n')[0]; ok((await pane(1)).startsWith(xn) && Math.abs(await top(0) - 500) < 60 && await p.inputValue('[data-q]') === 'press', 'exercise opens on the right; list keeps its place and search'); await wide('exercise pair');
  await p.locator('.pane').nth(1).evaluate(e => e.scrollTop = 200); await p.locator('.pane .li button').nth(13).click(); ok(await top(1) === 0, 'new exercise starts at the top'); await p.fill('[data-q]', 'squat (barbell)'); await a('openX', 0); await shot('duo-exercise'); await p.goBack(); await p.waitForTimeout(200); ok((await txt('nav .on')) === 'Workout', 'back leaves the pair in one step'); await a('body'); await wide('body wide'); await shot('duo-body'); await p.setViewportSize({width: 372, height: 830}); await shot('body-narrow'); }
  // Back button, unfolded screen, timer, offline
  await t('nav button', 0); await a('startRoutine', 1); await a('exMenu', 0); await p.goBack(); await p.waitForTimeout(200); ok(!(await p.locator('#shade.on').count()) && await p.locator('.sg').count() > 0, 'back button closes a pop-up, not the app');
  await p.setViewportSize({width: 750, height: 830}); await a('check', 0); await wide('unfolded'); await shot('unfolded');
  await p.evaluate(() => { rest.end = Date.now() + 700; }); await p.waitForTimeout(1200); ok(await p.locator('#rest.done').count() === 1 && (await txt('#rest b')) === 'Go!', 'timer finishes');
  await p.setViewportSize({width: 340, height: 780}); await wide('narrow cover screen');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await cx.setOffline(true); await p.reload(); ok(await p.locator('.sg').count() > 0, 'opens with no signal');
  const real = errs.filter(e => !/ERR_INTERNET|Failed to load resource/.test(e)); ok(!real.length, 'no errors ' + real.join(' | ')); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('STOPPED', e.message); process.exit(1); });
