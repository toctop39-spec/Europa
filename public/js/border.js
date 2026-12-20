// ===== Граница рисуется КИСТЬЮ: режимы «забрать» (клетки соседа) и «отдать» (свои клетки), ластик, размер =====
'use strict';
const BD_MAX = 400;
// bd = { d: [[x,y,r,m], ...] } — отпечатки круглой кисти по порядку; m: 1 забрать, 0 отдать, 2 ластик
function bdStamp(map, s, an, bn) {
  const T = territoryOwner, x0 = s[0], y0 = s[1], r = s[2], m = s[3], r2 = r * r;
  for (let y = Math.max(0, y0 - r); y <= Math.min(OFF_H - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(OFF_W - 1, x0 + r); x++) {
    const dx = x - x0, dy = y - y0; if (dx * dx + dy * dy > r2) continue; const i = y * OFF_W + x;
    if (m === 2) map.delete(i); else if (m === 1) { if (T[i] === bn) map.set(i, 1); } else if (T[i] === an) map.set(i, 0);
  }
}
function bdMap(aId, bId, bd) { const map = new Map(), A = countryMap[aId], B = countryMap[bId]; if (!A || !B || !bd || !bd.d) return map; bd.d.forEach(s => bdStamp(map, s, A.numericId, B.numericId)); return map; }
function bdSplit(map) { const toA = [], toB = []; map.forEach((m, i) => (m === 1 ? toA : toB).push(i)); return { toA, toB }; }
function borderPlan(aId, bId, bd) { return bdSplit(bdMap(aId, bId, bd)); }
function cleanBd(bd) {
  if (!bd || !Array.isArray(bd.d)) return null;
  const d = bd.d.slice(0, BD_MAX).map(s => [clamp(Math.round(+s[0] || 0), 0, OFF_W - 1), clamp(Math.round(+s[1] || 0), 0, OFF_H - 1), clamp(Math.round(+s[2] || 5), 2, 40), +s[3] === 0 ? 0 : +s[3] === 2 ? 2 : 1]);
  return d.some(s => s[3] !== 2) ? { d } : null;
}
function borderPct(aId, bId, bd) { const pl = borderPlan(aId, bId, bd), B = countryMap[bId]; if (!B) return 0; return Math.max(0, pl.toA.length - pl.toB.length) / Math.max(1, cellsOf(B.numericId)) * 100; }
function applyBorder(aId, bId, bd) {
  const A = countryMap[aId], B = countryMap[bId], pl = borderPlan(aId, bId, bd); if (!A || !B) return 0;
  const ca = Math.max(1, cellsOf(A.numericId)), cb = Math.max(1, cellsOf(B.numericId));
  pl.toA.forEach(i => { territoryOwner[i] = A.numericId; warTroops[i] = 0; }); pl.toB.forEach(i => { territoryOwner[i] = B.numericId; warTroops[i] = 0; });
  if (pl.toA.length) transferEconomyShare(B, A, pl.toA.length / cb);
  if (pl.toB.length) transferEconomyShare(A, B, pl.toB.length / ca);
  mapDirty = true; return pl.toA.length;
}

// ---------- режим рисования ----------
let bdDraft = null;      // { kind: deal|surr|claim|goal, id (с кем), war, d, map, strokes, r, m, cv }
let bdView = null;       // просмотр предложения адресатом
let bdPainting = false, bdLast = null;
const CB_REASONS = ['территориальных претензиях', 'нарушении прав соотечественников', 'экономической агрессии', 'угрозе безопасности границ'];
function bdPanel(html) { let p = document.getElementById('bdPanel'); if (!p) { p = document.createElement('div'); p.id = 'bdPanel'; p.style.cssText = 'position:fixed;top:92px;left:50%;transform:translateX(-50%);z-index:90;background:#f1f5f9;border:2px solid #334155;padding:8px 10px;font-size:11px;max-width:520px;box-shadow:3px 3px 0 #0006'; document.body.appendChild(p); } p.style.display = html ? 'block' : 'none'; p.innerHTML = html || ''; }
function bdCanvas(plan, viewerIsA) {
  const cv = document.createElement('canvas'); cv.width = OFF_W; cv.height = OFF_H; const g = cv.getContext('2d');
  g.fillStyle = viewerIsA ? 'rgba(22,163,74,.65)' : 'rgba(220,38,38,.65)'; plan.toA.forEach(i => g.fillRect(i % OFF_W, (i / OFF_W) | 0, 1, 1));
  g.fillStyle = viewerIsA ? 'rgba(220,38,38,.65)' : 'rgba(22,163,74,.65)'; plan.toB.forEach(i => g.fillRect(i % OFF_W, (i / OFF_W) | 0, 1, 1)); return cv;
}
A.bdStart = function (kind, id, war) {
  const c = me(), o = countryMap[id]; if (!c || !o) return;
  const old = kind === 'deal' && deal && deal.bd ? deal.bd.d.map(s => s.slice()) : kind === 'surr' && window._surrBd ? window._surrBd.d.map(s => s.slice()) : [];
  bdDraft = { kind, id, war, d: old, strokes: [], r: 10, m: 1 }; bdDraft.map = bdMap(c.id, id, { d: old }); bdDraft.cv = bdCanvas(bdSplit(bdDraft.map), true);
  ['dealModal', 'surrenderModal'].forEach(n => { const e = $(n); if (e) e.style.display = 'none'; }); currentTool = 'border'; A.hubClose && A.hubClose();
  const mid = nearBorderPoint(c, o); if (mid) A.goto(mid[0], mid[1]); bdRenderPanel(); draw();
};
function nearBorderPoint(a, b) {
  const T = territoryOwner; let sx = 0, sy = 0, n = 0; for (let y = 1; y < OFF_H - 1; y += 2) for (let x = 1; x < OFF_W - 1; x += 2) { const i = y * OFF_W + x; if (T[i] === a.numericId && (T[i + 1] === b.numericId || T[i - 1] === b.numericId || T[i + OFF_W] === b.numericId || T[i - OFF_W] === b.numericId)) { sx += x; sy += y; n++; } }
  return n ? [Math.round(sx / n), Math.round(sy / n)] : null;
}
function bdStatText() { const n = { 0: 0, 1: 0 }; bdDraft.map.forEach(m => n[m]++); return `Забираете: <b style="color:#15803d">${n[1]}</b> секторов${bdDraft.kind === 'claim' || bdDraft.kind === 'goal' ? '' : ` · отдаёте: <b style="color:#b91c1c">${n[0]}</b>`}`; }
function bdRenderPanel() {
  if (!bdDraft) return bdPanel(''); const o = countryMap[bdDraft.id], k = bdDraft.kind, claim = k === 'claim' || k === 'goal';
  const M = (m, t, col) => `<button class="btn small ${bdDraft.m === m ? col : ''}" style="width:auto" onclick="bdDraft.m=${m};bdRenderPanel()">${t}</button>`;
  const title = k === 'claim' ? `📜 Обоснование войны против ${o.name} (15 ПВ)` : k === 'goal' ? `🎯 Цели войны: ${o.name}` : `✏ Граница с ${o.name}`;
  const help = claim ? 'Закрасьте кистью территории врага, которые хотите захватить: войска будут наступать именно туда.' : 'Закрасьте у соседа то, что хотите ЗАБРАТЬ, и на своей земле то, что готовы ОТДАТЬ.';
  bdPanel(`<b>${title}</b><br>${help}<br>
  ${k === 'claim' ? `Причина: <select id="bdReason">${CB_REASONS.map((r, i) => `<option value="${i}">${r}</option>`).join('')}</select><br>` : ''}
  ${M(1, '🟩 Забрать у ' + o.name, 'green')}${claim ? '' : M(0, '🟥 Отдать ' + o.name, 'red')}${M(2, '🧽 Ластик', 'blue')}
  Размер: <input type="range" min="2" max="40" value="${bdDraft.r}" oninput="bdDraft.r=+this.value;this.nextSibling.textContent=' '+this.value;draw()"> ${bdDraft.r}<br>
  <span id="bdStat">${bdStatText()}</span><br>
  <button class="btn small green" style="width:auto" onclick="A.bdDone()">ГОТОВО</button> <button class="btn small" style="width:auto" onclick="A.bdUndo()">Отменить штрих</button> <button class="btn small" style="width:auto" onclick="A.bdClear()">Очистить</button> <button class="btn small red" style="width:auto" onclick="A.bdCancel()">ОТМЕНА</button>`);
}
function bdApply(x, y) {
  const D = bdDraft; if (!D) return; if (D.d.length >= BD_MAX) { if (!D._w) { D._w = 1; toast('Лимит кисти исчерпан — очистите или отмените штрихи', 'warn'); } return; }
  const c = me(), s = [Math.round(x), Math.round(y), D.r, D.m]; D.d.push(s); bdStamp(D.map, s, c.numericId, countryMap[D.id].numericId);
  const g = D.cv.getContext('2d'), r = s[2], r2 = r * r; // перерисовываем только квадрат под отпечатком
  for (let yy = Math.max(0, s[1] - r); yy <= Math.min(OFF_H - 1, s[1] + r); yy++) for (let xx = Math.max(0, s[0] - r); xx <= Math.min(OFF_W - 1, s[0] + r); xx++) {
    if ((xx - s[0]) ** 2 + (yy - s[1]) ** 2 > r2) continue; const m = D.map.get(yy * OFF_W + xx);
    if (m === undefined) g.clearRect(xx, yy, 1, 1); else { g.fillStyle = m === 1 ? 'rgba(22,163,74,.65)' : 'rgba(220,38,38,.65)'; g.clearRect(xx, yy, 1, 1); g.fillRect(xx, yy, 1, 1); }
  }
}
window.bdPaintStart = function (w) { if (!bdDraft) return; bdPainting = true; bdDraft._w = 0; bdDraft.strokes.push(bdDraft.d.length); bdLast = [w.x, w.y]; bdApply(w.x, w.y); window.bdPainting = true; draw(); };
window.bdPaintMove = function (w) {
  if (bdPainting && bdDraft) { const dx = w.x - bdLast[0], dy = w.y - bdLast[1], step = Math.max(1, bdDraft.r * 0.5), n = Math.floor(Math.hypot(dx, dy) / step);
    for (let k = 1; k <= n; k++) bdApply(bdLast[0] + dx * k / n, bdLast[1] + dy * k / n); if (n) bdLast = [w.x, w.y]; const st = $('bdStat'); if (st) st.innerHTML = bdStatText(); }
  if (!window._bdRaf) window._bdRaf = requestAnimationFrame(() => { window._bdRaf = 0; draw(); });
};
window.bdPaintEnd = function () { bdPainting = false; window.bdPainting = false; if (bdDraft && bdDraft.strokes.length && bdDraft.strokes[bdDraft.strokes.length - 1] === bdDraft.d.length) bdDraft.strokes.pop(); };
function bdRebuild() { const c = me(), D = bdDraft; D.map = bdMap(c.id, D.id, { d: D.d }); D.cv = bdCanvas(bdSplit(D.map), true); bdRenderPanel(); draw(); }
A.bdUndo = () => { if (!bdDraft || !bdDraft.strokes.length) return; bdDraft.d.length = bdDraft.strokes.pop(); bdRebuild(); };
A.bdClear = () => { if (bdDraft) { bdDraft.d = []; bdDraft.strokes = []; bdRebuild(); } };
function bdBack(k) { bdDraft = null; currentTool = 'inspect'; bdPainting = false; window.bdPainting = false; bdPanel(''); if (k === 'deal') { $('dealModal').style.display = 'flex'; renderDeal(); } else if (k === 'surr') { const e = $('surrenderModal'); if (e) e.style.display = 'flex'; const s = $('surrBdNote'); if (s) s.innerHTML = window._surrBd ? '✔ граница нарисована' : ''; } draw(); }
A.bdCancel = () => { if (bdDraft) bdBack(bdDraft.kind); };
A.bdDone = () => {
  const D = bdDraft; if (!D) return; const bd = cleanBd({ d: D.d }), k = D.kind, reason = ($('bdReason') || {}).value;
  if (k === 'deal') { deal.bd = bd; bdBack(k); }
  else if (k === 'surr') { window._surrBd = bd; bdBack(k); }
  else if (k === 'claim') { bdBack(k); sendCmd('cbExec', [D.id, +reason || 0, bd]); }
  else if (k === 'goal') { if (!bd) return toast('Закрасьте хотя бы немного территории врага', 'warn'); bdBack(k); sendCmd('setClaims', [D.war, bd]); }
};
window.borderRowHTML = function () {
  const c = me(); let s = `<div class="row"><span><b>Пересмотр границы</b>: закрасьте кистью, что забрать и что отдать</span><span><button class="btn small" onclick="A.bdStart('deal',deal.id)">${deal.bd ? '✏ Изменить' : '✏ Нарисовать'}</button>${deal.bd ? ' <button class="btn small" onclick="deal.bd=null;renderDeal()">Сбросить</button>' : ''}</span></div>`;
  if (deal.bd) { const pl = borderPlan(c.id, deal.id, deal.bd); s += `<div style="font-size:11px;margin:2px 0 6px">Вы получите <b style="color:#15803d">${pl.toA.length}</b> секторов, отдадите <b style="color:#b91c1c">${pl.toB.length}</b></div>`; }
  return s;
};
// Цели войны из закрашенных клеток: делим на районы (блоки 30×30), войска идут туда
function claimGoals(w, cid, bd) {
  if (!w || !bd) return; const en = w.a === cid ? w.b : w.a, cells = borderPlan(cid, en, bd).toA; if (!cells.length) return; const Bk = {};
  cells.forEach(i => { const k = ((i % OFF_W) / 30 | 0) + ',' + ((((i / OFF_W) | 0)) / 30 | 0); (Bk[k] = Bk[k] || []).push(i); });
  w.tg = w.tg || {}; w.tg[cid] = Object.values(Bk).sort((a, b) => b.length - a.length).slice(0, 6).map(cl => { let sx = 0, sy = 0; cl.forEach(i => { sx += i % OFF_W; sy += (i / OFF_W) | 0; }); return { x: Math.round(sx / cl.length), y: Math.round(sy / cl.length), n0: cl.length, done: 0, cl }; });
  if (w.hold) delete w.hold[cid];
}
function goalLeft(en, g) { if (g.cl) { const n = countryMap[en].numericId; let c = 0; g.cl.forEach(i => { if (territoryOwner[i] === n) c++; }); return c; } return enemyCount(en, g.x, g.y); }

// ---------- просмотр предложения адресатом ----------
A.docPreview = function (docId) {
  const d = docs.find(x => x.id === docId); if (!d || !d.bd) return;
  const plan = borderPlan(d.bd.a, d.bd.b, d.bd.bd); bdView = { docId, a: d.bd.a, b: d.bd.b, bd: d.bd.bd, plan, cv: bdCanvas(plan, me() && me().id === d.bd.a) };
  A.hubClose(); const cl = plan.toA.concat(plan.toB), mx = cl.length ? Math.round(cl.reduce((s, i) => s + i % OFF_W, 0) / cl.length) : 0, my = cl.length ? Math.round(cl.reduce((s, i) => s + ((i / OFF_W) | 0), 0) / cl.length) : 0; A.goto(mx, my);
  bdViewPanel(); draw();
};
function bdViewPanel() {
  if (!bdView) return bdPanel(''); const d = docs.find(x => x.id === bdView.docId), A_ = countryMap[bdView.a], me_ = me(); const iAmB = me_ && me_.id === bdView.b;
  const gain = iAmB ? bdView.plan.toB.length : bdView.plan.toA.length, loss = iAmB ? bdView.plan.toA.length : bdView.plan.toB.length;
  const pending = d && d.status === 'pending';
  bdPanel(`<b>🗺 Предложение новой границы от ${A_.name}</b><br>Вы получите: <b style="color:#15803d">${gain}</b> секторов (зелёные) · потеряете: <b style="color:#b91c1c">${loss}</b> (красные). Жёлтая линия — предлагаемая граница.<br>
  ${pending ? `<button class="btn small green" style="width:auto" onclick="A.bdViewClose();A.docDo(${d.id},0)">ПРИНЯТЬ</button> <button class="btn small red" style="width:auto" onclick="A.bdViewClose();A.docDo(${d.id},1)">ОТКЛОНИТЬ</button> ` : '<i>Документ уже закрыт.</i> '}<button class="btn small" style="width:auto" onclick="A.bdViewClose();A.hub(\'docs\')">Закрыть просмотр</button>`);
}
A.bdViewClose = () => { bdView = null; bdPanel(''); draw(); };

// ---------- рисование поверх карты ----------
(function () {
  const f = window.draw;
  window.draw = function () {
    f.apply(this, arguments); if (suppressUI || !ctx) return; const g = ctx;
    const cvs = bdDraft ? bdDraft.cv : bdView ? bdView.cv : null;
    if (cvs) { g.save(); g.translate(panX, panY); g.scale(scale, scale); g.imageSmoothingEnabled = false; g.drawImage(cvs, 0, 0); g.restore(); }
    if (bdDraft && currentTool === 'border') { const w = screenToWorld(lastMouseX, lastMouseY); g.save(); g.translate(panX, panY); g.scale(scale, scale); g.strokeStyle = bdDraft.m === 1 ? '#16a34a' : bdDraft.m === 0 ? '#dc2626' : '#2563eb'; g.lineWidth = 2 / scale; g.beginPath(); g.arc(w.x, w.y, bdDraft.r, 0, 7); g.stroke(); g.restore(); }
    // притязания (цели войны) игрока: клетки, которые ещё у врага
    activeWars.forEach(w => { const l = w.tg && w.tg[LOCAL]; if (!l) return; const en = w.a === LOCAL ? w.b : w.a, n = countryMap[en].numericId; g.save(); g.translate(panX, panY); g.scale(scale, scale); g.fillStyle = 'rgba(250,204,21,.38)';
      l.forEach(t => { if (!t.cl || t.done) return; t.cl.forEach(i => { if (territoryOwner[i] === n) g.fillRect(i % OFF_W, (i / OFF_W) | 0, 1, 1); }); }); g.restore(); });
  };
})();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && bdDraft) A.bdCancel(); else if (e.key === 'Enter' && bdDraft) A.bdDone(); });
