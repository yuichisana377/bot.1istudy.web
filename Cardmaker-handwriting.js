/*@ver*/(window.__jsVer=window.__jsVer||{})["Cardmaker-handwriting.js"]="b090cc7ad9";/*@end*/// ============================================================
//  Cardmaker-handwriting.js — 手書き解答パッド（漢字モード）
//  ─────────────────────────────────────────────
//  学習画面（screen-study）の自動採点で、解答入力欄の上に手書きキャンバスを出す。
//  ・書き終えて少し待つと /handwriting（functions/handwriting.js）へストロークを送り、
//    認識結果の最も可能性の高い第1候補だけを解答入力欄へ自動入力する（他の候補は出さない）。
//  ・入力欄は手で直せるので、認識が外れても／通信に失敗しても採点できる。
//  ・採点そのものは既存のgradeCurrentAnswer（入力欄の文字と正解の一致判定）をそのまま使う。
// ============================================================
(function () {
  const RECOGNIZE_DELAY_MS = 700;
  let canvas = null, ctx = null, scroller = null, bar = null;
  const WIDTH_FACTOR = 3;   // 書く場所の横幅＝表示幅の何倍か
  let strokes = [];          // [{xs:[], ys:[], ts:[]}]
  let pointerId = null;
  let curType = '';
  let cur = null;            // 書いている最中のストローク
  let t0 = 0;
  let timer = null;
  let waiting = false;       // 書き終えて認識の開始待ち（タイマー中）
  let lastFailed = false;    // 直近の認識が失敗した（採点時にやり直すため）
  let inflight = null;       // 認識リクエスト中のPromise
  let seq = 0;               // 古い認識結果で新しい結果を上書きしないための連番

  function el(id) { return document.getElementById(id); }

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  // 書く場所の横幅を表示幅の約3倍にし、下のスライダーの範囲を合わせる
  function layoutWidth() {
    const vw = scroller.clientWidth;
    if (vw > 0) canvas.style.width = Math.round(vw * WIDTH_FACTOR) + 'px';
    syncBar();
  }
  function syncBar() {
    if (!bar) return;
    bar.max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    bar.value = scroller.scrollLeft;
  }

  function sizeCanvas() {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr; canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 描画要求は1フレームに1回へまとめる（Apple Pencilは毎秒240回前後イベントが来るため）
  let redrawQueued = false;
  function redraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => { redrawQueued = false; redrawNow(); });
  }
  let inkColor = '#111';
  function redrawNow() {
    if (!canvas) return;
    layoutWidth();
    sizeCanvas();
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    inkColor = cssVar('--text', '#111');
    ctx.strokeStyle = inkColor;
    const all = cur ? strokes.concat([cur]) : strokes;
    for (const s of all) {
      ctx.beginPath();
      for (let i = 0; i < s.xs.length; i++) {
        if (i === 0) ctx.moveTo(s.xs[i], s.ys[i]); else ctx.lineTo(s.xs[i], s.ys[i]);
      }
      if (s.xs.length === 1) ctx.lineTo(s.xs[0] + 0.1, s.ys[0]);
      ctx.stroke();
    }
    const hint = el('hw-hint');
    if (hint) hint.style.display = all.length ? 'none' : '';
  }

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  // ── Apple Pencil対策（手のひら誤タッチ） ──
  // ペンを一度でも検知したら、指（touch）の入力は手書きに使わない。
  // ペンが触れている間・ホバー中・離した直後は、画面全体で指のタップ／スクロールも無視する
  // （手を置いて書いても、ほかのボタンやスクロールに当たらないように）。
  let penSeen = false, penDown = false, penHover = false, penLastAt = 0;
  const PEN_GRACE_MS = 600;        // ペンを離した直後
  const PEN_HOVER_STALE_MS = 1500; // ホバー中扱いの有効期限（pointeroutが届かなくても解除される）
  const PEN_DOWN_STALE_MS = 5000;  // 接触中扱いの有効期限（pointerupが届かなくても解除される）
  // 状態は最後のペンイベントからの経過時間で必ず失効する。pointerup/outの取りこぼしで
  // ガードが永久にオンになり、指での操作が全部無視され続ける、という固まりを防ぐ。
  function penGuardOn() {
    if (!penSeen) return false;
    const idle = Date.now() - penLastAt;
    if (penDown) return idle < PEN_DOWN_STALE_MS;
    if (penHover) return idle < PEN_HOVER_STALE_MS;
    return idle < PEN_GRACE_MS;
  }
  function handwritingVisible() {
    const w = el('study-handwriting-wrap');
    const s = el('screen-study');
    return !!w && w.style.display !== 'none' && (!s || s.classList.contains('active'));
  }
  const swallow = e => {
    if (!handwritingVisible() || !penGuardOn()) return;
    if (e.pointerType && e.pointerType !== 'touch') return;
    // TouchEvent/clickにはpointerTypeが無い。Apple Pencilの操作は通す
    if (e.changedTouches && Array.from(e.changedTouches).some(x => x.touchType === 'stylus')) return;
    if (!e.pointerType && !e.changedTouches && lastDownType === 'pen') return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  };
  const SWALLOW_EVENTS = ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend', 'touchmove'];
  let swallowOn = false;
  // 非passiveのtouchmoveリスナーが常にあるとページ全体のスクロールが重くなるため、手書きパッド表示中だけ付ける
  function setPenSwallow(on) {
    if (on === swallowOn) return;
    swallowOn = on;
    SWALLOW_EVENTS.forEach(t => {
      if (on) document.addEventListener(t, swallow, { capture: true, passive: false });
      else document.removeEventListener(t, swallow, { capture: true });
    });
  }
  let lastDownType = '';
  function resetPenState() { penDown = false; penHover = false; penLastAt = 0; }
  function installPenTracking() {
    const mark = (e, fn) => {
      if (e.pointerType !== 'pen') return;
      penSeen = true; penLastAt = Date.now(); fn();
    };
    const opt = { capture: true, passive: true };
    document.addEventListener('pointerdown', e => { lastDownType = e.pointerType; }, opt);
    document.addEventListener('pointerover', e => mark(e, () => { if (!penDown) penHover = true; }), opt);
    document.addEventListener('pointermove', e => mark(e, () => { if (!penDown) penHover = true; }), opt);
    document.addEventListener('pointerout', e => mark(e, () => { penHover = false; }), opt);
    document.addEventListener('pointerdown', e => mark(e, () => { penDown = true; }), opt);
    const end = e => mark(e, () => { penDown = false; });
    document.addEventListener('pointerup', end, opt);
    document.addEventListener('pointercancel', end, opt);
    // 画面を離れた／フォーカスを失った時は状態を捨てる
    window.addEventListener('blur', resetPenState);
    document.addEventListener('visibilitychange', resetPenState);
  }

  function onDown(e) {
    e.preventDefault();
    if (e.pointerType === 'pen') {
      // 手のひらが先に触れて始まってしまった線は捨て、ペンを優先する
      if (pointerId !== null && cur && curType === 'touch') { cur = null; pointerId = null; redraw(); }
    } else if (e.pointerType === 'touch' && penSeen) {
      return; // ペン使用中の指（手のひら）は無視
    }
    if (pointerId !== null || e.button > 0) return;
    curType = e.pointerType;
    const input = el('study-answer-input');
    if (document.activeElement === input) input.blur();
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(pointerId); } catch (_) {}
    cancelTimer();
    if (!strokes.length) t0 = Date.now();
    const [x, y] = pos(e);
    cur = { xs: [x], ys: [y], ts: [Date.now() - t0] };
    redraw();
  }
  function onMove(e) {
    if (!cur || e.pointerId !== pointerId) return;
    e.preventDefault();
    const [x, y] = pos(e);
    cur.xs.push(x); cur.ys.push(y); cur.ts.push(Date.now() - t0);
    const n = cur.xs.length;
    if (n >= 2 && !redrawQueued) { // 全再描画待ちの間は、そちらがまとめて描く
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = inkColor;
      ctx.beginPath(); ctx.moveTo(cur.xs[n - 2], cur.ys[n - 2]); ctx.lineTo(x, y); ctx.stroke();
    } else redraw();
  }
  function onUp(e) {
    if (!cur || e.pointerId !== pointerId) return;
    pointerId = null;
    e.preventDefault();
    if (cur.xs.length > 400) { // 長すぎるストロークは間引く（サーバー側の上限対策）
      const step = Math.ceil(cur.xs.length / 400);
      const pick = a => a.filter((_, i) => i % step === 0);
      cur = { xs: pick(cur.xs), ys: pick(cur.ys), ts: pick(cur.ts) };
    }
    strokes.push(cur); cur = null;
    redraw();
    scheduleRecognize();
  }

  function cancelTimer() { clearTimeout(timer); waiting = false; }
  function startRecognize() {
    // 重なった認識のうち古いほうが先に終わっても、新しいほうの inflight を消さない
    const p = recognize().finally(() => { if (inflight === p) inflight = null; });
    inflight = p;
    return p;
  }
  function timeoutSignal(ms) {
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
    const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal;
  }
  function hasInk() { return strokes.length > 0; }

  function scheduleRecognize() {
    cancelTimer();
    if (!strokes.length) return;
    waiting = true;
    timer = setTimeout(() => { waiting = false; startRecognize(); }, RECOGNIZE_DELAY_MS);
  }

  function setStatus(text) { const s = el('hw-status'); if (s) s.textContent = text; }

  async function recognize() {
    if (!strokes.length) return true;
    const my = ++seq;
    const r = canvas.getBoundingClientRect();
    // 書いた範囲に合わせて左の空白を詰め、その幅を送る（空白の多い横長のままだと認識しにくいため）
    let minX = Infinity, maxX = 0;
    strokes.forEach(s => s.xs.forEach(x => { if (x < minX) minX = x; if (x > maxX) maxX = x; }));
    const offX = Math.max(0, Math.round(minX) - 10);
    const sendW = Math.max(60, Math.min(4000, Math.round(maxX) - offX + 30));
    setStatus('認識中…');
    try {
      const res = await fetch('/handwriting', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          width: sendW, height: Math.round(r.height),
          ink: strokes.map(s => [s.xs.map(x => Math.round(x) - offX), s.ys.map(Math.round), s.ts]),
        }),
        signal: timeoutSignal(10000),
      });
      const data = await res.json();
      if (my !== seq) return true; // 認識中にさらに書き足された／消された
      if (!data.ok || !data.candidates || !data.candidates.length) throw new Error(data.error || 'no_result');
      el('study-answer-input').value = data.candidates[0];
      lastFailed = false;
      setStatus('認識結果（違う時は書き直すか、下の欄で直接直せます）');
      return true;
    } catch (e) {
      if (my !== seq) return true;
      lastFailed = true;
      el('study-answer-input').value = ''; // 古い認識結果が残ったまま採点されないよう空にする
      setStatus('認識できませんでした。もう一度書くか、下の欄に直接入力してください');
      return false;
    }
  }

  // ── 公開関数（Cardmaker.js / Cardmaker.html から呼ぶ） ──
  window.hwClear = function () {
    cancelTimer(); seq++; lastFailed = false;
    strokes = []; cur = null; pointerId = null;
    if (scroller) scroller.scrollLeft = 0;
    if (canvas) redraw();
    setStatus('');
    const input = el('study-answer-input');
    if (input) input.value = '';
  };
  window.hwUndo = function () {
    if (!strokes.length) return;
    cancelTimer(); seq++; lastFailed = false;
    strokes.pop();
    redraw();
    if (strokes.length) scheduleRecognize();
    else { setStatus(''); el('study-answer-input').value = ''; }
  };
  // 認識待ち／認識中か。採点ボタンがスピナーを出して待つかの判定に使う
  window.hwPending = function () { return waiting || !!inflight; };
  // 認識が終わるまで待つ（待機中なら待たずにすぐ認識を始める）
  window.hwFlush = async function () {
    let ok = true, awaited = false;
    if (waiting) { cancelTimer(); awaited = true; ok = await startRecognize(); }
    // 待っている間に新しい認識へ置き換わることがあるので、最新のものまで待つ
    for (let i = 0; inflight && i < 5; i++) { awaited = true; try { ok = await inflight; } catch (_) { ok = false; } }
    if (!awaited && lastFailed && strokes.length) ok = await startRecognize(); // 前回失敗していたらやり直す
    return ok !== false;
  };
  // 書いた線があるのに、入力欄が空のまま（＝認識に失敗している）か
  window.hwRecognizeFailed = function () {
    const input = el('study-answer-input');
    return strokes.length > 0 && lastFailed && !(input && input.value.trim());
  };
  // 採点が済んだら手書きパッドを隠す（次のカードでhwSetupが再び出す）。入力欄の値は残る。
  function setHandwritingMode(enabled) {
    const input = el('study-answer-input');
    if (enabled && document.activeElement === input) input.blur();
    input.readOnly = enabled;
    el('hw-edit-answer').hidden = !enabled;
    el('study-content').classList.toggle('study-handwriting-active', enabled);
  }
  window.hwHide = function () {
    cancelTimer(); seq++;
    const wrap = el('study-handwriting-wrap');
    if (wrap) wrap.style.display = 'none';
    setPenSwallow(false);
    setHandwritingMode(false);
    cur = null; pointerId = null;
  };
  // 書く場所の大きさ（普通／大きい）を切り替える。高さだけ変わるので、書いた線はそのまま残る。
  function applySize(big) {
    if (!canvas) return;
    canvas.classList.toggle('big', big);
    const b = el('hw-size-btn');
    if (b) b.textContent = big ? '小さくする' : '大きくする';
    redraw();
  }
  window.hwToggleSize = function () {
    const big = !canvas.classList.contains('big');
    applySize(big);
    try { localStorage.setItem('cm-hw-big', big ? '1' : '0'); } catch (_) {}
  };
  // 学習画面のカードが切り替わった時／手書きモードの表示を切り替える時に呼ぶ
  window.hwSetup = function (enabled) {
    const wrap = el('study-handwriting-wrap');
    if (!wrap) return;
    wrap.style.display = enabled ? '' : 'none';
    setPenSwallow(!!enabled);
    setHandwritingMode(enabled);
    if (!enabled) { window.hwClear(); return; }
    if (!canvas) {
      canvas = el('hw-canvas');
      scroller = el('hw-scroll');
      bar = el('hw-scrollbar');
      ctx = canvas.getContext('2d');
      bar.addEventListener('input', () => { scroller.scrollLeft = Number(bar.value); });
      scroller.addEventListener('scroll', syncBar);
      installPenTracking();
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      canvas.addEventListener('lostpointercapture', onUp);
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      const input = el('study-answer-input');
      const editButton = el('hw-edit-answer');
      editButton.addEventListener('click', () => {
        input.readOnly = false;
        input.focus();
      });
      input.addEventListener('input', () => {
        if (editButton.hidden) return;
        cancelTimer();
        seq++;
        setStatus('');
      });
      input.addEventListener('blur', () => {
        if (!editButton.hidden) input.readOnly = true;
      });
      window.addEventListener('resize', redraw);
    }
    window.hwClear();
    let big = false;
    try { big = localStorage.getItem('cm-hw-big') === '1'; } catch (_) {}
    applySize(big);
    requestAnimationFrame(redraw);
  };
})();
