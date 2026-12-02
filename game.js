// ================================================================
//  SKI SLALOM — PewPlay
//  @bg #dfeaf4
//  @accent #e0383a
//  @files art.js
//  Discesa vista dall'alto su neve fresca: le porte rosse e blu vanno
//  passate in mezzo, gli abeti e le rocce vanno evitati. Lo sciatore
//  lascia la traccia degli sci. Slalom a tempo o discesa libera con
//  trampolini. Il pendio è una superficie continua: più si punta a
//  valle, più si accelera.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp, rand } = PP;
  const A = PP.art;
  const GAME_ID = 'ski-slalom';
  const COURSES = [{ label: 'Blue run', gates: 20, gap: 300, swing: 150, width: 130, trees: 0.6 }, { label: 'Red run', gates: 28, gap: 270, swing: 210, width: 112, trees: 1 }, { label: 'Black run', gates: 36, gap: 240, swing: 260, width: 96, trees: 1.4 }];

  let mode = 0, course = 1, frozen = false, auto = false;
  let G = null, geo = {};

  function build() {
    const C = COURSES[course], rng = A.rng(Math.floor(Math.random() * 1e6)), objs = [], gates = [];
    let gx = 0;
    if (mode === 0) {
      for (let i = 0; i < C.gates; i++) { gx = clamp(gx + (i % 2 ? 1 : -1) * C.swing * (0.6 + rng() * 0.6), -330, 330); gates.push({ y: 500 + i * C.gap, x: gx, w: C.width, col: i % 2 ? '#2a5ad8' : '#e0383a', state: 0 }); }
      const end = 500 + C.gates * C.gap + 300;
      for (let y = 200; y < end; y += 22) { if (rng() < 0.7 * C.trees) { const side = rng() < 0.5 ? -1 : 1, x = side * (360 + rng() * 420); objs.push({ x, y: y + rng() * 30, kind: rng() < 0.85 ? 'tree' : 'rock', s: 0.8 + rng() * 0.6 }); } }
      // qualche ostacolo vicino al tracciato, ma lontano dalle porte
      for (let i = 0; i < C.gates - 1; i++) if (rng() < 0.35 * C.trees) { const a = gates[i], b = gates[i + 1], y = (a.y + b.y) / 2, x = (a.x + b.x) / 2 + (rng() < 0.5 ? -1 : 1) * (150 + rng() * 80); objs.push({ x, y, kind: rng() < 0.7 ? 'tree' : 'rock', s: 0.8 + rng() * 0.4 }); }
      G.finishY = end;
    }
    G.objs = objs; G.gates = gates; G.genY = 0; G.rng = rng;
  }
  function genFree(upto) {
    // discesa libera: ostacoli generati man mano, sempre più fitti
    const rng = G.rng;
    while (G.genY < upto) {
      G.genY += 60; const dens = Math.min(0.9, 0.25 + G.genY / 30000);
      if (rng() < dens) G.objs.push({ x: G.x + (rng() - 0.5) * 1400, y: G.genY + 600, kind: rng() < 0.75 ? 'tree' : rng() < 0.6 ? 'rock' : 'ramp', s: 0.8 + rng() * 0.6 });
      if (rng() < 0.08) G.objs.push({ x: G.x + (rng() - 0.5) * 600, y: G.genY + 600, kind: 'flag', s: 1 });
    }
    G.objs = G.objs.filter(o => o.y > G.y - 400);
  }
  function newGame() {
    G = { x: 0, y: 0, v: 0, ang: 0, target: 0, t: 0, fallT: 0, air: 0, airV: 0, tracks: [], missed: 0, passed: 0, penalty: 0, done: false, started: false, bonus: 0, msg: '', msgT: 0, snowfx: [] };
    build();
  }
  function prep() { newGame(); }
  function start() { prep(); G.started = true; store.set('played', store.get('played', 0) + 1); }
  function say(t, c, d = 1) { G.msg = t; G.msgT = d; G.msgCol = c; }

  function crash() { G.fallT = 1.1; G.v = 0; sfx.noise(0.4, 0.15, 600); sfx.tone(180, 0.2, 'triangle', 0.06); for (let k = 0; k < 20; k++) G.snowfx.push({ x: G.x, y: G.y, vx: rand(-120, 120), vy: rand(-200, 20), t: 0.8 }); }
  function update(dt) {
    if (!G) return;
    G.msgT -= dt;
    for (const s of G.snowfx) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 400 * dt; } G.snowfx = G.snowfx.filter(s => s.t > 0);
    if (frozen || G.done || !G.started) return;
    dt = Math.min(dt, 1 / 30);
    G.t += dt;
    if (auto) { const g = G.gates.find(g => g.y > G.y + 10); const tx = g ? g.x : 0, dy = g ? Math.max(40, g.y - G.y) : 300; G.target = clamp(Math.atan2(tx - G.x, dy) * 1.2, -1.2, 1.2); if (G.v > 520 && Math.abs(tx - G.x) > 60) G.target *= 1.25; }
    if (G.fallT > 0) { G.fallT -= dt; return; }
    G.ang = lerp(G.ang, G.target, Math.min(1, dt * 5));
    const ca = Math.cos(G.ang);
    if (G.air > 0) { G.air -= dt; }
    else G.v += (430 * ca * ca - 0.0018 * G.v * G.v - (Math.abs(G.ang) > 1.15 ? 260 : 25)) * dt;
    G.v = clamp(G.v, 0, 900);
    const px = G.x, py = G.y;
    G.x += Math.sin(G.ang) * G.v * dt; G.y += ca * G.v * dt;
    if (G.air <= 0 && G.v > 40) { G.tracks.push([G.x, G.y, G.ang]); if (G.tracks.length > 400) G.tracks.shift(); if (Math.random() < G.v / 3000) sfx.noise(0.06, 0.012, 3500); }
    if (mode === 1) genFree(G.y + 900);
    // ostacoli
    if (G.air <= 0) for (const o of G.objs) {
      if (Math.abs(o.y - G.y) > 30) continue;
      const r = o.kind === 'tree' ? 22 * o.s : o.kind === 'rock' ? 20 * o.s : o.kind === 'ramp' ? 36 : 0;
      if (o.kind === 'flag') { if (!o.got && Math.hypot(o.x - G.x, o.y - G.y) < 26) { o.got = true; G.bonus += 50; say('+50', '#2a5ad8'); sfx.tone(880, 0.08, 'triangle', 0.1); } continue; }
      if (Math.abs(o.x - G.x) < r && Math.abs(o.y - G.y) < 16) { if (o.kind === 'ramp') { if (G.air <= 0 && !o.used) { o.used = true; G.air = 0.5 + G.v / 1400; G.airMax = G.air; G.bonus += Math.round(G.v / 10); say(`Jump! +${Math.round(G.v / 10)}`, '#e0383a'); sfx.tone(520, 0.2, 'triangle', 0.08); } } else crash(); break; }
    }
    // porte
    for (const g of G.gates) {
      if (g.state || !(py < g.y && G.y >= g.y)) continue;
      const tx = lerp(px, G.x, (g.y - py) / (G.y - py));
      if (Math.abs(tx - g.x) <= g.w / 2) { g.state = 1; G.passed++; sfx.tone(700 + G.passed * 10, 0.06, 'triangle', 0.08); }
      else { g.state = 2; G.missed++; G.penalty += 3; say('Missed gate +3s', '#e0383a', 1.2); sfx.tone(200, 0.2, 'square', 0.05); }
    }
    if (mode === 0 && G.y >= G.finishY) finish();
  }
  function finish() {
    G.done = true;
    if (mode === 0) {
      const total = +(G.t + G.penalty).toFixed(2), k = `best${course}`, best = store.get(k, 0), rec = !best || total < best; if (rec) store.set(k, total);
      sfx.win(); PP.game.overDelay = 800;
      PP.result({ title: rec ? 'New course record!' : 'Finish!', score: `${total.toFixed(2)}s`, label: COURSES[course].label, record: rec && best > 0, best: best ? `${Math.min(best, total).toFixed(2)}s` : undefined, stats: [{ label: 'Gates', value: `${G.passed}/${G.gates.length}` }, { label: 'Penalty', value: `${G.penalty}s` }] });
    }
  }
  function freeOver() {
    const score = Math.round(G.y / 10) + G.bonus, best = store.get('free', 0), rec = score > best; if (rec) store.set('free', score);
    G.done = true; PP.game.overDelay = 400;
    PP.result({ title: rec ? 'New record!' : 'Wipe out!', score, label: 'points', record: rec && best > 0, best: Math.max(best, score), stats: [{ label: 'Distance', value: `${Math.round(G.y / 10)} m` }, { label: 'Bonus', value: G.bonus }] });
  }

  // ── DISEGNO ─────────────────────────────────────
  function layout() { const W = PP.W, H = PP.H; geo = { W, H, k: Math.min(1.6, Math.max(0.7, Math.min(W, H) / 470)), sy: H * 0.3 }; }
  const S = (x, y) => ({ x: geo.W / 2 + (x - G.x * 0.85) * geo.k, y: geo.sy + (y - G.y) * geo.k });
  function snow(ctx, W, H) {
    const tile = 256, ox = (-(G.x * 0.85) * geo.k) % tile, oy = (-(G.y) * geo.k) % tile;
    const spr = A.sprite('snowtile', tile, tile, (c) => {
      c.fillStyle = '#eef4fa'; c.fillRect(0, 0, tile, tile);
      const r = A.rng(3); for (let i = 0; i < 1600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(160,190,220,.12)' : 'rgba(255,255,255,.9)'; c.fillRect(r() * tile, r() * tile, 1 + r() * 2, 1); }
      for (let i = 0; i < 3; i++) { c.strokeStyle = 'rgba(170,200,230,.08)'; c.lineWidth = 10; c.beginPath(); const y = r() * tile; c.moveTo(0, y); c.bezierCurveTo(tile * 0.3, y + 20, tile * 0.7, y - 20, tile, y); c.stroke(); }
    });
    for (let x = ox - tile; x < W; x += tile) for (let y = oy - tile; y < H; y += tile) ctx.drawImage(spr, x, y);
    const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(120,150,190,.18)'); g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,150,190,.18)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function tree(ctx, x, y, s) {
    const k = geo.k * s;
    ctx.fillStyle = 'rgba(60,90,130,.18)'; ctx.beginPath(); ctx.ellipse(x + 10 * k, y + 6 * k, 26 * k, 9 * k, 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 4 * k, y - 8 * k, 8 * k, 12 * k);
    for (let i = 0; i < 4; i++) {
      const w = (28 - i * 6) * k, yy = y - 6 * k - i * 14 * k;
      ctx.fillStyle = i % 2 ? '#24603a' : '#1e5232'; ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x, yy - 24 * k); ctx.lineTo(x + w, yy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.moveTo(x - w * 0.7, yy - 4 * k); ctx.lineTo(x, yy - 24 * k); ctx.lineTo(x - w * 0.15, yy - 8 * k); ctx.lineTo(x - w * 0.4, yy - 3 * k); ctx.closePath(); ctx.fill();
    }
  }
  function rock(ctx, x, y, s) {
    const k = geo.k * s;
    ctx.fillStyle = 'rgba(60,90,130,.2)'; ctx.beginPath(); ctx.ellipse(x + 6 * k, y + 4 * k, 24 * k, 8 * k, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a6a72'; ctx.beginPath(); ctx.moveTo(x - 22 * k, y + 2 * k); ctx.lineTo(x - 14 * k, y - 12 * k); ctx.lineTo(x + 2 * k, y - 16 * k); ctx.lineTo(x + 20 * k, y - 6 * k); ctx.lineTo(x + 22 * k, y + 4 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.moveTo(x - 14 * k, y - 12 * k); ctx.lineTo(x + 2 * k, y - 16 * k); ctx.lineTo(x + 14 * k, y - 9 * k); ctx.lineTo(x - 2 * k, y - 8 * k); ctx.closePath(); ctx.fill();
  }
  function ramp(ctx, x, y) { const k = geo.k; ctx.fillStyle = '#c8d8ea'; ctx.beginPath(); ctx.moveTo(x - 36 * k, y + 8 * k); ctx.lineTo(x + 36 * k, y + 8 * k); ctx.lineTo(x + 30 * k, y - 10 * k); ctx.lineTo(x - 30 * k, y - 10 * k); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 30 * k, y - 10 * k, 60 * k, 5 * k); ctx.fillStyle = '#e0383a'; for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * 12 * k - 2, y - 10 * k, 4, 5 * k); }
  function pole(ctx, x, y, col, flagSide) {
    const k = geo.k;
    ctx.strokeStyle = 'rgba(60,90,130,.25)'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14 * k, y + 5 * k); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 3.5 * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34 * k); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 34 * k); ctx.lineTo(x + flagSide * 18 * k, y - 28 * k + Math.sin(PP.time * 8 + x) * 2); ctx.lineTo(x, y - 20 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(x, y - 33 * k); ctx.lineTo(x + flagSide * 9 * k, y - 30 * k); ctx.lineTo(x, y - 28 * k); ctx.fill();
  }
  function skier(ctx) {
    const p = S(G.x, G.y), k = geo.k * 1.15, a = G.fallT > 0 ? G.fallT * 9 : G.ang, lift = G.air > 0 ? Math.sin((1 - G.air / G.airMax) * Math.PI) * 30 * k : 0;
    ctx.fillStyle = 'rgba(60,90,130,.25)'; ctx.beginPath(); ctx.ellipse(p.x + 6 * k, p.y + 6 * k, 14 * k, 6 * k, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(p.x, p.y - lift); ctx.rotate(-a * 0.9);
    if (G.fallT > 0) { ctx.rotate(1.2); }
    // sci
    ctx.strokeStyle = '#1a1a2a'; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 5 * k, -16 * k); ctx.lineTo(s * 5 * k, 18 * k); ctx.stroke(); }
    ctx.strokeStyle = '#e0383a'; ctx.lineWidth = 2 * k; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 5 * k, 14 * k); ctx.lineTo(s * 5 * k, 18 * k); ctx.stroke(); }
    // bastoncini
    ctx.strokeStyle = '#8a8a96'; ctx.lineWidth = 1.5 * k; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 10 * k, -2 * k); ctx.lineTo(s * 15 * k, -14 * k); ctx.stroke(); }
    // corpo visto dall'alto: giacca, casco
    ctx.fillStyle = '#e0383a'; ctx.beginPath(); ctx.ellipse(0, 0, 10 * k, 7 * k, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#b02828'; ctx.beginPath(); ctx.ellipse(0, 2 * k, 10 * k, 4 * k, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#1a2a4a'; ctx.beginPath(); ctx.arc(0, 3 * k, 5 * k, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(-4 * k, 5 * k, 8 * k, 2 * k);
    ctx.restore();
  }
  function draw(ctx, W, H) {
    if (!G) prep();
    layout(); snow(ctx, W, H);
    // tracce degli sci
    ctx.strokeStyle = 'rgba(150,180,215,.55)'; ctx.lineWidth = 2;
    for (const s of [-1, 1]) { ctx.beginPath(); let first = true; for (const [x, y, a] of G.tracks) { const p = S(x + Math.cos(a) * 5 * s, y - Math.sin(a) * 5 * s); if (p.y < -20) { first = true; continue; } first ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); first = false; } ctx.stroke(); }
    // oggetti ordinati per y, con lo sciatore inserito al suo posto
    const items = [];
    for (const o of G.objs) { const p = S(o.x, o.y); if (p.y < -60 || p.y > H + 80 || p.x < -80 || p.x > W + 80) continue; items.push({ y: o.y, f: () => (o.kind === 'tree' ? tree(ctx, p.x, p.y, o.s) : o.kind === 'rock' ? rock(ctx, p.x, p.y, o.s) : o.kind === 'ramp' ? ramp(ctx, p.x, p.y) : !o.got && pole(ctx, p.x, p.y, '#2a5ad8', 1)) }); }
    for (const g of G.gates) { const a = S(g.x - g.w / 2, g.y), b = S(g.x + g.w / 2, g.y); if (a.y < -60 || a.y > H + 80) continue; items.push({ y: g.y, f: () => { if (g.state === 1) { ctx.strokeStyle = 'rgba(80,200,120,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } pole(ctx, a.x, a.y, g.state === 2 ? '#999' : g.col, 1); pole(ctx, b.x, b.y, g.state === 2 ? '#999' : g.col, -1); } }); }
    if (mode === 0) { const a = S(-500, G.finishY), b = S(500, G.finishY); if (a.y < H + 40) items.push({ y: G.finishY, f: () => { for (let i = 0; i < 40; i++) { ctx.fillStyle = i % 2 ? '#1a1a1a' : '#fff'; ctx.fillRect(lerp(a.x, b.x, i / 40), a.y - 6, (b.x - a.x) / 40, 12); } PP.text('FINISH', (a.x + b.x) / 2, a.y - 30, 22 * geo.k, '#e0383a', 'center', 900); } }); }
    items.push({ y: G.y, f: () => skier(ctx) });
    items.sort((p, q) => p.y - q.y).forEach(i => i.f());
    for (const s of G.snowfx) { const p = S(s.x, s.y); ctx.fillStyle = `rgba(255,255,255,${s.t})`; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); }
    // HUD
    A.panel(ctx, 12, 10, 170, 52, 12, '#1a2a4a', { depth: 3 });
    if (mode === 0) { PP.text(`${(G.t + G.penalty).toFixed(2)}s`, 26, 32, 20, '#fff', 'left', 900); PP.text(`Gates ${G.passed}/${G.gates.length}${G.missed ? ` · ${G.missed} missed` : ''}`, 26, 52, 11, 'rgba(255,255,255,.7)', 'left', 750); }
    else { PP.text(`${Math.round(G.y / 10) + G.bonus}`, 26, 32, 20, '#fff', 'left', 900); PP.text(`${Math.round(G.y / 10)} m · ${Math.round(G.v / 8)} km/h`, 26, 52, 11, 'rgba(255,255,255,.7)', 'left', 750); }
    if (G.msgT > 0) { ctx.globalAlpha = clamp(G.msgT * 2, 0, 1); PP.text(G.msg, W / 2, H * 0.16, 24, G.msgCol, 'center', 900); ctx.globalAlpha = 1; }
    if (G.t < 3 && !auto && !frozen) PP.text('Drag or hold left/right to carve · point downhill to speed up', W / 2, H - 18, 13, '#1a3a6a', 'center', 800);
    if (mode === 1 && G.fallT > 0 && !G.done && !auto) { G.lives = (G.lives ?? 3); if (!G.countedFall) { G.countedFall = true; G.lives--; if (G.lives <= 0) freeOver(); } }
    if (G.fallT <= 0) G.countedFall = false;
    if (mode === 1) for (let i = 0; i < (G.lives ?? 3); i++) PP.text('⛷', W - 130 - i * 22, 30, 18, '#1a3a6a', 'center', 800);
  }

  // ── INPUT ───────────────────────────────────────
  let drag = null;
  function pointerDown(p) { if (!G || auto) return; drag = { x: p.x, base: G.target }; G.target = clamp((p.x - geo.W / 2) / (geo.W * 0.3), -1.3, 1.3); }
  function pointerMove(p) { if (drag) G.target = clamp((p.x - geo.W / 2) / (geo.W * 0.3), -1.3, 1.3); }
  function pointerUp() { drag = null; }
  function keyDown(code) { if (!G || auto) return; if (code === 'ArrowLeft' || code === 'KeyA') G.target = clamp(G.target - 0.35, -1.3, 1.3); if (code === 'ArrowRight' || code === 'KeyD') G.target = clamp(G.target + 0.35, -1.3, 1.3); if (code === 'ArrowDown' || code === 'KeyS') G.target = 0; }

  function demo(n) {
    mode = n === 3 ? 1 : 0; course = n === 2 ? 2 : 1; start(); auto = true; frozen = false;
    for (let k = 0; k < [0, 200, 420, 300][n]; k++) update(1 / 60);
    frozen = true; auto = false;
  }
  function icon(c, S2) {
    c.fillStyle = '#eef4fa'; c.fillRect(0, 0, S2, S2);
    const g2 = geo, G2 = G; geo = { k: S2 / 200, W: S2, H: S2, sy: S2 / 2 }; G = { x: 0, y: 0, ang: 0.4, fallT: 0, air: 0 };
    c.strokeStyle = 'rgba(150,180,215,.7)'; c.lineWidth = 2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(S2 * 0.2 + s * 5, 0); c.quadraticCurveTo(S2 * 0.15, S2 * 0.3, S2 * 0.5 + s * 5, S2 * 0.5); c.stroke(); }
    pole(c, S2 * 0.25, S2 * 0.8, '#e0383a', 1); pole(c, S2 * 0.75, S2 * 0.8, '#e0383a', -1); tree(c, S2 * 0.85, S2 * 0.35, 1.2);
    skier(c); geo = g2; G = G2;
  }

  PP.run({
    id: GAME_ID,
    title: 'Ski Slalom',
    intro: 'Carve down the mountain through the red and blue gates as fast as you can.\nMissing a gate costs three seconds, and trees stop you dead.',
    stats: () => [{ label: mode === 0 ? 'Best time' : 'Best run', value: mode === 0 ? (store.get(`best${course}`, 0) ? `${store.get(`best${course}`)}s` : '—') : store.get('free', 0), hi: true }, { label: 'Runs', value: store.get('played', 0) }],
    choices: () => [
      { label: 'Event', style: 'cards', value: mode, onChange: i => { mode = i; PP.showMain(); }, options: [{ label: 'Slalom', desc: 'Race through every gate against the clock' }, { label: 'Free ride', desc: 'Endless descent with jumps: three falls and you’re out' }] },
      ...(mode === 0 ? [{ label: 'Course', options: COURSES.map(c => c.label), value: course, onChange: i => { course = i; PP.showMain(); }, descs: ['Wide gates, gentle turns', 'The classic course', 'Narrow gates, tight turns'] }] : []),
    ],
    playLabel: 'Push off',
    pauseText: () => (mode === 0 ? `${(G.t + G.penalty).toFixed(1)}s` : `${Math.round(G.y / 10)} m`),
    init() { mode = store.get('mode', 0); course = store.get('course', 1); },
    start() { auto = false; frozen = false; store.set('mode', mode); store.set('course', course); start(); if (mode === 1) G.lives = 3; },
    update, draw, pointerDown, pointerMove, pointerUp, keyDown, demo, icon,
  });
})();
