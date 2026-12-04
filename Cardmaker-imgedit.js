/*@ver*/(window.__jsVer=window.__jsVer||{})["Cardmaker-imgedit.js"]="b090cc7ad9";/*@end*/// ============================================================
//  Cardmaker-imgedit.js — 画像追加時のかんたん編集（切り抜き・印付け）
//  ─────────────────────────────────────────────
//  カードの問題／解答／解説に画像を追加する直前に開く全画面エディタ。
//  ・切り抜き：枠の角・辺をドラッグ、中をドラッグで移動
//  ・印付け：ペン／四角／丸／矢印（色4種）、1つ前に戻す
//  window.cmEditImage(dataUrl) → Promise<string|null>（nullはキャンセル）
//  元画像は変更せず、完了時に「切り抜き範囲＋印」を1枚のJPEGに描き直して返す。
// ============================================================
(function () {
  const COLORS = ['#ef4444', '#2563eb', '#16a34a', '#111827'];
  const TOOLS = [['crop', '切り抜き'], ['pen', 'ペン'], ['rect', '四角'], ['ellipse', '丸'], ['arrow', '矢印']];
  const MIN_CROP = 24;

  let root = null, canvas = null, ctx = null, img = null, resolveFn = null;
  let tool = 'pen', color = COLORS[0];
  let opening = false;
  let ops = [], draft = null, crop = null, drag = null;

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function lw() { return Math.max(3, Math.round(Math.max(img.naturalWidth, img.naturalHeight) / 160)); }

  function build() {
    root = h('div', 'ie-overlay');
    const top = h('div', 'ie-bar');
    const cancel = h('button', 'btn btn-ghost btn-sm', 'キャンセル'); cancel.type = 'button';
    const undo = h('button', 'btn btn-ghost btn-sm', '1つ戻す'); undo.type = 'button';
    const done = h('button', 'btn btn-blue btn-sm', '追加'); done.type = 'button';
    cancel.addEventListener('click', () => finish(null));
    undo.addEventListener('click', () => { ops.pop(); draw(); });
    done.addEventListener('click', () => { let r = null; try { r = render(); } catch (e) { console.warn('[imgedit]', e); } finish(r); });
    top.append(cancel, undo, done);

    const stage = h('div', 'ie-stage');
    canvas = h('canvas', 'ie-canvas');
    stage.appendChild(canvas);
    ctx = canvas.getContext('2d');
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    const tools = h('div', 'ie-tools');
    TOOLS.forEach(([id, label]) => {
      const b = h('button', 'ie-tool', label); b.type = 'button'; b.dataset.tool = id;
      b.addEventListener('click', () => { tool = id; sync(); draw(); });
      tools.appendChild(b);
    });
    const colors = h('div', 'ie-colors');
    COLORS.forEach(c => {
      const b = h('button', 'ie-color'); b.type = 'button'; b.dataset.color = c;
      b.style.background = c; b.setAttribute('aria-label', '色 ' + c);
      b.addEventListener('click', () => { color = c; sync(); });
      colors.appendChild(b);
    });
    const reset = h('button', 'ie-tool ie-reset', '切り抜きを戻す'); reset.type = 'button';
    reset.addEventListener('click', () => { crop = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }; draw(); });
    const row = h('div', 'ie-row'); row.append(colors, reset);
    const foot = h('div', 'ie-foot'); foot.append(tools, row);
    root.append(top, stage, foot);
    document.body.appendChild(root);
    window.addEventListener('resize', fit);
  }

  function sync() {
    root.querySelectorAll('.ie-tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    root.querySelectorAll('.ie-color').forEach(b => b.classList.toggle('on', b.dataset.color === color));
    root.querySelector('.ie-colors').style.visibility = tool === 'crop' ? 'hidden' : '';
    root.querySelector('.ie-reset').style.display = tool === 'crop' ? '' : 'none';
  }

  function fit() {
    if (!root || !img) return;
    const st = root.querySelector('.ie-stage');
    const aw = st.clientWidth - 16, ah = st.clientHeight - 16;
    const s = Math.min(aw / img.naturalWidth, ah / img.naturalHeight, 1.6);
    canvas.style.width = Math.max(40, Math.floor(img.naturalWidth * s)) + 'px';
    canvas.style.height = Math.max(40, Math.floor(img.naturalHeight * s)) + 'px';
    draw();
  }

  // 画面座標 → 画像座標
  function pt(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.min(img.naturalWidth, Math.max(0, (e.clientX - r.left) * img.naturalWidth / r.width)),
      y: Math.min(img.naturalHeight, Math.max(0, (e.clientY - r.top) * img.naturalHeight / r.height)),
    };
  }
  function pxPerImg() { return canvas.getBoundingClientRect().width / img.naturalWidth || 1; }

  function drawOp(c, o, line) {
    c.save();
    c.strokeStyle = o.color; c.fillStyle = o.color; c.lineWidth = line;
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (o.t === 'pen') {
      c.beginPath();
      o.pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      if (o.pts.length === 1) c.lineTo(o.pts[0].x + 0.01, o.pts[0].y);
      c.stroke();
    } else if (o.t === 'rect') {
      c.strokeRect(Math.min(o.a.x, o.b.x), Math.min(o.a.y, o.b.y), Math.abs(o.b.x - o.a.x), Math.abs(o.b.y - o.a.y));
    } else if (o.t === 'ellipse') {
      c.beginPath();
      c.ellipse((o.a.x + o.b.x) / 2, (o.a.y + o.b.y) / 2, Math.abs(o.b.x - o.a.x) / 2, Math.abs(o.b.y - o.a.y) / 2, 0, 0, Math.PI * 2);
      c.stroke();
    } else if (o.t === 'arrow') {
      const dx = o.b.x - o.a.x, dy = o.b.y - o.a.y, len = Math.hypot(dx, dy);
      if (len > 1) {
        const ang = Math.atan2(dy, dx), head = Math.min(len * 0.6, line * 5);
        c.beginPath(); c.moveTo(o.a.x, o.a.y); c.lineTo(o.b.x - Math.cos(ang) * head * 0.6, o.b.y - Math.sin(ang) * head * 0.6); c.stroke();
        c.beginPath();
        c.moveTo(o.b.x, o.b.y);
        c.lineTo(o.b.x - head * Math.cos(ang - 0.45), o.b.y - head * Math.sin(ang - 0.45));
        c.lineTo(o.b.x - head * Math.cos(ang + 0.45), o.b.y - head * Math.sin(ang + 0.45));
        c.closePath(); c.fill();
      }
    }
    c.restore();
  }

  function draw() {
    if (!img || !canvas) return;
    const W = img.naturalWidth, H = img.naturalHeight;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const line = lw();
    ops.forEach(o => drawOp(ctx, o, line));
    if (draft) drawOp(ctx, draft, line);
    // 切り抜き枠の外を暗くする
    const dim = !(crop.x === 0 && crop.y === 0 && crop.w === W && crop.h === H);
    if (dim || tool === 'crop') {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(0, 0, W, crop.y);
      ctx.fillRect(0, crop.y + crop.h, W, H - crop.y - crop.h);
      ctx.fillRect(0, crop.y, crop.x, crop.h);
      ctx.fillRect(crop.x + crop.w, crop.y, W - crop.x - crop.w, crop.h);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, 2 / pxPerImg());
      ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);
      if (tool === 'crop') {
        const r = 9 / pxPerImg();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2 / pxPerImg();
        [[crop.x, crop.y], [crop.x + crop.w, crop.y], [crop.x, crop.y + crop.h], [crop.x + crop.w, crop.y + crop.h]]
          .forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
      }
      ctx.restore();
    }
  }

  // 切り抜きのつかみ方：角→辺→内側（移動）の順に判定
  function hitCrop(p) {
    const tol = 22 / pxPerImg();
    // 枠が小さいときは辺の判定幅を縮め、内側（移動）をつかめるようにする
    const tx = Math.min(tol, crop.w / 3), ty = Math.min(tol, crop.h / 3);
    const L = Math.abs(p.x - crop.x) < tx, R = Math.abs(p.x - (crop.x + crop.w)) < tx;
    const T = Math.abs(p.y - crop.y) < ty, B = Math.abs(p.y - (crop.y + crop.h)) < ty;
    const inX = p.x > crop.x - tol && p.x < crop.x + crop.w + tol;
    const inY = p.y > crop.y - tol && p.y < crop.y + crop.h + tol;
    if ((L || R) && (T || B)) return { l: L, r: R, t: T, b: B };
    if (L && inY) return { l: true };
    if (R && inY) return { r: true };
    if (T && inX) return { t: true };
    if (B && inX) return { b: true };
    if (p.x > crop.x && p.x < crop.x + crop.w && p.y > crop.y && p.y < crop.y + crop.h) return { move: true };
    return null;
  }

  function onDown(e) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    const p = pt(e);
    if (tool === 'crop') {
      const hit = hitCrop(p);
      if (!hit) return;
      drag = { id: e.pointerId, mode: 'crop', hit, start: p, orig: { ...crop } };
    } else {
      drag = { id: e.pointerId, mode: 'draw', start: p };
      draft = tool === 'pen' ? { t: 'pen', color, pts: [p] } : { t: tool, color, a: p, b: p };
      draw();
    }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const p = pt(e);
    if (drag.mode === 'crop') {
      const o = drag.orig, W = img.naturalWidth, H = img.naturalHeight, hit = drag.hit;
      if (hit.move) {
        crop.x = Math.min(W - o.w, Math.max(0, o.x + p.x - drag.start.x));
        crop.y = Math.min(H - o.h, Math.max(0, o.y + p.y - drag.start.y));
      } else {
        let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        if (hit.l) x1 = Math.min(x2 - MIN_CROP, p.x);
        if (hit.r) x2 = Math.max(x1 + MIN_CROP, p.x);
        if (hit.t) y1 = Math.min(y2 - MIN_CROP, p.y);
        if (hit.b) y2 = Math.max(y1 + MIN_CROP, p.y);
        crop = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
    } else if (draft) {
      if (draft.t === 'pen') draft.pts.push(p); else draft.b = p;
    }
    draw();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (draft) {
      const tiny = draft.t !== 'pen' && Math.hypot(draft.b.x - draft.a.x, draft.b.y - draft.a.y) < 4;
      if (!tiny) ops.push(draft);
      draft = null;
    }
    drag = null;
    draw();
  }

  // 完了時：切り抜き範囲だけを元の解像度のまま1枚に描き直す
  function render() {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(crop.w)); c.height = Math.max(1, Math.round(crop.h));
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.translate(-crop.x, -crop.y);
    x.drawImage(img, 0, 0);
    const line = lw();
    ops.forEach(o => drawOp(x, o, line));
    if (!ops.length && crop.x === 0 && crop.y === 0 && crop.w === img.naturalWidth && crop.h === img.naturalHeight) return img.src; // 無編集なら再圧縮しない
    const q = typeof IMG_JPEG_QUALITY === 'number' ? IMG_JPEG_QUALITY : 0.8;
    return c.toDataURL('image/jpeg', q);
  }

  function finish(result) {
    window.removeEventListener('resize', fit);
    document.removeEventListener('keydown', onKey, true);
    if (root) { root.remove(); root = null; }
    canvas = ctx = null; img = null; draft = null; drag = null;
    const f = resolveFn; resolveFn = null;
    if (f) f(result);
  }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); finish(null); } }

  window.cmEditImage = function (dataUrl) {
    return new Promise((resolve, reject) => {
      if (resolveFn || opening) { resolve(null); return; }
      opening = true;
      const im = new Image();
      im.onerror = () => { opening = false; reject(new Error('画像の読み込みに失敗しました')); };
      im.onload = () => {
        opening = false; img = im; resolveFn = resolve;
        ops = []; draft = null; drag = null; tool = 'pen'; color = COLORS[0];
        crop = { x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight };
        build(); sync();
        document.addEventListener('keydown', onKey, true);
        requestAnimationFrame(fit);
      };
      im.src = dataUrl;
    });
  };
})();
