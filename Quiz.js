/*@ver*/(window.__jsVer=window.__jsVer||{})["Quiz.js"]="1ee06c038b";/*@end*/// ============================================================
//  Quiz.js — みんなでクイズ（オンライン早押し4択）
//  Quiz.html から読み込む。Cardmaker.js / Login.js と同じ
//  ログインセッション（localStorage の sl_session）をそのまま使う。
// ============================================================

const API_BASE = "https://chiro-ubuntuserver.tail1130ba.ts.net/";
// ★ 複数サーバー対応：以前は固定値だったが、ログイン（またはサーバーコード）で
//   この端末に覚えさせたサーバーをlocalStorageの"current_guild"から読む形にした
//   （Login.js参照）。まだ一度もサーバーが分かっていない端末はLogin.htmlへ誘導する。
// ★ 追加（2026/11/25）：ホストが発行した参加URL（?code=XXXXX&g=サーバーID）で開かれた場合は、
//   端末が覚えているサーバーではなくURLのg=を使う（ログインしていない人はサーバーを知らないため）。
const LINK_GUILD = (function () {
  const p = new URLSearchParams(location.search);
  const g = (p.get('g') || '').trim();
  return (p.get('code') && /^\d{5,25}$/.test(g)) ? g : null;
})();
const CURRENT_GUILD = (function () {
  try {
    const g = JSON.parse(localStorage.getItem('current_guild'));
    return g && g.guild_id ? String(g.guild_id) : null;
  } catch (e) { return null; }
})();
const GUILD_ID = LINK_GUILD || CURRENT_GUILD;
if (!GUILD_ID) {
  try { sessionStorage.setItem('post_login_redirect', location.href); } catch (e) {}
  location.replace('/Login.html');
}
const LOGIN_PATH = '/Login.html';
const SESSION_KEY = 'sl_session';


// ★ 参加URLで開かれ、かつこの端末がそのサーバーでログイン済みとは言えない場合は、
//   ログイン画面へ飛ばさずゲスト参加（ニックネームだけ）に進める。
const LINK_AS_GUEST = !!LINK_GUILD && (function () {
  const s = getLoginSession();
  return !(s && s.session_token && CURRENT_GUILD === LINK_GUILD);
})();
let isGuest = false; // ゲストとして参加中か（trueなら STUDENT.sessionToken はゲストトークン）

// ── 未ログインならログイン画面へ（Cardmaker.js と同じ考え方） ──
(function () {
  if (LINK_AS_GUEST) return;
  const s = getLoginSession();
  if (!s || !s.session_token) {
    sessionStorage.setItem('post_login_redirect', location.href);
    location.replace(LOGIN_PATH);
  }
})();

const STUDENT = (function () {
  const s = getLoginSession() || {};
  return { id: s.student_id, nickname: s.nickname, sessionToken: s.session_token };
})();

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[m]));
}

// ── 通信ヘルパー ──────────────────────────
async function apiGet(path, params = {}, timeoutMs = 8000) {
  // ★ session_tokenはURLクエリに載せない（ブラウザ履歴・アクセスログ・Refererに
  //   残るリスクがあるため）。withAuth()経由で来た場合はここで抜き出し、
  //   Authorizationヘッダとして送る。
  const { session_token, ...rest } = params;
  const t0 = Date.now();
  const qs = new URLSearchParams(rest).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}?${qs}`, {
      signal: controller.signal, cache: 'no-store',
      headers: session_token ? { 'Authorization': 'Bearer ' + session_token } : {},
    });
    const json = await res.json();
    // ★ 追加：往復時間の計測用（applyServerNow が時計のズレを推定するのに使う）
    if (json && typeof json === 'object') { json._t0 = t0; json._t1 = Date.now(); }
    return json;
  } catch (e) {
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
async function apiPost(path, body = {}, timeoutMs = 8000) {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json();
    if (json && typeof json === 'object') { json._t0 = t0; json._t1 = Date.now(); }
    return json;
  } catch (e) {
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
// ★ 端末(タブ)ごとの識別子。同じアカウントで別端末から同じルームに入ったときの判定に使う。
const QUIZ_DEVICE_ID = (function () {
  try {
    let d = sessionStorage.getItem('quizDeviceId');
    if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('quizDeviceId', d); }
    return d;
  } catch (e) { return Math.random().toString(36).slice(2); }
})();
function withAuth(extra = {}) {
  return { guild_id: GUILD_ID, session_token: STUDENT.sessionToken, device: QUIZ_DEVICE_ID, ...extra };
}

// ── 画面切り替え ──────────────────────────
// ★ 出題画面・途中経過画面は height:100dvh 固定・中身も overflow:hidden で
//   「1画面ぴったり」に収める設計（Quiz.css参照）。ただしこれらの画面のCSSだけ
//   では、ブラウザ側の誤差（サブピクセルの丸め・アドレスバーの表示切り替わり等）
//   でページ全体がわずかに上下スクロールできてしまうことがあったため、この
//   3画面の間だけbody自体のスクロールもJS側で明示的に止める。
const QZ_FIXED_HEIGHT_SCREENS = new Set(['host-play', 'player-play', 'ranking']);
function showScreenQ(id) {
  // ★ 他の画面から外す前に「すでにこの画面か」を判定する（外した後だと常にfalseになる）
  const wasActive = !!document.getElementById('screen-' + id)?.classList.contains('active');
  if (!wasActive) { closeQuizImgZoom(); document.getElementById('qz-play-qr')?.remove(); } // 画面が切り替わったらQR表示も閉じる
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
  // 同じ画面の再描画（0.4秒ごとのポーリング）ではスクロール位置を触らない
  if (!wasActive) window.scrollTo(0, 0);
  document.body.classList.toggle('qz-fixed-screen', QZ_FIXED_HEIGHT_SCREENS.has(id));
}

// ── 確認モーダル（Cardmaker.js の showCmConfirm と同じ考え方の簡易版） ──
function showConfirm({ title, desc = '', okLabel = 'OK', cancelLabel = 'キャンセル' }) {
  return new Promise(resolve => {
    const overlay = document.getElementById('qz-confirm-overlay');
    document.getElementById('qz-confirm-title').textContent = title;
    document.getElementById('qz-confirm-desc').textContent = desc;
    const okBtn = document.getElementById('qz-confirm-ok');
    const cancelBtn = document.getElementById('qz-confirm-cancel');
    okBtn.textContent = okLabel;
    cancelBtn.textContent = cancelLabel;
    overlay.classList.add('active');
    function finish(v) {
      overlay.classList.remove('active');
      okBtn.onclick = null; cancelBtn.onclick = null;
      resolve(v);
    }
    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);
  });
}

// ── グローバル状態 ──────────────────────────
let roomCode = null;
let isHost = false;
let pollHandle = null;
let tickHandle = null;
let sseHandle = null;
let roomListHandle = null; // 参加ルーム一覧のポーリング（screen-join を表示中だけ動かす）
let lastRoomSnapshot = null;
let renderedQIndex = -1;   // 直近に描画した問題番号（変わったら回答UIをリセットする）
let renderedState = null;  // 直近に描画した room.state
let hasAnsweredThisQ = false;
let quitting = false;      // 退出処理中の二重実行防止
// ★ 追加：サーバーとこの端末の時計のズレ（ms）。タイマーバーは
//   question_started_at（サーバー時計での開始時刻）を、この端末の
//   Date.now()と直接比較して残り時間を計算しているため、端末の時計が
//   サーバーとズレていると（特にスマホでよくある）進み方がホストと
//   食い違って見えていた。quiz_join/quiz_state/quiz_start のレスポンスに
//   含まれる server_now（サーバー側のその時点でのDate.now()相当）から
//   毎回このズレを計算し直し、タイマー計算時に補正する。
let quizClockOffsetMs = 0;
// ★ 変更：NTP方式。受信した瞬間ではなく「送信〜受信の中間」にサーバーが時刻を打ったと見なして
//   ズレを推定し（下りの遅延ぶん時計が早く出る偏りを除く）、直近の数回のうち往復が最短だった
//   サンプル（遅延の揺れが最も少ない）を採用する。往復時間が測れない場合は従来の計算。
const quizClockSamples = [];
function applyServerNow(data) {
  if (!data || typeof data.server_now !== 'number') return;
  if (typeof data._t0 === 'number' && typeof data._t1 === 'number' && data._t1 >= data._t0) {
    const offsetNow = data.server_now - (data._t0 + data._t1) / 2;
    // 端末の時計が急に飛んだ（補正・スリープ復帰等）ときは古いサンプルを捨てる
    if (quizClockSamples.length && Math.abs(offsetNow - quizClockOffsetMs) > 1000) quizClockSamples.length = 0;
    quizClockSamples.push({ rtt: data._t1 - data._t0, offset: offsetNow });
    if (quizClockSamples.length > 12) quizClockSamples.shift();
    let best = quizClockSamples[0];
    for (const s of quizClockSamples) if (s.rtt < best.rtt) best = s;
    quizClockOffsetMs = best.offset;
  } else {
    quizClockOffsetMs = data.server_now - Date.now();
  }
}
// ★ 追加：今の問題が「画面に表示された」端末時刻（得点の経過時間を端末基準で測るため）
let questionShownKey = null, questionShownAtLocal = 0;
let launchDeckInfo = null; // ?mode=host&deck=... で渡されたデッキ情報（デッキメニューからの単発起動）
// ★ 「デッキから自動作成」で選ばれているデッキ一覧。[{filename, name}, ...]。
//   Cardmaker.html（いつもの単語のホーム画面）を ?pick=quiz で開いて選んでもらい、
//   sessionStorage経由でここへ受け取る（複数デッキ・フォルダごとの選択に対応するため）。
let hsSelectedDecks = [];
let hsDeckPickerLocked = false; // ★ デッキメニューから直接来た場合（launchDeckInfo）は選び直しさせない

// ============================================================
//  起動
// ============================================================
async function initQuizApp() {
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode');
  const codeParam = (params.get('code') || '').toUpperCase();

  document.getElementById('home-account').textContent = STUDENT.nickname ? `${STUDENT.nickname} さん` : '';

  if (mode === 'host') {
    const deckParam = params.get('deck');
    if (deckParam) {
      launchDeckInfo = {
        filename: deckParam,
        name: params.get('name') ? decodeURIComponent(params.get('name')) : '',
      };
    } else if (params.get('fromPicker') === '1') {
      // ★ Cardmaker.html（デッキ選択画面）で「この内容で決定」して戻ってきた場合
      try {
        const picked = JSON.parse(sessionStorage.getItem('quizDeckPicker') || '[]');
        if (Array.isArray(picked) && picked.length) hsSelectedDecks = picked;
      } catch {}
    }
    sessionStorage.removeItem('quizDeckPicker');
    history.replaceState(null, '', location.pathname); // URLをきれいに戻す
    showScreenQ('home');
    goHostSetupScreen();
    // ★ デッキ選択から戻ったとき(fromPicker)だけ、選ぶ前に入力していたタイトルを復元する
    try {
      const savedTitle = sessionStorage.getItem('quizHostTitle');
      const titleEl = document.getElementById('hs-title');
      if (params.get('fromPicker') === '1' && savedTitle && !titleEl.value) titleEl.value = savedTitle;
    } catch (e) {}
    try { sessionStorage.removeItem('quizHostTitle'); } catch (e) {}
  } else if (codeParam) {
    // ★ 共有リンク等、コード付きURLで直接開かれた場合はそのまま参加を試みる
    //   （参加者は普段コードを意識しなくてよいが、リンク共有自体は引き続き使える）。
    showScreenQ('home');
    if (LINK_AS_GUEST) startGuestFlow(codeParam);
    else joinRoomByCode(codeParam);
  } else if (mode === 'join') {
    showScreenQ('home');
    goJoinScreen();
  } else {
    showScreenQ('home');
  }
}

function backToHomeFromResult() {
  stopPolling();
  lastReview = null;
  document.body.classList.remove('qz-reveal-scroll');
  const wasCode = roomCode;
  window.__resultShownFor = null;
  if (window.QzFx) QzFx.cancelResult();
  roomCode = null; isHost = false; renderedQIndex = -1; renderedState = null;
  history.replaceState(null, '', location.pathname);
  if (isGuest) {
    // ゲストにはホーム（参加・作成）が無い（ログインが必要）ので、終了画面を出す
    try { if (wasCode) sessionStorage.removeItem('quizGuest:' + wasCode); } catch (e) {}
    showScreenQ('guest-end');
    return;
  }
  showScreenQ('home');
}

// ============================================================
//  ゲスト参加（ログイン不要・ニックネームだけ）— 2026/11/25 追加
//  ホストが待機中に発行する参加URL（?code=&g=）から来た、ログインしていない人用。
//  サーバーが発行する「そのルーム専用のゲストトークン」を sessionStorage に保存し、
//  再読み込みしても同じ参加者として復帰できる（毎回新しいゲストが増えないように）。
// ============================================================
let guestJoinCode = null;
// ゲスト参加者の目印（順位表・参加者一覧用の小さなバッジ）
function guestTag(p) { return p && p.guest ? '<span class="qz-guest-tag">ゲスト</span>' : ''; }
function guestStoreKey(code) { return 'quizGuest:' + code; }
async function startGuestFlow(code) {
  code = (code || '').trim().toUpperCase();
  guestJoinCode = code;
  // 再読み込み時：保存済みのゲスト参加者としてそのまま復帰できればそうする
  try {
    const saved = JSON.parse(sessionStorage.getItem(guestStoreKey(code)) || 'null');
    if (saved && saved.token && saved.id) {
      STUDENT.id = saved.id; STUDENT.nickname = saved.nickname; STUDENT.sessionToken = saved.token; isGuest = true;
      const data = await apiGet('quiz_state', withAuth({ code }));
      if (data.ok) { enterRoomAsGuest(code, data); return; }
      if (data.error === 'network') {
        // 一時的な通信失敗では保存済みトークンを消さない（消すと同じ人が幽霊ゲストとして残る）
        document.getElementById('ge-msg').textContent = '通信できませんでした。電波の良い場所でページを再読み込みしてください';
        showScreenQ('guest-end');
        return;
      }
      sessionStorage.removeItem(guestStoreKey(code));
      STUDENT.id = null; STUDENT.nickname = null; STUDENT.sessionToken = null; isGuest = false;
    }
  } catch (e) {}
  document.getElementById('gj-error').textContent = '';
  showScreenQ('guest-join');
}
// 画面下の小さな案内「1I勉強会のメンバーですか？ ログインして参加」：ログイン後、この参加URLへ戻って参加する
function guestAskMember() {
  try { sessionStorage.setItem('post_login_redirect', location.href); } catch (e) {}
  location.href = LOGIN_PATH;
}
function enterRoomAsGuest(code, data) {
  roomCode = code; isHost = false; isGuest = true;
  renderedQIndex = -1; renderedState = null;
  applyServerNow(data);
  history.replaceState(null, '', `${location.pathname}?code=${code}&g=${GUILD_ID}`);
  renderRoom(data.room);
  startPolling();
}
async function submitGuestJoin() {
  const input = document.getElementById('gj-nickname');
  const errEl = document.getElementById('gj-error');
  const btn = document.getElementById('gj-btn');
  const nickname = input.value.replace(/\s+/g, ' ').trim();
  if (!nickname) { errEl.textContent = 'ニックネームを入力してください'; return; }
  errEl.textContent = '';
  setBtnBusy(btn, true, '参加中…');
  // ★ ログイン済みのブラウザなら、そのアカウントが既に同じルームにいるかをサーバーが判定できるようログイントークンも送る
  let loginToken = null;
  try { const s = JSON.parse(localStorage.getItem('sl_session')); if (s && s.session_token) loginToken = s.session_token; } catch (e) {}
  const data = await apiPost('quiz_guest_join', { guild_id: GUILD_ID, code: guestJoinCode, nickname, login_token: loginToken });
  setBtnBusy(btn, false);
  if (!data.ok) {
    if (data.error === 'room_not_found' || data.error === 'quiz_already_started') {
      document.getElementById('ge-msg').textContent = quizErrorText(data.error);
      showScreenQ('guest-end');
      return;
    }
    errEl.textContent = quizErrorText(data.error);
    return;
  }
  STUDENT.id = data.guest.id; STUDENT.nickname = data.guest.nickname; STUDENT.sessionToken = data.guest.session_token;
  try { sessionStorage.setItem(guestStoreKey(guestJoinCode), JSON.stringify({ id: STUDENT.id, nickname: STUDENT.nickname, token: STUDENT.sessionToken })); } catch (e) {}
  enterRoomAsGuest(guestJoinCode, data);
}

// ============================================================
//  参加する（プレイヤー）：コード入力の代わりに、参加できるルームを一覧から選ぶ
// ============================================================
function goJoinScreen() {
  showScreenQ('join');
  loadRoomList();
  startRoomListPolling();
}

function backFromJoinScreen() {
  stopRoomListPolling();
  showScreenQ('home');
}

async function loadRoomList() {
  const listEl = document.getElementById('join-room-list');
  const data = await apiGet('quiz_list_rooms', withAuth());
  if (!data.ok) {
    listEl.innerHTML = `<p class="qz-label">読み込みに失敗しました（${quizErrorText(data.error)}）</p>`;
    return;
  }
  const rooms = data.rooms || [];
  if (!rooms.length) {
    listEl.innerHTML = `<p class="qz-label">現在参加できるクイズはありません。ホストが作成すると、ここに表示されます。</p>`;
    return;
  }
  // ★ 開始後（question/reveal）のルームも「プレイ中」として出しっぱなしにする
  //   （終了(ended)するまで一覧に残る）。ホストが途中参加を許可していれば
  //   そこから参加できる（joinable=true）。許可していない場合は、状況が
  //   分かるように表示だけはするが、タップしても参加できないようにする。
  listEl.innerHTML = rooms.map(r => {
    const inProgress = r.state !== 'lobby';
    const joinable = r.state === 'lobby' || r.allow_late_join;
    const statusText = !inProgress
      ? '参加受付中'
      : (joinable ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true" color="#dc2626"><circle cx="12" cy="12" r="7.2" fill="currentColor" stroke="none"/></svg> プレイ中（第${r.current_q + 1}問）` : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><rect x="5" y="10.3" width="14" height="10.2" rx="2"/><path d="M8 10.3V7a4 4 0 0 1 8 0v3.3"/></svg> プレイ中・途中参加不可');
    const tag = joinable ? 'button' : 'div';
    const typeAttr = joinable ? ' type="button"' : '';
    const clickAttr = joinable ? ` onclick="joinRoomByCode('${r.code}')"` : '';
    const disabledClass = joinable ? '' : ' qz-room-row-disabled';
    return `
    <${tag} class="qz-room-row${disabledClass}"${typeAttr}${clickAttr}>
      <div class="qz-room-row-main">
        <div class="qz-room-row-title">${escapeHtml(r.title)}</div>
        <div class="qz-room-row-sub">${escapeHtml(r.host_nickname)} さん・${r.question_count}問・${statusText}</div>
      </div>
      <div class="qz-room-row-count"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><circle cx="9" cy="8.3" r="3"/><path d="M3.4 19c0-3.3 2.5-6 5.6-6s5.6 2.7 5.6 6"/><circle cx="16.6" cy="9.3" r="2.3"/><path d="M15.3 13.1c2.5.3 4.5 2.6 4.7 5.6"/></svg> ${r.player_count}</div>
    </${tag}>`;
  }).join('');
}

// ★ 参加できるルームは一覧表示中に増えたり（新規作成）消えたり（開始・終了）するため、
//   一覧画面を見ている間だけ定期的に取り直す（他の画面に移ったら止める）。
function startRoomListPolling() {
  stopRoomListPolling();
  roomListHandle = setInterval(loadRoomList, 3000);
}
function stopRoomListPolling() {
  if (roomListHandle) clearInterval(roomListHandle);
  roomListHandle = null;
}

async function joinRoomByCode(code) {
  code = (code || '').trim().toUpperCase();
  if (!code) return;
  stopRoomListPolling();
  // ★ このタブで「ゲストとして参加」済みなら、再読み込みしてもゲストとして復帰する（アカウント側に入り直して幽霊ゲストを残さない）
  try { if (sessionStorage.getItem(guestStoreKey(code))) { startGuestFlow(code); return; } } catch (e) {}
  let data = await apiPost('quiz_join', withAuth({ code }));
  if (!data.ok && data.error === 'already_on_other_device') {
    // ★ 同じアカウントが別の端末で参加中：この端末に移るか、ゲストとして入るかを選ばせる
    const move = await showConfirm({
      title: '別の端末で参加中です', desc: 'このアカウントは別の端末でこのクイズに参加しています。この端末に移動しますか？（移動すると、もう一方の端末では操作できなくなります）',
      okLabel: 'はい（この端末に移動）', cancelLabel: 'やめる',
    });
    if (move) {
      data = await apiPost('quiz_join', withAuth({ code, takeover: true }));
    } else {
      // ★ 2026/11/30：同じアカウントが「ゲストとして」重複参加して席を増やせないよう、ゲスト参加の選択肢は廃止
      showScreenQ('join');
      loadRoomList();
      return;
    }
  }
  if (!data.ok && LINK_GUILD && (data.error === 'not_logged_in' || data.error === 'guild_membership_required')) {
    // ★ 参加URLから来たが、ログインが切れている／このサーバーのメンバーではない場合はゲスト参加へ
    startGuestFlow(code);
    return;
  }
  if (!data.ok) {
    await showConfirm({
      title: '参加できませんでした', desc: quizErrorText(data.error),
      okLabel: 'OK', cancelLabel: '閉じる',
    });
    // ★ 開始されてしまった等で失敗した場合は、一覧画面に戻って表示し直す
    //   （その部屋はもう一覧から消えているはず）。共有リンクからの直接参加で
    //   失敗した場合の受け皿にもなる。
    showScreenQ('join');
    loadRoomList();
    startRoomListPolling();
    return;
  }
  roomCode = code;
  isHost = !!data.is_host;
  renderedQIndex = -1; renderedState = null;
  applyServerNow(data);
  history.replaceState(null, '', `${location.pathname}?code=${code}${LINK_GUILD ? '&g=' + LINK_GUILD : ''}`);
  renderRoom(data.room);
  startPolling();
}

function quizErrorText(code) {
  return {
    room_not_found: 'そのコードのクイズは見つかりませんでした',
    quiz_already_started: 'このクイズはもう始まっています',
    not_logged_in: 'ログインが切れています。ログインし直してください',
    moved_to_other_device: 'このアカウントは別の端末に移動しました。この端末では操作できません',
    invalid_nickname: 'ニックネームは1〜12文字で入力してください',
    nickname_taken: 'そのニックネームはこのクイズで既に使われています。別のものにしてください',
    account_already_in_room: 'このアカウントはすでにこのクイズに参加しています。別のブラウザから重複して参加することはできません',
    room_full: 'このクイズのゲスト参加の人数がいっぱいです',
    too_many_attempts: '試行回数が多すぎます。しばらくしてからもう一度お試しください',
    network: '通信に失敗しました。もう一度お試しください',
    deck_not_found: '選んだデッキが見つかりませんでした。デッキを選び直してください',
    deck_too_small: '選んだデッキ（合計）に、答えの種類が4つ以上なく、並び替えカードもありません。デッキを追加するか選び直してください',
    invalid_order: '並び替えの解答を送れませんでした。もう一度並べ直してください',
    too_many_decks: '一度に選べるデッキの数が多すぎます。選ぶデッキを減らしてください',
  }[code] || (code ? `エラー: ${code}` : '不明なエラーが発生しました');
}

// ============================================================
//  クイズを作る（ホスト：セットアップ）
// ============================================================
let hsAllowLateJoin = true; // 途中参加を許可するか（作成のたびにデフォルト＝許可へ戻す）
let hsScoreMode = 'total'; // 'total'（合計点）/ 'average'（1問あたり平均点。途中参加ありのときのみ有効）
function setScoreMode(mode) {
  hsScoreMode = mode;
  document.querySelectorAll('#hs-score-mode-toggle .qz-toggle-opt').forEach((b, i) => {
    b.classList.toggle('active', (i === 1) === (mode === 'average'));
  });
}
function setLateJoinOption(v) {
  hsAllowLateJoin = v;
  // 途中参加を許可するときだけ「順位のつけ方」を選べる（不許可なら常に合計点）
  document.getElementById('hs-score-mode-field').style.display = v ? '' : 'none';
  if (!v) setScoreMode('total');
  document.querySelectorAll('#hs-late-join-toggle .qz-toggle-opt').forEach((b, i) => {
    b.classList.toggle('active', (i === 1) === v);
  });
}

// ★ 追加：詳細設定（専用画面screen-host-advanced、今後も項目を増やしやすいよう分離）。
//   ボーナス問題：'auto'（難問を自動で）/'none'（無し）/'random'（ランダムにN問）/'last'（最後のN問）。
//   出題時間・正解発表の表示時間もここに置く。いずれも作成のたびに既定値へ戻す。
let hsBonusMode = 'auto';  // 既定は「自動」（普段の学習でわからない率が高い問題を約10%ほど2倍にする）
function openAdvancedSettingsScreen() {
  showScreenQ('host-advanced');
}
function setBonusMode(mode) {
  hsBonusMode = mode;
  document.querySelectorAll('#hs-bonus-toggle .qz-toggle-opt').forEach(b => {
    b.classList.toggle('active', b.dataset.bonus === mode);
  });
  document.getElementById('hs-bonus-count-wrap').style.display = (mode === 'none' || mode === 'auto') ? 'none' : '';
}
// ★ 追加：host-setup画面の説明文に、詳細設定で変更した出題時間・発表時間を反映する。
function updateTimingHint() {
  const timeLimit = document.getElementById('hs-time-limit').value || 20;
  const revealDuration = document.getElementById('hs-reveal-duration').value || 20;
  document.getElementById('hs-timing-hint').textContent =
    `1問${timeLimit}秒。全員が回答し終わるか時間切れになったら自動で正解を発表します。正解発表は最大${revealDuration}秒で、全員が「次へ」を押すと次の問題に進みます（押した人数ぶん短縮）。あなたも参加者として一緒に回答できます。`;
}

async function goHostSetupScreen() {
  showScreenQ('host-setup');
  document.getElementById('hs-error').textContent = '';
  setLateJoinOption(true);
  setScoreMode('total'); // 前回の選択を引き継がず、作成のたびに合計点へ戻す
  // ★ 追加：詳細設定も毎回リセットする（ボーナス問題なし・出題時間/発表時間は既定値）
  document.getElementById('hs-bonus-count').value = '1';
  setBonusMode('auto');
  document.getElementById('hs-time-limit').value = '20';
  document.getElementById('hs-reveal-duration').value = '20';
  updateTimingHint();

  if (launchDeckInfo && launchDeckInfo.filename) {
    // デッキのメニューから直接来た場合：デッキ選択を固定表示にする
    document.getElementById('hs-title').value = launchDeckInfo.name || '';
    setHostSource('deck');
    hsSelectedDecks = [{ filename: launchDeckInfo.filename, name: launchDeckInfo.name || launchDeckInfo.filename }];
    hsDeckPickerLocked = true;
    document.querySelectorAll('#hs-source-toggle .qz-toggle-opt').forEach(b => b.disabled = true);
  } else {
    document.querySelectorAll('#hs-source-toggle .qz-toggle-opt').forEach(b => b.disabled = false);
    hsDeckPickerLocked = false;
  }
  renderSelectedDecks();

  if (!document.getElementById('hs-manual-list').children.length) {
    addManualQuestion(); // 最低1問は入力欄を出しておく
  }
}

// ★ ホーム画面の「クイズを作る」から新規に開くときは、前回の選択を持ち越さず
//   まっさらな状態から始める（?mode=host での起動やデッキメニュー起動と違い、
//   ここではlaunchDeckInfo/hsSelectedDecksを毎回リセットする）。
function startFreshHostSetup() {
  try { sessionStorage.removeItem('quizHostTitle'); } catch (e) {}
  launchDeckInfo = null;
  hsSelectedDecks = [];
  hsDeckPickerLocked = false;
  goHostSetupScreen();
}

// ★ 「デッキを選ぶ」／「選び直す」：いつもの単語のホーム画面（Cardmaker.html）を
//   選択モードで開く。複数のデッキ・フォルダ（サブフォルダ含む）をまとめて選べる。
function openDeckPicker() {
  // ★ 別ページへ移動するとこの画面の入力は消えるため、入力済みのタイトルを退避して戻ってから復元する
  try { sessionStorage.setItem('quizHostTitle', document.getElementById('hs-title').value); } catch (e) {}
  location.href = 'Cardmaker.html?pick=quiz';
}

// ★ 出題数の選択肢を、選んだデッキのカード総数までに絞る（40枚しかないのに80問が出ないように）
let deckCountMap = null; // filename → カード数（取得できなければ null のまま＝絞らない）
async function loadDeckCounts() {
  if (deckCountMap) return;
  const data = await apiGet('list_cards', withAuth(), 15000);
  if (!data || !data.ok || !Array.isArray(data.sets)) return;
  deckCountMap = {};
  data.sets.forEach(s => { deckCountMap[s.filename] = Number(s.count) || 0; });
  updateNumQuestionOptions();
}
function updateNumQuestionOptions() {
  const sel = document.getElementById('hs-num-questions');
  if (!sel) return;
  let total = null;
  if (deckCountMap && hsSelectedDecks.length) {
    total = hsSelectedDecks.reduce((n, d) => n + (deckCountMap[d.filename] || 0), 0);
  }
  const cur = sel.value;
  const opts = [{ v: '', t: '全部使う' }];
  for (let n = 10; n <= 100; n += 10) {
    if (total !== null && n >= total) break; // 総数以上の選択肢は「全部使う」と同じなので出さない
    opts.push({ v: String(n), t: n + '問' });
  }
  if (total !== null) opts[0].t = '全部使う（' + total + '問）';
  sel.innerHTML = opts.map(o => `<option value="${o.v}">${o.t}</option>`).join('');
  sel.value = opts.some(o => o.v === cur) ? cur : '';
}

function renderSelectedDecks() {
  updateNumQuestionOptions();
  if (!deckCountMap) loadDeckCounts();
  const emptyWrap = document.getElementById('hs-deck-picker-empty');
  const selectedWrap = document.getElementById('hs-deck-picker-selected');
  const listEl = document.getElementById('hs-selected-deck-list');
  const changeBtn = document.getElementById('hs-change-decks-btn');
  changeBtn.style.display = hsDeckPickerLocked ? 'none' : '';

  if (!hsSelectedDecks.length) {
    emptyWrap.style.display = '';
    selectedWrap.style.display = 'none';
    return;
  }
  emptyWrap.style.display = 'none';
  selectedWrap.style.display = '';
  listEl.innerHTML = hsSelectedDecks.map((d, i) => `
    <div class="qz-deck-chip">
      <span class="qz-deck-chip-name">${escapeHtml(d.name || d.filename)}</span>
      ${hsDeckPickerLocked ? '' : `<button type="button" class="qz-deck-chip-remove" onclick="removeSelectedDeck(${i})"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg></button>`}
    </div>`).join('');
}

function removeSelectedDeck(i) {
  hsSelectedDecks.splice(i, 1);
  renderSelectedDecks();
}

function setHostSource(src) {
  document.querySelectorAll('#hs-source-toggle .qz-toggle-opt').forEach(b => {
    b.classList.toggle('active', b.dataset.src === src);
  });
  document.getElementById('hs-deck-panel').style.display = src === 'deck' ? '' : 'none';
  document.getElementById('hs-manual-panel').style.display = src === 'manual' ? '' : 'none';
}

let manualQCounter = 0;
function addManualQuestion() {
  manualQCounter++;
  const idx = manualQCounter;
  const wrap = document.createElement('div');
  wrap.className = 'qz-manual-card';
  wrap.dataset.qid = idx;
  const letters = ['A', 'B', 'C', 'D'];
  wrap.innerHTML = `
    <div class="qz-manual-card-head">
      <b>問題 #${document.getElementById('hs-manual-list').children.length + 1}</b>
      <button type="button" class="qz-manual-remove" onclick="removeManualQuestion(${idx})">削除</button>
    </div>
    <input class="qz-input mq-question" placeholder="問題文" maxlength="200">
    ${letters.map((l, i) => `
      <div class="qz-manual-choice-row">
        <input type="radio" name="mq-correct-${idx}" value="${i}" ${i === 0 ? 'checked' : ''}>
        <input class="qz-input mq-choice" placeholder="選択肢 ${l}" maxlength="80">
      </div>`).join('')}
  `;
  document.getElementById('hs-manual-list').appendChild(wrap);
  return wrap;
}

// ============================================================
//  ★ CSVから一括読み込み（手動で問題を作る）
//  ─────────────────────────────────────────────
//  1行目が見出し（問題,選択肢A〜D,正解 または question,choiceA〜D,correct）
//  なら自動認識してスキップする。見出しが無ければ「問題,選択肢A,選択肢B,
//  選択肢C,選択肢D,正解」の順の列とみなす。「正解」列はA〜D／1〜4／選択肢
//  そのものの文言のいずれでも指定できる（判定できない場合はAを正解にする）。
//  読み込んだ内容は addManualQuestion() と同じ入力欄に反映されるので、
//  取り込み後に見直し・修正してから作成できる。
// ============================================================
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // BOM除去
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\r') {
      // 何もしない（続く \n で改行確定）
    } else if (c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += c;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => (c || '').trim() !== ''));
}

const QUIZ_CSV_HEADER_ALIASES = {
  question: ['question', '問題', '問題文', 'q'],
  choiceA:  ['choicea', '選択肢a', 'a'],
  choiceB:  ['choiceb', '選択肢b', 'b'],
  choiceC:  ['choicec', '選択肢c', 'c'],
  choiceD:  ['choiced', '選択肢d', 'd'],
  correct:  ['correct', 'answer', '正解', '正答'],
};
function detectQuizCsvColumns(headerRow) {
  const norm = headerRow.map(h => (h || '').trim().toLowerCase());
  const idx = { question: -1, choiceA: -1, choiceB: -1, choiceC: -1, choiceD: -1, correct: -1 };
  norm.forEach((h, i) => {
    for (const key of Object.keys(QUIZ_CSV_HEADER_ALIASES)) {
      if (idx[key] === -1 && QUIZ_CSV_HEADER_ALIASES[key].includes(h)) idx[key] = i;
    }
  });
  const isHeader = [idx.question, idx.choiceA, idx.choiceB, idx.choiceC, idx.choiceD].every(v => v !== -1);
  return { isHeader, idx };
}

// 「正解」列の値（A/B/C/D、1〜4、または選択肢そのものの文言）から choices の index を求める。
// 判定できない場合はA（0）を正解として扱う（取り込み後に一覧で見直せるため）。
function resolveCorrectIndex(correctRaw, choices) {
  const s = (correctRaw || '').trim();
  if (!s) return 0;
  const letterIdx = { a: 0, b: 1, c: 2, d: 3 }[s.toLowerCase()];
  if (letterIdx !== undefined) return letterIdx;
  const num = Number(s);
  if (Number.isInteger(num) && num >= 1 && num <= 4) return num - 1;
  const matchIdx = choices.findIndex(c => c.trim() === s);
  return matchIdx !== -1 ? matchIdx : 0;
}

async function handleQuizCsvImport(event) {
  const file = event.target.files[0];
  event.target.value = ''; // 同じファイルを連続選択してもonchangeが発火するようにリセット
  if (!file) return;

  let text;
  try {
    text = await file.text();
  } catch (e) {
    await showConfirm({ title: '読み込みに失敗しました', desc: 'CSVファイルを読み込めませんでした。', okLabel: 'OK', cancelLabel: '閉じる' });
    return;
  }

  const rows = parseCSV(text);
  if (!rows.length) {
    await showConfirm({ title: '読み込めるデータがありません', desc: 'CSVファイルの中身が空のようです。', okLabel: 'OK', cancelLabel: '閉じる' });
    return;
  }

  let { isHeader, idx } = detectQuizCsvColumns(rows[0]);
  const dataRows = isHeader ? rows.slice(1) : rows;
  if (!isHeader) idx = { question: 0, choiceA: 1, choiceB: 2, choiceC: 3, choiceD: 4, correct: 5 };

  let added = 0, skipped = 0;
  for (const r of dataRows) {
    const question = (r[idx.question] || '').trim();
    const choices = [idx.choiceA, idx.choiceB, idx.choiceC, idx.choiceD].map(i => (r[i] || '').trim());
    if (!question || choices.some(c => !c)) { skipped++; continue; }
    const correctRaw = idx.correct !== -1 ? (r[idx.correct] || '') : '';
    const correctIndex = resolveCorrectIndex(correctRaw, choices);

    const wrap = addManualQuestion();
    // ★ .value への代入はmaxlength属性による制限を受けないため、入力欄と
    //   同じ上限（問題文200字・選択肢80字）に合わせて明示的に切り詰める。
    wrap.querySelector('.mq-question').value = question.slice(0, 200);
    [...wrap.querySelectorAll('.mq-choice')].forEach((inp, i) => { inp.value = choices[i].slice(0, 80); });
    [...wrap.querySelectorAll('input[type=radio]')].forEach((rad, i) => { rad.checked = (i === correctIndex); });
    added++;
  }

  const parts = [`${added}問を追加しました`];
  if (skipped) parts.push(`問題文または選択肢が空の${skipped}行をスキップしました`);
  await showConfirm({ title: 'CSVの読み込みが完了しました', desc: parts.join('\n'), okLabel: 'OK', cancelLabel: '閉じる' });
}

function removeManualQuestion(idx) {
  const el = document.querySelector(`.qz-manual-card[data-qid="${idx}"]`);
  if (el) el.remove();
  document.querySelectorAll('#hs-manual-list .qz-manual-card').forEach((el2, i) => {
    el2.querySelector('.qz-manual-card-head b').textContent = `問題 #${i + 1}`;
  });
}
function collectManualQuestions() {
  const cards = [...document.querySelectorAll('#hs-manual-list .qz-manual-card')];
  const out = [];
  for (const card of cards) {
    const question = card.querySelector('.mq-question').value.trim();
    const choiceInputs = [...card.querySelectorAll('.mq-choice')];
    const choices = choiceInputs.map(i => i.value.trim());
    const radios = [...card.querySelectorAll('input[type=radio]')];
    const checked = radios.find(r => r.checked);
    const correct_index = checked ? Number(checked.value) : 0;
    out.push({ question, choices, correct_index });
  }
  return out;
}

async function submitCreateRoom() {
  const errEl = document.getElementById('hs-error');
  errEl.textContent = '';
  const title = document.getElementById('hs-title').value.trim();
  const isDeckSrc = document.querySelector('#hs-source-toggle .qz-toggle-opt[data-src="deck"]').classList.contains('active');

  const body = withAuth({ title, allow_late_join: hsAllowLateJoin, score_mode: hsAllowLateJoin ? hsScoreMode : 'total' });

  // ★ 追加：詳細設定の出題時間・正解発表の表示時間（省略時はサーバー側の既定値のまま）。
  const timeLimit = parseInt(document.getElementById('hs-time-limit').value, 10);
  if (!Number.isInteger(timeLimit) || timeLimit < 5 || timeLimit > 120) {
    errEl.textContent = '出題時間は5〜120秒で入力してください';
    return;
  }
  body.time_limit_sec = timeLimit;
  const revealDuration = parseInt(document.getElementById('hs-reveal-duration').value, 10);
  if (!Number.isInteger(revealDuration) || revealDuration < 2 || revealDuration > 30) {
    errEl.textContent = '正解発表の表示時間は2〜30秒で入力してください';
    return;
  }
  body.reveal_duration_sec = revealDuration;

  // ★ 追加：詳細設定のボーナス問題。「自動」「なし」は明示的に送る（キーが無い古いクライアントはボーナス無し扱い）
  //   （サーバー側もbonus_modeが無ければボーナス無しとして扱う）。
  if (hsBonusMode === 'none' || hsBonusMode === 'auto') {
    body.bonus_mode = hsBonusMode;   // 'auto'：サーバーが難問から自動で選ぶ／'none'：ボーナス無し
  } else {
    const bonusCount = parseInt(document.getElementById('hs-bonus-count').value, 10);
    if (!Number.isInteger(bonusCount) || bonusCount < 1) {
      errEl.textContent = 'ボーナス問題の問数を正しく入力してください';
      return;
    }
    body.bonus_mode = hsBonusMode;
    body.bonus_count = bonusCount;
  }

  if (isDeckSrc) {
    if (!hsSelectedDecks.length) { errEl.textContent = 'デッキを選んでください'; return; }
    body.source = 'deck';
    body.deck_filenames = hsSelectedDecks.map(d => d.filename);
    const numQ = document.getElementById('hs-num-questions').value;
    if (numQ) body.num_questions = Number(numQ);
  } else {
    const questions = collectManualQuestions();
    if (!questions.length) { errEl.textContent = '問題を1つ以上入力してください'; return; }
    for (const q of questions) {
      if (!q.question || q.choices.some(c => !c)) {
        errEl.textContent = '問題文と4つの選択肢をすべて入力してください';
        return;
      }
    }
    body.source = 'manual';
    body.questions = questions;
  }

  const btn = document.getElementById('hs-create-btn');
  setBtnBusy(btn, true, '作成中…');
  const data = await apiPost('quiz_create', body, 12000);
  setBtnBusy(btn, false);
  if (!data.ok) { errEl.textContent = quizErrorText(data.error); return; }

  roomCode = data.code;
  isHost = true;
  renderedQIndex = -1; renderedState = null;
  history.replaceState(null, '', `${location.pathname}?code=${data.code}`);
  document.getElementById('hl-title').textContent = title || 'みんなでクイズ';
  showScreenQ('host-lobby');
  startPolling();
}

// ============================================================
//  ポーリング（状態を取得して描画）
//  ★ 遅延低減：定期ポーリングを1000ms→400msに短縮した上で、他の参加者の
//    操作（参加・開始・回答など）をSSEで即座に検知し、次の定期ポーリングを
//    待たずにその場で取得し直す。SSEが繋がらない環境でも400msポーリングだけで
//    動作は継続できる。
// ============================================================
function startPolling() {
  stopPolling();
  pollOnce();
  pollHandle = setInterval(pollTick, 400);
  tickHandle = setInterval(tickQuizClocks, 200);
  startQuizRealtime();
}
// ★ 追加（2026/11/30）：SSEが生きている間は、定期ポーリングを2秒間隔まで間引く。
//   参加・回答などの操作に加え、時間経過による状態遷移（出題→正解発表など）もサーバー側の
//   監視がSSEで即座に全員へ通知するため、SSEが繋がっていれば定期取得は保険で足りる。
//   SSEが切れている／繋がっていない間は従来どおり400msで取りに行く。
//   （Cloudflare Functionsの無料枠超過の主因が、このポーリングの大量リクエストだったため）
let lastPollAt = 0;
function pollTick() {
  const sseAlive = sseHandle && sseHandle.readyState === 1; // 1 = OPEN
  const interval = sseAlive ? 2000 : 400;
  if (Date.now() - lastPollAt < interval - 50) return;
  pollOnce();
}
function stopPolling() {
  if (pollHandle) clearInterval(pollHandle);
  if (tickHandle) clearInterval(tickHandle);
  pollHandle = null; tickHandle = null;
  stopQuizRealtime();
}
function startQuizRealtime() {
  try {
    sseHandle = new EventSource(`${API_BASE}events?guild_id=${GUILD_ID}`);
    sseHandle.onmessage = () => { pollOnce(); };
  } catch (e) {
    // EventSource非対応環境などでも、定期ポーリングだけで動作を継続できる
  }
}
function stopQuizRealtime() {
  if (sseHandle) { sseHandle.close(); sseHandle = null; }
}
async function pollOnce() {
  if (!roomCode) return;
  lastPollAt = Date.now();
  const polledCode = roomCode;
  const data = await apiGet('quiz_state', withAuth({ code: roomCode }));
  // ★ 待っている間にホームへ戻る／別ルームへ移った場合、遅れて届いた応答で画面を戻さない
  if (roomCode !== polledCode) return;
  if (!data.ok) {
    if (data.error === 'room_not_found') {
      stopPolling();
      await showConfirm({ title: 'このクイズは終了しました', desc: 'ホストが退出したか、時間が経ちすぎたため終了しました。', okLabel: 'ホームに戻る', cancelLabel: '閉じる' });
      backToHomeFromResult();
    } else if (data.error === 'moved_to_other_device') {
      stopPolling();
      roomCode = null;
      await showConfirm({ title: '別の端末に移動しました', desc: 'このクイズは別の端末で続けています。この端末では操作できません。', okLabel: 'ホームに戻る', cancelLabel: '閉じる' });
      backToHomeFromResult();
    } else if (isGuest && (data.error === 'not_logged_in' || data.error === 'guild_membership_required')) {
      // ゲストトークンの有効期限切れ（ルームとは別）
      stopPolling();
      roomCode = null;
      document.getElementById('ge-msg').textContent = '参加の有効期限が切れました。もう一度参加URLを開いてください';
      showScreenQ('guest-end');
    }
    return;
  }
  isHost = !!data.is_host;
  applyServerNow(data);
  renderRoom(data.room);
}

// ============================================================
//  描画：状態(state)に応じて出し分ける
// ============================================================
// 途中参加の通知：進行中（ロビー以外）に新しく players に現れた人を右上に表示する
let knownPlayerIds = null, knownPlayerRoom = null;
function notifyLateJoiners(room) {
  const ids = (room.players || []).map(p => p.id);
  const rid = room.code || room.id || '';
  if (room.state === 'lobby' || knownPlayerRoom !== rid || !knownPlayerIds) {
    knownPlayerIds = new Set(ids); knownPlayerRoom = rid; return;
  }
  if (room.state === 'reveal') return; // 正解発表中は見学中の人が一覧から外れるため比較しない
  const qn = typeof room.current_q === 'number' ? room.current_q + 1 : null;
  (room.players || []).forEach(p => {
    if (knownPlayerIds.has(p.id)) return;
    knownPlayerIds.add(p.id);
    if (room.state === 'ended') return;
    let box = document.getElementById('qz-join-toasts');
    if (!box) { box = document.createElement('div'); box.id = 'qz-join-toasts'; box.className = 'qz-join-toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'qz-join-toast';
    t.textContent = (qn ? '第' + qn + '問：' : '') + p.nickname + ' さんが参加しました';
    box.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  });
}
function renderRoom(room) {
  lastRoomSnapshot = room;
  notifyLateJoiners(room);
  // 正解発表中だけ、出題画面を自由にスクロールできるようにする（Quiz.css の qz-reveal-scroll）
  const revealScroll = room.state === 'reveal';
  if (document.body.classList.contains('qz-reveal-scroll') !== revealScroll) {
    document.body.classList.toggle('qz-reveal-scroll', revealScroll);
    if (!revealScroll) window.scrollTo(0, 0);
  }

  if (room.state === 'lobby') {
    renderLobby(room);
  } else if (room.state === 'countdown') {
    renderCountdown(room);
  } else if (room.state === 'intro') {
    renderIntro(room);
  } else if (room.state === 'question' || room.state === 'reveal') {
    if (isHost) renderHostPlay(room); else renderPlayerPlay(room);
  } else if (room.state === 'ranking') {
    renderRanking(room);
  } else if (room.state === 'ended') {
    renderResult(room);
  }
}

// ★ 追加：スタート直後、最初の問題の前だけ表示する「5,4,3,2,1」カウントダウン。
//   ホスト・参加者どちらも同じ画面を見る（サーバーのcountdown_started_atを
//   基準にするため、全員の端末でぴったり同じタイミングで数字が減っていく）。
let lastCountdownStartedAt = null; // ★ 直前に描画したカウントダウンの開始時刻（重複ポップ防止用）
function renderCountdown(room) {
  showScreenQ('countdown');
  const el = document.getElementById('cd-num');
  el.dataset.startedAt = room.countdown_started_at || '';
  el.dataset.limit = room.countdown_duration_sec || '';
  // ★ 修正：以前はここで毎回 lastCountdownShown をリセットしていたため、
  //   ポーリング（1秒間隔）のたびに「同じ数字」へポップ演出をやり直してしまい、
  //   「5,5,4,4,3,3…」のように各数字が2回ずつ表示されて見えるバグがあった。
  //   本当に新しいカウントダウンが始まった時（countdown_started_atが変わった時）
  //   だけリセットする。
  if (room.countdown_started_at !== lastCountdownStartedAt) {
    lastCountdownStartedAt = room.countdown_started_at;
    lastCountdownShown = null; // 新しいカウントダウンのときだけ「5」からポップ演出させる
  }
}

// ★ 追加：毎問の直前に「第N問」を大きく見せる区間。
function renderIntro(room) {
  showScreenQ('intro');
  document.getElementById('in-qnum').textContent = `第${room.current_q + 1}問`;
  document.getElementById('in-total').textContent = `全${room.total_questions}問`;
  // ★ 追加：ホストの詳細設定「ボーナス問題」対象なら予告バッジを出す
  renderQuizSpecialBadge('in-bonus-badge', room);
  // ★ ボーナス問題は専用の派手な演出（金色の背景・大きな「×2」・紙吹雪）。通常問題は線が走る演出。
  const scr = document.getElementById('screen-intro');
  const doublePoints = room.is_bonus && !room.is_challenge;
  scr.classList.toggle('is-bonus', !!doublePoints);
  scr.classList.toggle('is-challenge', !!room.is_challenge);
  const bx = document.getElementById('in-bonus-x2');
  if (bx) bx.style.display = doublePoints ? '' : 'none';
  const cm = document.getElementById('in-challenge-mark');
  if (cm) cm.style.display = room.is_challenge ? '' : 'none';
  // ★ 先読み：出題前の「第N問」表示中に問題画像を取っておく（通信が遅い人でも出題時に待たされにくい）
  // （ポーリングのたびに呼ばれるので、1問につき1回だけ）
  if (window.__prefetchedFor !== roomCode + ':' + room.current_q) {
    window.__prefetchedFor = roomCode + ':' + room.current_q;
    for (let i = 0; i < (Number(room.intro_img_count_q) || 0); i++) fetchQuizImage(room.current_q, 'q', i);
  }
  const ikey = roomCode + ':' + room.current_q;
  if ((doublePoints || room.is_challenge) && window.QzFx && window.__introFxFor !== ikey) {
    window.__introFxFor = ikey;
    QzFx.sfx('bonus');
  }
}

function renderQuizSpecialBadge(id, question) {
  const badge = document.getElementById(id);
  badge.style.display = question.is_challenge || question.is_bonus ? '' : 'none';
  badge.classList.toggle('is-challenge', !!question.is_challenge);
  badge.textContent = question.is_challenge
    ? 'チャレンジ問題！ 正解で150点＋首位との差を縮める加点'
    : 'ボーナス問題！得点2倍';
}

// ★ 追加：クイズの概要（対象デッキ・制限時間・ボーナス・漢字書き取り）を待機画面に出す
function renderInfoBox(el, room) {
  const i = room.info;
  if (!el || !i) return;
  el.textContent = '';
  const rows = [];
  if (i.deck_names && i.deck_names.length) {
    const dn = i.deck_names;
    rows.push(['対象デッキ', dn.length > 3 ? dn.slice(0, 3).join('、') + ' ほか' + (dn.length - 3) + '件' : dn.join('、')]);
  }
  rows.push(['問題数', i.total_questions + '問']);
  rows.push(['制限時間', '1問 ' + i.time_limit_sec + '秒']);
  rows.push(['ボーナス問題', i.bonus_count > 0 ? i.bonus_count + '問（得点2倍）' : 'なし']);
  rows.push(['正解発表', '最大' + i.reveal_duration_sec + '秒（全員が「次へ」で即進行）']);
  rows.push(['途中参加', i.allow_late_join ? '可（次の問題から）' : '不可']);
  if (i.allow_late_join) rows.push(['順位', room.score_mode === 'average' ? '平均点' : '合計点']);
  if (i.kanji_count > 0) rows.push(['漢字の書き取り（目安）', i.kanji_count + '問']);
  for (const [k, v] of rows) {
    const row = document.createElement('div');
    row.className = 'qz-info-row';
    const kk = document.createElement('span'); kk.className = 'qz-info-k'; kk.textContent = k;
    const vv = document.createElement('span'); vv.className = 'qz-info-v'; vv.textContent = v;
    row.append(kk, vv);
    el.appendChild(row);
  }
}

function renderLobby(room) {
  renderInfoBox(document.getElementById(isHost ? 'hl-info' : 'pl-info'), room);
  const screenId = isHost ? 'host-lobby' : 'player-lobby';
  showScreenQ(screenId);
  const titleEl = document.getElementById(isHost ? 'hl-title' : 'pl-title');
  titleEl.textContent = room.title;

  if (isHost) {
    document.getElementById('hl-url').textContent = joinUrlFor(roomCode);
    renderJoinQr('hl-qr');
    document.getElementById('hl-count').textContent = `参加者 ${room.players.length}人`;
    document.getElementById('hl-players').innerHTML = playerChipsHtml(room.players);
    { const sb = document.getElementById('hl-start-btn'); if (sb.dataset.busy !== '1') sb.disabled = room.players.length === 0; }
  } else {
    document.getElementById('pl-status').textContent = `${room.host_nickname} さんが開始するのを待っています…（参加者 ${room.players.length}人）`;
    document.getElementById('pl-players').innerHTML = playerChipsHtml(room.players);
    renderJoinQr('pl-qr');
  }
}

// ★ 追加：「QRコード」ボタンで表示／非表示を切り替える（普段は隠して画面を広く使う）
function toggleJoinQr(boxId, btn) {
  const box = document.getElementById(boxId);
  if (!box) return;
  renderJoinQr(boxId);
  if (!box.innerHTML) return; // Qr.js未読込・コード未確定のときは何も起きない（文言だけ変わるのを防ぐ）
  box.hidden = !box.hidden;
  if (btn) { btn.textContent = box.hidden ? 'QRコード' : 'QRを隠す'; btn.setAttribute('aria-expanded', String(!box.hidden)); }
}
// ★ 追加：プレイ中のヘッダーの「QR」ボタン。途中参加を呼びかけるために、いつでも参加用QRを
//   大きく重ねて表示できる（背景タップ／閉じるで閉じる。中身はQrCode.svgの固定SVGのみ）。
function showPlayQr() {
  const url = joinUrlFor(roomCode);
  if (!url || document.getElementById('qz-play-qr')) return;
  let svg = '';
  try { svg = window.QrCode ? QrCode.svg(url, { size: 240 }) : ''; } catch (e) {}
  const ov = document.createElement('div');
  ov.id = 'qz-play-qr'; ov.className = 'qz-play-qr';
  const card = document.createElement('div');
  card.className = 'qz-play-qr-card';
  const t = document.createElement('div');
  t.className = 'qz-play-qr-title'; t.textContent = '参加用QRコード';
  const box = document.createElement('div');
  box.className = 'qz-play-qr-box'; box.innerHTML = svg;
  const u = document.createElement('div');
  u.className = 'qz-join-url'; u.textContent = url;
  const c = document.createElement('button');
  c.type = 'button'; c.className = 'qz-cta'; c.textContent = '閉じる';
  c.addEventListener('click', () => ov.remove());
  card.append(t, box, u, c);
  ov.appendChild(card);
  ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
}
// ★ 追加：参加URLのQRコードを作る（別の端末のカメラで読み取ってもらう用）。
//   ロビーはポーリングで何度も描き直されるので、URLが変わったときだけ作り直す。
//   Qr.js が読み込めなかった場合は何も出さない（URL・コピー・共有ボタンはそのまま使える）。
function renderJoinQr(boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  const url = joinUrlFor(roomCode);
  if (box.dataset.url === url) return;
  box.dataset.url = url;
  try { box.innerHTML = (window.QrCode && url) ? QrCode.svg(url, { size: 180 }) : ''; }
  catch (e) { box.innerHTML = ''; }
}

// ★ 追加：ホストが待機中に発行する参加URL。ログイン済みの端末ならそのままこのクイズへ、
//   未ログインならニックネームだけ入れて参加できる（g= はサーバーID）。
function joinUrlFor(code) {
  if (!code) return '';
  return `${location.origin}/Quiz.html?code=${encodeURIComponent(code)}&g=${encodeURIComponent(GUILD_ID)}`;
}
// 端末の共有シート（Discord・LINE・メッセージ等）。対応していない端末ではコピーに切り替える
async function shareJoinUrl() {
  const url = joinUrlFor(roomCode);
  if (navigator.share) {
    try { await navigator.share({ title: 'みんなでクイズ', text: 'クイズに参加しよう！', url }); return; }
    catch (e) { if (e && (e.name === 'AbortError' || e.name === 'InvalidStateError')) return; }
  }
  copyJoinUrl(isHost ? 'hl-copy-btn' : 'pl-copy-btn');
}
function shareJoinUrlLine() {
  const url = joinUrlFor(roomCode);
  if (!url) return;
  const lineUrl = 'https://line.me/R/msg/text/?' + encodeURIComponent('クイズに参加しよう！ ' + url);
  // 別ウィンドウで開く（ロビーを離れない）。ブロックされたときだけ同じタブで開く
  const w = window.open(lineUrl, '_blank');
  if (w) { try { w.opener = null; } catch (e) {} } else { location.href = lineUrl; }
}
async function copyJoinUrl(btnId) {
  const url = joinUrlFor(roomCode);
  const btn = document.getElementById(btnId || 'hl-copy-btn');
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) {}
  }
  if (!ok) { showAppAlert({ title: '参加URL', desc: url }); return; }
  const old = btn.dataset.label || btn.textContent;
  btn.dataset.label = old;
  btn.textContent = 'コピーしました';
  setTimeout(() => { btn.textContent = old; }, 1800);
}

function playerChipsHtml(players) {
  if (!players.length) return `<p style="color:var(--text-dim);font-size:13px;">まだ誰も参加していません</p>`;
  return players.map(p => `
    <div class="qz-player-chip">
      <span class="qz-avatar" style="background:${escapeHtml(p.color)};color:${escapeHtml(p.text_color)}">${escapeHtml((p.nickname || '').slice(0, 2).toUpperCase())}</span>
      ${escapeHtml(p.nickname)}${guestTag(p)}
    </div>`).join('');
}

const CHOICE_CLASSES = ['qz-choice-a', 'qz-choice-b', 'qz-choice-c', 'qz-choice-d', 'qz-choice-e'];

// ★ ホストも1人の参加者として一緒に回答する。出題画面はホスト用／
//   プレイヤー用でほぼ同じ処理になるため、共通ロジックをここにまとめる。
//   （進行はすべてサーバー側の自動判定に任せる：全員回答 or 時間切れで
//   自動的に正解発表(reveal)へ、発表からしばらくすると自動的に次の問題へ
//   進むので、ここでは「今の room の状態をそのまま描画する」だけでよい）
function renderPlayScreen(room, opts) {
  const { progressId, scoreId, questionId, choicesId, feedbackId, waitingNoteId, timerbarId, answeredCountId, revealPanelId, firstBadgeId, leaderboardId, spectateNoteId, bonusBadgeId, orderId, qImagesId, revealExtraId } = opts;
  const orderEl = orderId ? document.getElementById(orderId) : null;
  const qImagesEl = qImagesId ? document.getElementById(qImagesId) : null;
  const revealExtraEl = revealExtraId ? document.getElementById(revealExtraId) : null;
  const qChanged = room.current_q !== renderedQIndex;
  const stateChanged = room.state !== renderedState;
  if (room.state === 'question' && questionShownKey !== roomCode + ':' + room.current_q) {
    // 出題中に再読み込み・再入室して最初に描画した場合は、本当の表示時刻が分からないので
    // 申告しない（0のまま。サーバーは従来の押した時刻基準で計算する）。
    const firstOfRoom = !(questionShownKey && questionShownKey.startsWith(roomCode + ':'));
    const sinceStartSec = (Date.now() + quizClockOffsetMs) / 1000 - Number(room.question_started_at || 0);
    questionShownKey = roomCode + ':' + room.current_q;
    questionShownAtLocal = (firstOfRoom && sinceStartSec > 1.5) ? 0 : Date.now();
  }
  if (qChanged) {
    hasAnsweredThisQ = false;
    // 小さい端末で本文を下へスクロールしたまま次の問題に進んでも、問題文が見える位置から始める
    document.querySelectorAll('#screen-host-play .qz-body, #screen-player-play .qz-body').forEach(el => { el.scrollTop = 0; });
  }
  if (qChanged || stateChanged) closeQuizImgZoom();
  renderedQIndex = room.current_q; renderedState = room.state;

  document.getElementById(progressId).textContent = `Q ${room.current_q + 1} / ${room.total_questions}`;
  const me = room.players.find(p => p.id === STUDENT.id);
  // 見学中の本人は正解発表の一覧に載らないため、見つからないときは直前の表示を維持する
  if (me || !document.getElementById(scoreId).textContent) document.getElementById(scoreId).textContent = quizScoreText(me || { score: 0 });

  // ★ 追加：途中参加でこの問題にはまだ混ざれない「見学中」の場合は、問題・選択肢の
  //   代わりに専用の案内だけを出す（ホストは常にactive_from_q=0なのでspectatingにはならない）。
  const spectateNote = spectateNoteId ? document.getElementById(spectateNoteId) : null;
  if (room.spectating) {
    if (spectateNote) spectateNote.style.display = '';
    { const ib = document.getElementById('pp-info'); if (ib) { ib.style.display = ''; renderInfoBox(ib, room); } }
    document.getElementById(questionId).textContent = '';
    document.getElementById(choicesId).innerHTML = '';
    document.getElementById(choicesId).dataset.built = '';
    document.getElementById(feedbackId).style.display = 'none';
    document.getElementById(waitingNoteId).style.display = 'none';
    document.getElementById(revealPanelId).style.display = 'none';
    document.getElementById(answeredCountId).textContent = '';
    if (bonusBadgeId) document.getElementById(bonusBadgeId).style.display = 'none';
    // ★ 追加：並び替えの解答欄・画像も見学中は出さない
    if (orderEl) { orderEl.style.display = 'none'; orderEl.replaceChildren(); orderEl.dataset.sig = ''; }
    if (qImagesEl) { qImagesEl.style.display = 'none'; qImagesEl.replaceChildren(); qImagesEl.dataset.sig = ''; }
    if (revealExtraEl) { revealExtraEl.style.display = 'none'; revealExtraEl.replaceChildren(); revealExtraEl.dataset.sig = ''; }
    const timerEl = document.getElementById(timerbarId);
    delete timerEl.dataset.startedAt; delete timerEl.dataset.limit;
    timerEl.style.transform = 'scaleX(0)';
    return;
  }
  if (spectateNote) spectateNote.style.display = 'none';
  { const ib = document.getElementById('pp-info'); if (ib) ib.style.display = 'none'; }

  document.getElementById(questionId).textContent = room.question.question;
  document.getElementById(answeredCountId).textContent = `${room.answered_count} / ${room.total_players} 人が回答`;
  // ★ 追加：ホストの詳細設定「ボーナス問題」対象なら得点2倍のバッジを出す
  if (bonusBadgeId) renderQuizSpecialBadge(bonusBadgeId, room.question);

  const revealed = room.state === 'reveal';
  const yourAnswer = room.your_answer;
  const answered = (yourAnswer !== undefined) || hasAnsweredThisQ;

  const choicesEl = document.getElementById(choicesId);
  // ★ 追加：並び替え問題（kind:"order"）は4択の選択肢欄を使わず、専用の解答欄（orderEl）を出す。
  //   選択肢欄は空にして隠す（委譲ハンドラ・下の forEach は子要素が無いので何もしない）。
  const isOrder = room.question.kind === 'order';
  if (qImagesEl) renderQuizImages(qImagesEl, room.current_q, 'q', room.question.img_counts?.q || 0);
  if (isOrder) {
    choicesEl.style.display = 'none';
    if (choicesEl.childElementCount) choicesEl.replaceChildren();
    choicesEl.dataset.built = '';
    if (orderEl) { orderEl.style.display = ''; renderOrderUI(room, orderEl, { choicesId, waitingNoteId }); }
  } else {
    choicesEl.style.display = '';
    if (orderEl && orderEl.style.display !== 'none') { orderEl.style.display = 'none'; orderEl.replaceChildren(); orderEl.dataset.sig = ''; }
  }
  if (!isOrder && (qChanged || stateChanged || !choicesEl.dataset.built || Number(choicesEl.dataset.built) !== room.current_q)) {
    choicesEl.innerHTML = room.question.choices.map((c, i) => `
      <button class="qz-choice-btn ${CHOICE_CLASSES[i]}" data-idx="${i}">${escapeHtml(c)}</button>`).join('');
    choicesEl.dataset.built = room.current_q;
    // ★ 押した瞬間(pointerdown)に反応させる。click(指を離した後)だと、離す前にポーリングで
    //   ボタンが作り直されると押しが消えて「反応しない」ことがあったため、イベントは
    //   作り直されない親要素で受ける（委譲）。
    if (!choicesEl.dataset.bound) {
      choicesEl.dataset.bound = '1';
      const handler = (ev) => {
        const btn = ev.target.closest && ev.target.closest('.qz-choice-btn');
        if (!btn || btn.disabled || !choicesEl.contains(btn)) return;
        const idx = Number(btn.dataset.idx);
        if (!Number.isInteger(idx)) return;
        if (ev.type === 'pointerdown' && ev.pointerType === 'mouse' && ev.button !== 0) return;
        submitAnswer(idx, choicesId, waitingNoteId, Date.now() + quizClockOffsetMs);
      };
      choicesEl.addEventListener('pointerdown', handler);
      choicesEl.addEventListener('click', handler); // キーボード操作等のフォールバック（二重送信は hasAnsweredThisQ で防止）
    }
  }
  // ★ 追加：正解発表前（出題中・回答済みで発表待ち）は選択肢を画面下側に寄せる
  //   （直前に置いた.qz-choice-spacerのflex-growをトグルし、CSS transitionで
  //   パッと切り替わらずスライドするようにする）。結果発表(reveal)後は今まで
  //   通りの配置に戻す（結果発表の見た目は変えない）。
  const choiceSpacerEl = choicesEl.previousElementSibling;
  if (choiceSpacerEl && choiceSpacerEl.classList.contains('qz-choice-spacer')) {
    if (qChanged) {
      // ★ 追加：「問題開始時はボタンのスワイプ（スライド）なくていい」との指摘で、
      //   新しい問題に切り替わった瞬間だけはアニメーション無しで即座に下寄せの
      //   位置にする（スライドさせるのは、同じ問題のまま正解発表が起きる時だけ）。
      choiceSpacerEl.style.transition = 'none';
      choiceSpacerEl.classList.add('qz-choices-bottom');
      void choiceSpacerEl.offsetHeight; // 強制リフローでtransition:noneを確定させてから元に戻す
      choiceSpacerEl.style.transition = '';
    } else {
      choiceSpacerEl.classList.toggle('qz-choices-bottom', !revealed);
    }
  }

  [...choicesEl.children].forEach((btn, i) => {
    const picked = yourAnswer === i;
    btn.disabled = answered || revealed;
    btn.classList.toggle('qz-picked', picked);
    // ★ 正解発表中は、押された割合を左からの棒グラフで見せる（誰が押したかは出さない）
    const pcts = revealed && Array.isArray(room.choice_percents) ? room.choice_percents : null;
    btn.classList.toggle('qz-bar', !!pcts);
    let barEl = btn.querySelector(':scope > .qz-bar-fill');
    let lblEl = btn.querySelector(':scope > .qz-bar-pct');
    if (pcts) {
      if (!barEl) { barEl = document.createElement('span'); barEl.className = 'qz-bar-fill'; btn.appendChild(barEl); }
      if (!barEl.dataset.set) { barEl.dataset.set = '1'; barEl.style.width = '0%'; const w = (pcts[i] || 0) + '%'; requestAnimationFrame(() => requestAnimationFrame(() => { barEl.style.width = w; })); }
    } else {
      if (barEl) barEl.remove();
      if (lblEl) lblEl.remove();
    }
    if (revealed) {
      const isCorrect = i === room.question.correct_index;
      btn.classList.toggle('qz-correct-flash', isCorrect);
      // ★ 自分が選んだ選択肢が不正解だった場合は、赤く光らせて
      //   「これがあなたの選んだ（間違っていた）答え」だとひと目で分かるようにする。
      btn.classList.toggle('qz-wrong-flash', picked && !isCorrect);
      btn.classList.toggle('qz-dim', !isCorrect && !picked);
    } else {
      btn.classList.remove('qz-correct-flash', 'qz-wrong-flash');
      // ★ 回答直後（発表前）も、選んでいない残りの選択肢を薄くして、
      //   「自分が押したのはこれ」を最後まではっきり見せ続ける。
      btn.classList.toggle('qz-dim', answered && !picked);
    }
  });

  const feedbackEl = document.getElementById(feedbackId);
  const waitingNote = document.getElementById(waitingNoteId);
  if (revealed && yourAnswer !== undefined) {
    feedbackEl.style.display = '';
    if (room.your_correct) {
      feedbackEl.className = 'qz-answer-feedback ok';
      // ★ 修正：以前は「+10点」「+12点」を固定文言で表示していたため、ホストの
      //   詳細設定「ボーナス問題」（得点2倍）が効いた問題では、実際の加点
      //   （20点・24点）と表示が食い違っていた（「ちゃんと2倍になってるんだけど、
      //   表示が+12になってしまっている」との指摘）。サーバー側が実際に加点した
      //   点数（room.your_points）をそのまま表示する。
      const pointsText = room.your_points != null ? room.your_points : ''; // your_pointsが来なかった場合は点数を出さない
      feedbackEl.innerHTML = Icons.html('checkCircle', {size:15}) + (pointsText !== '' ? ` 正解！ +${pointsText}点` : ' 正解！');
      if (room.your_challenge_bonus) feedbackEl.append(`（うち逆転ボーナス ${room.your_challenge_bonus}点）`);
      // ★ 演出（QuizFx.js）：紙吹雪・効果音・「+N」・連続正解。発表1回につき最初の描画でだけ出る
      const fx = window.QzFx ? QzFx.onReveal({ key: roomCode + ':' + room.current_q, correct: true, streak: room.your_streak, points: pointsText, anchor: feedbackEl }) : null;
      const streak = room.your_streak ?? fx?.streak ?? 0;
      if (streak >= 3) {
        const bonus = room.your_streak_bonus ? `（ボーナス +${room.your_streak_bonus}点）` : '';
        feedbackEl.innerHTML += ` <b class="qzfx-combo${fx?.first ? ' is-new' : ''}">${streak}連続正解！${bonus}</b>`;
      }
    } else {
      feedbackEl.className = 'qz-answer-feedback ng';
      feedbackEl.innerHTML = Icons.html('wrong', {size:15}) + ' 不正解…';
      if (window.QzFx) QzFx.onReveal({ key: roomCode + ':' + room.current_q, correct: false, wrongBtn: choicesEl.children[yourAnswer] });
    }
    waitingNote.style.display = 'none';
  } else if (revealed && yourAnswer === undefined) {
    feedbackEl.style.display = '';
    feedbackEl.className = 'qz-answer-feedback ng';
    feedbackEl.innerHTML = Icons.html('timer', {size:15}) + ' 時間切れで未回答でした';
    if (window.QzFx) QzFx.onReveal({ key: roomCode + ':' + room.current_q, correct: false });
    waitingNote.style.display = 'none';
  } else if (answered) {
    feedbackEl.style.display = 'none';
    waitingNote.style.display = '';
  } else {
    feedbackEl.style.display = 'none';
    waitingNote.style.display = 'none';
  }

  // ★ 修正：以前はホスト画面（hp-reveal）だけに「一番早く正解した人」と
  //   ミニ順位表を表示していた。参加者にはホストと同じ情報を見せていなかった
  //   ため、ホスト・参加者共通のこの関数から両方の画面を描画するようにする。
  const revealPanel = document.getElementById(revealPanelId);
  if (revealExtraEl) { renderRevealExtra(revealExtraEl, room); renderChoiceReportBtn(revealExtraEl, room); }
  if (room.state === 'reveal') {
    revealPanel.style.display = '';
    document.getElementById(firstBadgeId).innerHTML = room.first_correct_nickname
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><path d="M13 3 4 14h6l-1 7 9-11h-6Z"/></svg> 一番早く正解：${escapeHtml(room.first_correct_nickname)} さん`
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><path d="M13 3 4 14h6l-1 7 9-11h-6Z"/></svg> 正解者はいませんでした';
    document.getElementById(leaderboardId).innerHTML = miniLeaderboardHtml(room.players);
  } else {
    revealPanel.style.display = 'none';
  }

  renderVoteButtons(room, { answeredCountId, revealPanelId });
  updateTimerBarFor(room, timerbarId);
}

// ★ 追加：出題中の「延長申請」ボタンと、正解発表中の「次へ」ボタン（ホスト・参加者共通）。
//   延長：参加者の51%以上が押すと、その問題の制限時間が+10秒（1問1回、サーバー側で判定）。
//   次へ：全員が押すと即次の問題へ。押した人数ぶん発表の残り時間が縮む。
//   次へボタンは、発表の経過時間に応じて右から左へ薄い色が広がる（qzNextFillLoop が rAF で幅を更新）。
function renderVoteButtons(room, { answeredCountId, revealPanelId }) {
  const countEl = document.getElementById(answeredCountId);
  const panel = document.getElementById(revealPanelId);
  const exId = answeredCountId + '-extend', nxId = revealPanelId + '-next';
  let ex = document.getElementById(exId);
  if (!ex && countEl) {
    ex = document.createElement('button');
    ex.id = exId; ex.type = 'button'; ex.className = 'qz-extend-btn';
    ex.addEventListener('click', () => voteQuiz('quiz_extend', ex));
    countEl.insertAdjacentElement('afterend', ex);
  }
  if (ex) {
    // 回答済みの人は延長を申請できない（回答前の人だけが申請できる）
    if (room.state === 'question' && !room.spectating && typeof room.your_answer === 'undefined') {
      ex.style.display = '';
      const done = room.extended;
      ex.disabled = !!(done || room.your_extend);
      ex.textContent = done ? `延長しました（+${room.extend_sec || 10}秒）`
        : (room.your_extend ? '延長を申請済み' : `延長申請（+${room.extend_sec || 10}秒）`) + `　${room.extend_count || 0}/${room.extend_needed || 0}人`;
    } else ex.style.display = 'none';
  }
  let nx = document.getElementById(nxId);
  if (!nx && panel) {
    nx = document.createElement('button');
    nx.id = nxId; nx.type = 'button'; nx.className = 'qz-next-btn';
    nx.innerHTML = '<span class="qz-next-fill"></span><span class="qz-next-label"></span>';
    nx.addEventListener('click', () => voteQuiz('quiz_next', nx));
    // 正解発表パネルの外（.qz-bodyの最後の子）に置く。パネル内だとstickyの範囲がパネルだけになり、
    //   内容が長いとき下までスクロールするまで「次へ」が見えなくなるため。
    (panel.parentElement || panel).appendChild(nx);
  }
  if (nx) {
    if (room.state === 'reveal' && !room.spectating) {
      nx.style.display = '';
      nx.disabled = !!room.your_next;
      nx.querySelector('.qz-next-label').textContent =
        (room.your_next ? '待機中…' : '次へ') + `　${room.next_count || 0}/${room.next_total || 0}人`;
      nx.dataset.startedAt = room.reveal_started_at || '';
      nx.dataset.limit = room.reveal_duration_sec ?? '';
    } else { nx.style.display = 'none'; delete nx.dataset.startedAt; delete nx.dataset.limit; delete nx.dataset.curPct; delete nx.dataset.curFor; }
  }
}
async function voteQuiz(path, btn) {
  btn.disabled = true;
  await apiPost(path, withAuth({ code: roomCode, q_index: renderedQIndex }));
  pollOnce();
}

// ★ 修正：正解発表(reveal)中は、サーバーが players に answered/correct を
//   含めて返すようになったので、その問題への各参加者の◯×も一緒に表示する。
//   （出題中は correct フィールド自体が来ないので、その場合は何も表示しない）
function quizScoreText(player) {
  if (player.calibration_progress != null) return `計測中 ${player.calibration_progress}/4`;
  return `${player.score}${player.score_unit || '点'}`;
}

function miniLeaderboardHtml(players) {
  return players.map((p, i) => `
    <div class="qz-lb-row">
      <span class="qz-lb-rank">${i + 1}</span>
      <span class="qz-avatar" style="background:${escapeHtml(p.color)};color:${escapeHtml(p.text_color)}">${escapeHtml((p.nickname || '').slice(0, 2).toUpperCase())}</span>
      <span class="qz-lb-name">${escapeHtml(p.nickname)}</span>${guestTag(p)}
      ${quizMarkHtml(p)}
      <span class="qz-lb-score">${escapeHtml(quizScoreText(p))}</span>
    </div>`).join('');
}

function quizMarkHtml(p) {
  if (typeof p.correct === 'undefined') return ''; // 出題中など、正誤情報が無い場合は何も出さない
  if (!p.answered) return `<span class="qz-lb-mark unanswered" title="未回答">―</span>`;
  return p.correct
    ? `<span class="qz-lb-mark correct" title="正解">◯</span>`
    : `<span class="qz-lb-mark wrong" title="不正解"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg></span>`;
}

// ★ 追加：正解発表の後・次の問題に進む前に見せる「途中経過」（ホスト/参加者共通の1画面）。
//   QUIZ_RANKING_INTERVAL問（現在5問）に1度だけ挟む。room.players はサーバー側で
//   既にスコア降順（同点は回答時間合計が短い方が上）にソート済みなので、そのまま
//   並べるだけでよい。前回この画面を描画したときの各行の位置と比べて、Kahoot風に
//   順位の入れ替わりをアニメーションさせる（FLIP手法：新しい並びでDOMを作り直した
//   直後、まず古い位置に見えるようtransformで戻し、1フレーム置いてtransformを
//   外すことでCSSトランジションが動く）。
//   ★ モーションを増やす追加要素（表示時間＝QUIZ_RANKING_DURATION_SECは変更しない）：
//     ①順位が上下した行には▲▼の矢印バッジを弾むように表示、②行の移動そのものも
//     弾むイージングにする、③この画面を初めて見せる回（前回位置が無く比較できない
//     ＝1回目の途中経過）は、上から順に少しずつ遅れてふわっと現れる演出にする。
function renderRanking(room) {
  showScreenQ('ranking');
  const listEl = document.getElementById('rk-list');

  const ranked = room.players.filter(p => p.calibration_progress == null);
  const myIndex = ranked.findIndex(p => p.id === STUDENT.id);
  const me = room.players.find(p => p.id === STUDENT.id);
  document.getElementById('rk-my-rank').textContent = myIndex !== -1
    ? `あなたは 現在 ${myIndex + 1}位 / ${ranked.length}人中`
    : (me ? quizScoreText(me) : '');

  const firstTops = {};  // First：描画し直す前の各行の位置
  const firstRanks = {}; // ★ 追加：描画し直す前の各行の順位（▲▼矢印の判定用）
  [...listEl.children].forEach(row => {
    firstTops[row.dataset.playerId] = row.getBoundingClientRect().top;
    if (row.dataset.rank) firstRanks[row.dataset.playerId] = Number(row.dataset.rank);
  });
  const isFirstReveal = !Object.keys(firstTops).length; // このルームで途中経過を見せるのが初回か

  // Last：新しい順位でDOMを作り直す（自分の行は一目で分かるようにハイライトする）
  listEl.innerHTML = room.players.map((p, i) => {
    const rank = p.calibration_progress == null ? i + 1 : null;
    const oldRank = firstRanks[p.id];
    let moveHtml = '';
    if (rank !== null && oldRank !== undefined && oldRank !== rank) {
      moveHtml = `<span class="qz-rank-move ${oldRank > rank ? 'up' : 'down'}"></span>`;
    }
    return `
    <div class="qz-lb-row${p.id === STUDENT.id ? ' qz-lb-row-me' : ''}" data-player-id="${p.id}" data-rank="${rank ?? ''}">
      <span class="qz-lb-rank">${rank ?? '—'}${moveHtml}</span>
      <span class="qz-avatar" style="background:${escapeHtml(p.color)};color:${escapeHtml(p.text_color)}">${escapeHtml((p.nickname || '').slice(0, 2).toUpperCase())}</span>
      <span class="qz-lb-name">${escapeHtml(p.nickname)}</span>${guestTag(p)}
      ${p.time_sec != null ? `<span class="qz-lb-time">${Number(p.time_sec).toFixed(1)}${escapeHtml(p.time_unit || '秒')}</span>` : ''}
      <span class="qz-lb-score">${escapeHtml(quizScoreText(p))}</span>
    </div>`;
  }).join('');

  // ★ 追加：参加者が多くリストが内部スクロールする場合でも、自分の順位が
  //   隠れたままにならないよう、自分の行を（必要な時だけ）表示範囲に入れる。
  const myRow = listEl.querySelector('.qz-lb-row-me');
  if (myRow) myRow.scrollIntoView({ block: 'nearest' });

  if (isFirstReveal) {
    // ★ 前回位置が無く移動アニメーションを付けられない代わりに、上から順に
    //   少しずつ遅れて現れる演出にする（モーションを増やす③）。
    [...listEl.children].forEach(row => {
      row.style.animation = `qzRowIn .4s cubic-bezier(.2,.8,.2,1) both`;
      row.style.animationDelay = `${Math.min(i * 35, 350)}ms`;
    });
    return;
  }

  // Invert：前回位置が分かる行だけ、動いた分だけ逆方向にずらして「まだ前回の位置にいる」ように見せる
  const rows = [...listEl.children];
  rows.forEach(row => {
    const oldTop = firstTops[row.dataset.playerId];
    if (oldTop === undefined) return; // 新規参加者などはアニメーションなしでそのまま出す
    const delta = oldTop - row.getBoundingClientRect().top;
    if (!delta) return;
    row.style.transition = 'none';
    row.style.transform = `translateY(${delta}px)`;
  });
  void listEl.offsetHeight; // 強制リフローでtransformを確定させてから外す（Play）
  rows.forEach(row => {
    // ★ モーションを増やす②：少し弾む（オーバーシュートする）イージングに変更
    row.style.transition = 'transform .6s cubic-bezier(.34,1.56,.64,1)';
    row.style.transform = '';
  });
}

function renderHostPlay(room) {
  showScreenQ('host-play');
  renderPlayScreen(room, {
    progressId: 'hp-progress', scoreId: 'hp-score', questionId: 'hp-question',
    choicesId: 'hp-choices', feedbackId: 'hp-feedback', waitingNoteId: 'hp-waiting-note',
    timerbarId: 'hp-timerbar', answeredCountId: 'hp-answered',
    revealPanelId: 'hp-reveal', firstBadgeId: 'hp-first-badge', leaderboardId: 'hp-leaderboard',
    bonusBadgeId: 'hp-bonus-badge',
    orderId: 'hp-order', qImagesId: 'hp-qimages', revealExtraId: 'hp-reveal-extra',
  });
}

function renderPlayerPlay(room) {
  showScreenQ('player-play');
  renderPlayScreen(room, {
    progressId: 'pp-progress', scoreId: 'pp-score', questionId: 'pp-question',
    choicesId: 'pp-choices', feedbackId: 'pp-feedback', waitingNoteId: 'pp-waiting-note',
    timerbarId: 'pp-timerbar', answeredCountId: 'pp-answered',
    revealPanelId: 'pp-reveal', firstBadgeId: 'pp-first-badge', leaderboardId: 'pp-leaderboard',
    spectateNoteId: 'pp-spectate-note', bonusBadgeId: 'pp-bonus-badge',
    orderId: 'pp-order', qImagesId: 'pp-qimages', revealExtraId: 'pp-reveal-extra',
  });
}

// タイマーバー：出題中はサーバーの question_started_at + time_limit_sec を、
// 正解発表中は reveal_started_at + reveal_duration_sec（次の問題へ自動で
// 進むまでの残り時間）を基準に、クライアント側では200msごとに残り時間を
// 計算してスムーズに減らしていく。
function updateTimerBarFor(room, elId) {
  const el = document.getElementById(elId);
  if (room.state === 'reveal') {
    el.dataset.startedAt = room.reveal_started_at || '';
    el.dataset.limit = room.reveal_duration_sec ?? '';
  } else {
    el.dataset.startedAt = room.question_started_at || '';
    el.dataset.limit = room.time_limit_sec || '';
  }
}
// ★ 名称変更：タイマーバーだけでなく、カウントダウン画面の数字もここで
//   一緒に更新するようになったため（どちらもサーバー時計基準の残り時間を
//   200msごとに滑らかに再計算する、という意味では同じ処理）。
function tickQuizClocks() {
  // ★ 修正：Date.now()をそのまま使うと端末の時計のズレがそのまま
  //   タイマーバー／カウントダウンのズレになる（ホストと参加者で進み方が
  //   食い違って見える原因だった）。quizClockOffsetMsで補正した
  //   「サーバー時計での現在時刻」を使って計算する。
  const serverNow = Date.now() + quizClockOffsetMs;
  ['hp-timerbar', 'pp-timerbar'].forEach(id => {
    const el = document.getElementById(id);
    if (!el || !el.dataset.startedAt || el.dataset.limit === undefined || el.dataset.limit === '') return;
    const started = Number(el.dataset.startedAt) * 1000;
    const limit = Number(el.dataset.limit) * 1000;
    const remain = Math.max(0, limit - (serverNow - started));
    el.style.transform = `scaleX(${limit > 0 ? remain / limit : 0})`;
  });
  tickCountdownNum(serverNow);
}

// ★ 次へボタンの薄色は毎フレーム（rAF）で動かす。誰かが「次へ」を押すと残り時間が
//   一気に縮み目標値がジャンプするので、表示値は目標へ指数的に近づけて急な飛びを避ける
//   （戻りはしない）。
function qzNextFillLoop() {
  const serverNow = Date.now() + quizClockOffsetMs;
  document.querySelectorAll('.qz-next-btn[data-started-at]').forEach(b => {
    const fill = b.firstElementChild;
    const started = Number(b.dataset.startedAt) * 1000, limit = Number(b.dataset.limit) * 1000;
    if (!fill || !started || b.dataset.limit === '') return;
    // ★ 目標値はここで毎フレーム計算する（別タイマーで更新していた頃は、新しい発表の開始直後に
    //   前回の古い目標値が残り、薄色が最初から半分近くまで跳ぶ不具合があった）
    const target = limit > 0 ? Math.min(100, Math.max(0, (serverNow - started) / limit * 100)) : 100;
    let cur = Number(b.dataset.curPct);
    if (!isFinite(cur) || b.dataset.curFor !== b.dataset.startedAt) { cur = 0; b.dataset.curFor = b.dataset.startedAt; }
    if (target > cur) cur = Math.min(target, cur + (target - cur) * 0.18 + 0.05);
    b.dataset.curPct = String(cur);
    fill.style.width = cur.toFixed(2) + '%';
  });
  requestAnimationFrame(qzNextFillLoop);
}
requestAnimationFrame(qzNextFillLoop);

let lastCountdownShown = null; // ★ 追加：直前に表示した数字（変わった時だけポップ演出を出し直すため）
function tickCountdownNum(serverNow) {
  const el = document.getElementById('cd-num');
  if (!el || !el.dataset.startedAt || !el.dataset.limit) return;
  const started = Number(el.dataset.startedAt) * 1000;
  const limit = Number(el.dataset.limit) * 1000;
  const remainSec = Math.max(1, Math.ceil((limit - (serverNow - started)) / 1000));
  if (remainSec !== lastCountdownShown) {
    lastCountdownShown = remainSec;
    el.textContent = String(remainSec);
    // ★ 数字が変わるたびに qzCountPop アニメーションを最初から再生させる
    //   （同じアニメーション名を付け直すだけではブラウザが「変化なし」と
    //   判断して再生してくれないため、一度 none にしてから戻すテクニックを使う）。
    el.style.animation = 'none';
    void el.offsetWidth; // 強制リフローでスタイルの変更を確定させる
    el.style.animation = '';
  }
}

async function submitAnswer(choiceIndex, choicesId = 'pp-choices', waitingNoteId = 'pp-waiting-note', pressedAtMs = Date.now() + quizClockOffsetMs) {
  if (hasAnsweredThisQ) return;
  hasAnsweredThisQ = true;
  const choicesEl = document.getElementById(choicesId);
  [...choicesEl.children].forEach((btn, i) => {
    const picked = i === choiceIndex;
    btn.disabled = true;
    btn.classList.toggle('qz-picked', picked);
    btn.classList.toggle('qz-dim', !picked);
  });
  const waitingNote = document.getElementById(waitingNoteId);
  if (waitingNote) waitingNote.style.display = '';
  // ★ 押された瞬間の時刻（サーバー時計換算のms）も送る。通信が遅れても回答時間が不利にならない。
  const sentQ = renderedQIndex;
  const res = await postQuizAnswer({ choice_index: choiceIndex }, pressedAtMs, sentQ);
  if (renderedQIndex === sentQ && (!res || (!res.ok && res.error === 'network'))) {
    // 送れなかった：押し直せるように戻す
    hasAnsweredThisQ = false;
    [...choicesEl.children].forEach(btn => { btn.disabled = false; btn.classList.remove('qz-picked', 'qz-dim'); });
    if (waitingNote) waitingNote.style.display = 'none';
  }
  pollOnce();
}

// ★ 追加：quiz_answer を送る共通処理（4択・並び替えの両方で使う）。
//   通信失敗（network）のときだけ最大3回まで自動再送し、サーバーが明確に
//   拒否した（回答済み等）ときは再送しない（以前 submitAnswer 内にあった処理をそのまま切り出した）。
async function postQuizAnswer(answerFields, pressedAtMs, sentQ) {
  let res = null;
  // 再送で値がぶれないよう、押した時点で一度だけ計算する
  const shownEl = (pressedAtMs - quizClockOffsetMs) - questionShownAtLocal;
  for (let attempt = 0; attempt < 3; attempt++) {
    // ★ 追加：「画面に問題が出てから押すまで」の経過ms。サーバーが配信遅延の補償に使う（上限・検証はサーバー側）
    const fields = { code: roomCode, ...answerFields, pressed_at_ms: pressedAtMs, q_index: sentQ };
    if (questionShownKey === roomCode + ':' + sentQ && questionShownAtLocal > 0) {
      if (shownEl >= 0 && shownEl < 300000) fields.shown_elapsed_ms = Math.round(shownEl);
    }
    res = await apiPost('quiz_answer', withAuth(fields));
    if (res && res.ok) break;
    if (res && res.error && res.error !== 'network') break;
    await new Promise(r => setTimeout(r, 400));
  }
  return res;
}

// ============================================================
//  並び替え問題（kind:"order"）
// ============================================================
// ★ 追加：下に並んだ項目（チップ）をタップすると上の解答欄へ順に入り、解答欄の項目を
//   タップすると下へ戻る。全部並べたら「この順で決定」で送信する。
//   ・選んだ順（orderPickState.picks、items の id の列）はルームコード＋問題番号ごとに持ち、
//     問題が変わったら自動で空に戻る。
//   ・DOMは0.4秒ごとのポーリングのたびに作り直さず、表示内容（sig）が変わったときと
//     タップしたときだけ作り直す（4択で起きた「押す前に作り直されて押しが消える」対策と同じ考え方）。
//   ・項目の文字列はすべて textContent で入れる（デッキ作成者が入力した文字列のため）。
//   ・正しい順はサーバーが正解発表(reveal)まで送ってこない（room.question.correct_order）。
let orderPickState = { key: null, picks: [] };
let lastOrderCtx = null;

function orderSmallLabel(text) {
  const p = document.createElement('p');
  p.className = 'qz-order-label';
  p.textContent = text;
  return p;
}
function orderRowEl(chips) {
  const d = document.createElement('div');
  d.className = 'qz-order-row ' + (chips ? 'qz-order-row-chips' : 'qz-order-row-list');
  return d;
}
function orderChipEl(text, cls) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'qz-order-chip' + (cls ? ' ' + cls : '');
  b.textContent = text;
  return b;
}
// リスト形式は「1. 項目」のように番号を付ける（チップ形式は文として横に並べるので付けない）
function orderNumbered(chipEl, n) {
  if (n == null) return chipEl;
  const wrap = document.createElement('div');
  wrap.className = 'qz-order-li';
  const num = document.createElement('span');
  num.className = 'qz-order-num';
  num.textContent = String(n);
  wrap.append(num, chipEl);
  return wrap;
}

function renderOrderUI(room, orderEl, ctx, force = false) {
  const key = `${roomCode}:${room.current_q}`;
  if (orderPickState.key !== key) orderPickState = { key, picks: [] };
  lastOrderCtx = { room, orderEl, ctx };
  const q = room.question || {};
  const items = Array.isArray(q.items) ? q.items : [];
  const byId = new Map(items.map(it => [it.id, it]));
  const revealed = room.state === 'reveal';
  const yourAnswer = Array.isArray(room.your_answer) ? room.your_answer : null;
  const answered = !!yourAnswer || hasAnsweredThisQ;
  const picks = yourAnswer || orderPickState.picks;
  const chips = q.style === 'chips';
  const pickCount = Number(q.pick_count) || 0;
  const sig = [key, room.state, answered ? 1 : 0, picks.join(','), revealed ? JSON.stringify(q.correct_order || []) : ''].join('|');
  if (!force && orderEl.dataset.sig === sig) return;
  orderEl.dataset.sig = sig;
  orderEl.replaceChildren();

  // 項目が多い場合でも決定ボタンが画面外へ押し出されないよう、項目部分だけを内部スクロールにする
  const scroll = document.createElement('div');
  scroll.className = 'qz-order-scroll';
  orderEl.appendChild(scroll);

  if (revealed) {
    const correct = Array.isArray(q.correct_order) ? q.correct_order : [];
    if (yourAnswer) {
      scroll.appendChild(orderSmallLabel('あなたの解答'));
      const row = orderRowEl(chips);
      yourAnswer.forEach((id, i) => {
        const it = byId.get(id);
        const ok = !!it && it.text === correct[i];
        const chip = orderChipEl(it ? it.text : '?', ok ? 'qz-order-ok' : 'qz-order-ng');
        chip.disabled = true;
        row.appendChild(orderNumbered(chip, chips ? null : i + 1));
      });
      scroll.appendChild(row);
    }
    scroll.appendChild(orderSmallLabel('正しい順'));
    const row2 = orderRowEl(chips);
    correct.forEach((t, i) => {
      const chip = orderChipEl(t, 'qz-order-ok');
      chip.disabled = true;
      row2.appendChild(orderNumbered(chip, chips ? null : i + 1));
    });
    scroll.appendChild(row2);
    return;
  }

  const area = orderRowEl(chips);
  area.classList.add('qz-order-answer');
  if (!picks.length) {
    const ph = document.createElement('p');
    ph.className = 'qz-order-placeholder';
    ph.textContent = chips ? '下の語句をタップ（またはドラッグ）して文を作ってください' : '下の項目をタップ／ドラッグして、正しい順に並べてください';
    area.appendChild(ph);
  }
  picks.forEach((id, i) => {
    const it = byId.get(id);
    const chip = orderChipEl(it ? it.text : '?', 'qz-order-picked');
    if (answered) {
      chip.disabled = true;
    } else {
      chip.addEventListener('click', () => {
        if (hasAnsweredThisQ) return;
        orderPickState.picks = orderPickState.picks.filter(x => x !== id);
        refreshOrderUI();
      });
    }
    const cell = orderNumbered(chip, chips ? null : i + 1);
    cell.dataset.pid = id;
    if (!answered) attachOrderDrag(chip, id, 'pick', area, () => pickCount);
    area.appendChild(cell);
  });
  scroll.appendChild(area);
  if (answered) return; // 送信済み：自分の並びだけ見せて発表を待つ（「ほかの人の解答を待っています…」は呼び出し元が出す）

  const pool = document.createElement('div');
  pool.className = 'qz-order-pool';
  items.forEach(it => {
    if (picks.includes(it.id)) return;
    const chip = orderChipEl(it.text, '');
    chip.addEventListener('click', () => {
      if (hasAnsweredThisQ || orderPickState.picks.length >= pickCount) return;
      orderPickState.picks = [...orderPickState.picks, it.id];
      refreshOrderUI();
    });
    attachOrderDrag(chip, it.id, 'pool', area, () => pickCount);
    pool.appendChild(chip);
  });
  scroll.appendChild(pool);

  const actions = document.createElement('div');
  actions.className = 'qz-order-actions';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'qz-order-reset';
  reset.textContent = 'やり直す';
  reset.disabled = !picks.length;
  reset.addEventListener('click', () => { if (hasAnsweredThisQ) return; orderPickState.picks = []; refreshOrderUI(); });
  const submit = document.createElement('button');
  submit.type = 'button';
  submit.className = 'qz-order-submit';
  submit.textContent = picks.length >= pickCount ? 'この順で決定' : `あと${pickCount - picks.length}つ選んでください`;
  submit.disabled = picks.length !== pickCount;
  submit.addEventListener('click', () => submitOrderAnswer(Date.now() + quizClockOffsetMs));
  actions.append(reset, submit);
  orderEl.appendChild(actions);
  // ★ 項目が多くて内部スクロールが必要なときだけ、指の縦ドラッグをスクロールに譲る（少ないときは自由にドラッグできる）
  const markOverflow = () => scroll.classList.toggle('is-overflowing', scroll.scrollHeight > scroll.clientHeight + 1);
  markOverflow();
  requestAnimationFrame(markOverflow);
  try { new ResizeObserver(markOverflow).observe(scroll); } catch (e) {}
}

// ★ ドラッグ並び替え：解答欄の項目を掴んで動かす／下の項目を解答欄の好きな位置へ落とす。
//   動かさずに離せば従来どおり「タップ」（解答欄の項目は外す、下の項目は末尾に追加）。
//   解答欄の項目を解答欄の外へ落とすと外れる。タッチでも動くようpointer eventsで実装。
function cellsAreInline(list) { return list.length > 1 && list[0].getBoundingClientRect().top === list[1].getBoundingClientRect().top || (list.length && list[0].offsetWidth < (list[0].parentElement.clientWidth * 0.8)); }
function attachOrderDrag(chip, id, from, area, getPickCount) {
  chip.classList.add('is-draggable');
  chip.addEventListener('pointerdown', (e) => {
    if (hasAnsweredThisQ || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const sx = e.clientX, sy = e.clientY, pid0 = e.pointerId, key0 = orderPickState.key;
    let scrollTimer = null, cleanupTm = () => {};
    let dragging = false, ghost = null, mark = null, insertAt = -1;
    // ★ 解答欄が内部スクロールになる（項目が多い）ときのタッチは、少し長押ししてから掴む。長押し前に動かしたら今まで通りスクロール
    const needHold = e.pointerType !== 'mouse' && !!chip.closest('.qz-order-scroll.is-overflowing');
    let armed = !needHold, holdTimer = null;
    if (needHold) holdTimer = setTimeout(() => { armed = true; chip.classList.add('qz-order-armed'); try { navigator.vibrate && navigator.vibrate(15); } catch (e2) {} }, 250);
    const wrapOf = (c) => c.closest('.qz-order-li') || c;
    const cells = () => Array.from(area.children).filter(n => n.dataset && n.dataset.pid != null && String(n.dataset.pid) !== String(id));
    const inArea = (x, y) => { const r = area.getBoundingClientRect(); return x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12; };
    function calcInsert(x, y) {
      const list = cells();
      let idx = list.length;
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect();
        if (area.classList.contains('qz-order-row-chips') || cellsAreInline(list)) {
          const sameRow = y >= r.top && y <= r.bottom;
          if (y < r.top || (sameRow && x < r.left + r.width / 2)) { idx = i; break; }
        } else if (y < r.top + r.height / 2) { idx = i; break; }
      }
      return { idx, list };
    }
    function clearMark() { if (mark) { mark.classList.remove('qz-order-drop-before', 'qz-order-drop-end'); mark = null; } }
    function onMove(ev) {
      if (ev.pointerId !== pid0) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 8) return;
        // ★ 長押しが済む前に動かしたら、ドラッグではなくスクロールとして扱う
        if (!armed) {
          // 動かした後に指を離しても、タップ扱い（項目の追加/削除）にしない
          const stop0 = (c) => { c.stopImmediatePropagation(); c.preventDefault(); };
          chip.addEventListener('click', stop0, { capture: true, once: true });
          setTimeout(() => chip.removeEventListener('click', stop0, { capture: true }), 400);
          finish(ev, true); return;
        }
        dragging = true;
        ghost = chip.cloneNode(true);
        ghost.classList.add('qz-order-ghost');
        ghost.style.width = chip.offsetWidth + 'px';
        document.body.appendChild(ghost);
        chip.classList.add('qz-order-dragging');
        document.body.classList.add('qz-order-drag-active');
      }
      ev.preventDefault();
      ghost.style.left = (ev.clientX - ghost.offsetWidth / 2) + 'px';
      ghost.style.top = (ev.clientY - ghost.offsetHeight / 2) + 'px';
      // 端に近づいたら一覧を自動スクロール
      clearInterval(scrollTimer);
      const sc = area.closest('.qz-order-scroll');
      if (sc) { const sr = sc.getBoundingClientRect(); const dy2 = ev.clientY < sr.top + 40 ? -10 : ev.clientY > sr.bottom - 40 ? 10 : 0; if (dy2) scrollTimer = setInterval(() => { sc.scrollTop += dy2; }, 16); }
      clearMark();
      if (inArea(ev.clientX, ev.clientY)) {
        const { idx, list } = calcInsert(ev.clientX, ev.clientY);
        insertAt = idx;
        if (idx < list.length) { mark = list[idx]; mark.classList.add('qz-order-drop-before'); }
        else { mark = area; area.classList.add('qz-order-drop-end'); }
      } else insertAt = -1;
    }
    function finish(ev, cancelled) {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancel);
      cleanupTm();
      clearInterval(scrollTimer);
      clearTimeout(holdTimer);
      chip.classList.remove('qz-order-armed');
      if (!dragging) return; // タップ → 通常のclickに任せる
      clearMark();
      ghost.remove();
      chip.classList.remove('qz-order-dragging');
      document.body.classList.remove('qz-order-drag-active');
      // この後に発火するclickを1回だけ無効化（ドラッグ後にタップ処理が走らないように）
      const stop = (c) => { c.stopImmediatePropagation(); c.preventDefault(); };
      chip.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => chip.removeEventListener('click', stop, { capture: true }), 0);
      if (cancelled || hasAnsweredThisQ || orderPickState.key !== key0) { refreshOrderUI(); return; }
      let picks = orderPickState.picks.filter(x => x !== id);
      if (insertAt >= 0) {
        if (from === 'pool' && orderPickState.picks.length >= getPickCount()) { refreshOrderUI(); return; }
        picks.splice(Math.min(insertAt, picks.length), 0, id);
        orderPickState.picks = picks;
      } else if (from === 'pick') {
        orderPickState.picks = picks; // 解答欄の外へ落とした＝外す
      }
      refreshOrderUI();
    }
    const onUp = (ev) => { if (ev.pointerId === pid0) finish(ev, false); };
    const onCancel = (ev) => { if (ev.pointerId === pid0) finish(ev, true); };
    // ドラッグ開始後にブラウザが縦スクロールを始めてpointercancelになるのを防ぐ
    const tm = (te) => { if (dragging || armed) te.preventDefault(); };
    document.addEventListener('touchmove', tm, { passive: false });
    cleanupTm = () => document.removeEventListener('touchmove', tm);
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  });
}

function refreshOrderUI() {
  if (!lastOrderCtx) return;
  renderOrderUI(lastOrderCtx.room, lastOrderCtx.orderEl, lastOrderCtx.ctx, true);
}

async function submitOrderAnswer(pressedAtMs) {
  if (hasAnsweredThisQ || !lastOrderCtx) return;
  const { room, ctx } = lastOrderCtx;
  const picks = orderPickState.picks.slice();
  if (picks.length !== Number(room.question?.pick_count)) return;
  const key = orderPickState.key;
  hasAnsweredThisQ = true;
  refreshOrderUI();
  const waitingNote = document.getElementById(ctx.waitingNoteId);
  if (waitingNote) waitingNote.style.display = '';
  const sentQ = renderedQIndex;
  const res = await postQuizAnswer({ order: picks }, pressedAtMs, sentQ);
  const failed = !res || (!res.ok && (res.error === 'network' || res.error === 'invalid_order'));
  if (failed && renderedQIndex === sentQ && orderPickState.key === key) {
    // 送れなかった（または形式エラー）：並べ直して押し直せるように戻す
    hasAnsweredThisQ = false;
    refreshOrderUI();
    if (waitingNote) waitingNote.style.display = 'none';
    if (res && res.error === 'invalid_order') showAppAlert({ title: 'エラー', desc: quizErrorText('invalid_order') });
  }
  pollOnce();
}

// ============================================================
//  問題・解答・解説の画像
// ============================================================
// ★ 追加：デッキのカードに付いた画像を表示する。スナップショットには枚数
//   （room.question.img_counts）しか来ないので、本体は /quiz_question_image から1枚ずつ取得し、
//   ルームコード・問題番号・種別・添字ごとにキャッシュする（ポーリングのたびに取り直さない）。
//   サーバー側で「今の問題」「解答・解説の画像は正解発表中だけ」に制限している。
//   画像は img.src への代入（DOM）で入れ、data:image/ で始まるもの以外は使わない。
const quizImageCache = new Map(); // key → Promise<src|null>
function fetchQuizImage(qIndex, kind, i) {
  const key = `${roomCode}:${qIndex}:${kind}:${i}`;
  const cached = quizImageCache.get(key);
  if (cached) return cached;
  const p = apiGet('quiz_question_image', withAuth({ code: roomCode, q: qIndex, kind, i }), 20000).then(d => {
    if (d && d.ok && typeof d.src === 'string' && d.src.startsWith('data:image/')) return d.src;
    quizImageCache.delete(key); // 失敗は覚えない（別の問題・次の表示で取り直せるように）
    return null;
  });
  quizImageCache.set(key, p);
  return p;
}
function pruneQuizImageCache(qIndex) {
  const prefix = `${roomCode}:${qIndex}:`;
  for (const k of [...quizImageCache.keys()]) if (!k.startsWith(prefix)) quizImageCache.delete(k);
}
// 画像タップで拡大表示（もう一度タップ／背景タップで閉じる）。srcはdata:image/のみ（fetchQuizImage側で検証済み）
function closeQuizImgZoom() { document.getElementById('qz-img-zoom')?.remove(); }
function openQuizImgZoom(src) {
  if (!src || document.getElementById('qz-img-zoom')) return;
  const ov = document.createElement('div');
  ov.id = 'qz-img-zoom';
  ov.className = 'qz-img-zoom';
  const im = document.createElement('img');
  im.alt = '';
  im.src = src;
  im.draggable = false;
  ov.appendChild(im);
  // ★ 右上の閉じるボタン（拡大中でも閉じられる）
  const xb = document.createElement('button');
  xb.type = 'button'; xb.className = 'qz-img-zoom-close'; xb.setAttribute('aria-label', '閉じる'); xb.textContent = '✕';
  xb.addEventListener('pointerdown', e => e.stopPropagation());
  xb.addEventListener('pointerup', e => e.stopPropagation());
  xb.addEventListener('click', e => { e.stopPropagation(); ov.remove(); });
  xb.addEventListener('keydown', e => { if (e.key === 'Escape') ov.remove(); });
  setTimeout(() => { try { xb.focus({ preventScroll: true }); } catch (e2) {} }, 0);
  ov.appendChild(xb);
  document.body.appendChild(ov);
  let downOnBg = false;
  // 2本指のピンチで拡大縮小、拡大中は1本指（またはピンチ中の移動）でドラッグ。
  // 動かさずに離したタップだけを「閉じる」操作として扱う（拡大中は閉じない）。
  let scale = 1, tx = 0, ty = 0;
  const pts = new Map();          // pointerId -> {x, y}
  let lastDist = 0, lastMid = null, moved = false, hadMulti = false, startPt = null, tapClose = false;
  const apply = () => { im.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
  im.style.transformOrigin = 'center center';
  im.style.willChange = 'transform';
  const clampScale = () => {
    if (scale < 1) { scale = 1; tx = 0; ty = 0; }
    if (scale > 6) scale = 6;
  };
  ov.addEventListener('pointerdown', e => {
    ov.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { startPt = { x: e.clientX, y: e.clientY }; moved = false; tapClose = false; downOnBg = e.target === ov; }
    if (pts.size >= 2) { hadMulti = true; lastDist = 0; lastMid = null; }
  });
  ov.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    if (!(scale > 1 && pts.size === 1 && !moved && startPt && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) <= 6)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (lastDist) { scale *= dist / lastDist; clampScale(); }
      if (lastMid) { tx += mid.x - lastMid.x; ty += mid.y - lastMid.y; }
      lastDist = dist; lastMid = mid; moved = true;
      apply();
    } else if (scale > 1) {
      // 押した位置から6pxまでの微動はタップとみなす（拡大中に黒い部分をタップして閉じられるように）
      if (!moved && startPt && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) <= 6) return;
      tx += e.clientX - prev.x; ty += e.clientY - prev.y;
      moved = true; apply();
    } else if (startPt && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) > 6) {
      moved = true; // 押した位置からの合計移動量で判定（細かい移動の積み重ねも拾う）
    }
  });
  const end = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    lastDist = 0; lastMid = null;
    if (pts.size === 0) {
      // ほぼ等倍なら等倍に戻し、拡大中は画像が画面外へ出きらないよう移動量を制限する
      clampScale();
      if (scale < 1.05) { scale = 1; tx = 0; ty = 0; }
      const maxX = (scale - 1) * im.offsetWidth / 2, maxY = (scale - 1) * im.offsetHeight / 2;
      tx = Math.max(-maxX, Math.min(maxX, tx));
      ty = Math.max(-maxY, Math.min(maxY, ty));
      apply();
      // 閉じるのはここではなく click で行う（ここで消すと、直後に発火する click が
      // 下にある選択肢ボタン等へ抜けて誤回答・再拡大になるため）
      // 画像の外側（黒い部分）のタップは、拡大中でも閉じる
      tapClose = e.type === 'pointerup' && !moved && !hadMulti && (scale === 1 || downOnBg);
      hadMulti = false;
    }
  };
  ov.addEventListener('click', () => { if (tapClose) ov.remove(); tapClose = false; });
  ov.addEventListener('pointerup', end);
  ov.addEventListener('pointercancel', end);
}
function renderQuizImages(container, qIndex, kind, count) {
  const sig = `${roomCode}:${qIndex}:${kind}:${count}`;
  if (container.dataset.sig === sig) return;
  // 別の問題・種別に変わったときだけ再試行回数を戻す（同じ問題の取り直しでは保つ）
  if (container.dataset.sigBase !== sig) { container.dataset.sigBase = sig; container.dataset.retry = '0'; }
  container.dataset.sig = sig;
  container.replaceChildren();
  if (kind === 'q') pruneQuizImageCache(qIndex);
  container.style.display = count > 0 ? '' : 'none';
  for (let i = 0; i < count; i++) {
    const img = document.createElement('img');
    img.alt = '';
    img.className = 'qz-img';
    img.decoding = 'async';
    container.appendChild(img);
    fetchQuizImage(qIndex, kind, i).then(src => {
      if (container.dataset.sig !== sig) return; // もう別の問題に変わっていたら捨てる
      if (src) { img.src = src; img.classList.add('qz-img-loaded'); img.addEventListener('click', () => openQuizImgZoom(src)); }
      else {
        img.remove();
        if (!container.querySelector('img')) container.style.display = 'none';
        // 一時的な通信エラーで画像が出ないままにならないよう、数秒後に最大2回だけ取り直す
        const n = Number(container.dataset.retry || 0);
        if (n < 2) setTimeout(() => { if (container.dataset.sig === sig) { container.dataset.retry = String(n + 1); container.dataset.sig = ''; } }, 3000);
      }
    });
  }
}
// 正解発表中だけ：解答の画像・解説（文字）・解説の画像
// ★ 追加：正解発表中だけ、いま出ていた4択を管理者へ報告する小さなボタンを出す（4択の問題のみ）。
//   送る内容（選択肢・誤答プール全体）はサーバーが持つ問題データから組み立てる。
const _reportedChoiceQs = new Set();
const _reportingChoiceQs = new Set(); // 送信中（ポーリングの再描画でボタンが戻っても二重送信しない）
function renderChoiceReportBtn(anchorEl, room) {
  const id = anchorEl.id + '-report';
  let btn = document.getElementById(id);
  const q = room.question || {};
  const show = room.state === 'reveal' && q.kind !== 'order' && Array.isArray(q.choices) && q.choices.length > 0;
  if (!show) { if (btn) btn.style.display = 'none'; return; }
  if (!btn) {
    btn = document.createElement('button');
    btn.id = id; btn.type = 'button'; btn.className = 'qz-report-btn';
    anchorEl.insertAdjacentElement('afterend', btn);
    btn.addEventListener('click', async () => {
      const qi = Number(btn.dataset.q);
      const key = roomCode + ':' + qi;
      if (_reportedChoiceQs.has(key) || _reportingChoiceQs.has(key)) return;
      const ok = await showAppConfirm({ title: 'この選択肢を報告しますか？', desc: '問題・答え・表示された選択肢・誤答プール全体が管理者に送られます。', okLabel: '報告する' });
      if (!ok) return;
      _reportingChoiceQs.add(key);
      btn.disabled = true;
      const data = await apiPost('quiz_report_choices', withAuth({ code: roomCode, q_index: qi }));
      _reportingChoiceQs.delete(key);
      if (data && data.ok) {
        _reportedChoiceQs.add(key);
        showAppAlert({ title: '報告しました', desc: 'ありがとうございます。管理者が確認します。' });
      } else {
        btn.disabled = false;
        showAppAlert({ title: '報告できませんでした', desc: data && data.error === 'not_reportable' ? '正解発表が終わったため、この問題はもう報告できません。' : '時間を置いてもう一度お試しください。' });
      }
      btn.textContent = _reportedChoiceQs.has(roomCode + ':' + Number(btn.dataset.q)) ? '報告済み' : 'この選択肢を報告';
    });
  }
  btn.dataset.q = String(room.current_q);
  const done = _reportedChoiceQs.has(roomCode + ':' + room.current_q);
  btn.style.display = '';
  btn.disabled = done || _reportingChoiceQs.has(roomCode + ':' + room.current_q);
  btn.textContent = done ? '報告済み' : 'この選択肢を報告';
}

function renderRevealExtra(el, room) {
  const revealed = room.state === 'reveal';
  const q = room.question || {};
  const ca = revealed ? (Number(q.img_counts?.a) || 0) : 0;
  const ce = revealed ? (Number(q.img_counts?.e) || 0) : 0;
  const expl = revealed && typeof q.explanation === 'string' ? q.explanation : '';
  const sig = revealed ? `${roomCode}:${room.current_q}:${ca}:${ce}:${expl}` : '';
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  el.replaceChildren();
  if (!revealed || (!ca && !ce && !expl)) { el.style.display = 'none'; return; }
  el.style.display = '';
  const addImages = (label, kind, count) => {
    if (!count) return;
    const box = document.createElement('div');
    box.className = 'qz-extra-images';
    el.append(orderSmallLabel(label), box);
    renderQuizImages(box, room.current_q, kind, count);
  };
  addImages('解答の画像', 'a', ca);
  if (expl) {
    const p = document.createElement('p');
    p.className = 'qz-extra-text';
    p.textContent = expl;
    el.append(orderSmallLabel('解説'), p);
  }
  addImages('解説の画像', 'e', ce);
}

// ============================================================
//  ホスト操作
// ============================================================
async function hostStart() {
  const btn = document.getElementById('hl-start-btn');
  setBtnBusy(btn, true, '開始中…');
  const data = await apiPost('quiz_start', withAuth({ code: roomCode }));
  if (!data.ok) { setBtnBusy(btn, false); showAppAlert({ title: 'エラー', desc: quizErrorText(data.error) }); return; }
  applyServerNow(data);
  renderRoom(data.room);
  setBtnBusy(btn, false);
}
async function confirmQuitHost() {
  if (quitting) return;
  const ok = await showConfirm({
    title: 'クイズを終了しますか？',
    desc: '進行中のクイズを終了し、ホームに戻ります。参加者にはそこまでの結果が表示されます。',
    okLabel: '終了する',
  });
  if (!ok) return;
  quitting = true;
  await apiPost('quiz_end', withAuth({ code: roomCode }));
  quitting = false;
  stopPolling();
  backToHomeFromResult();
}
async function confirmQuitPlayer() {
  if (quitting) return;
  const ok = await showConfirm({
    title: 'クイズから退出しますか？',
    desc: 'これまでの得点は保存されません。',
    okLabel: '退出する',
  });
  if (!ok) return;
  quitting = true;
  await apiPost('quiz_leave', withAuth({ code: roomCode }));
  quitting = false;
  stopPolling();
  backToHomeFromResult();
}

// ============================================================
//  結果発表
// ============================================================
// ★ 追加：結果発表のあとの「次へ」で出す振り返り画面（正答率・間違えた問題・合っていた問題）
let lastReview = null;
function showReviewScreen() {
  const rv = lastReview;
  if (!rv) { backToHomeFromResult(); return; }
  const pct = rv.total ? Math.round(rv.correct_count / rv.total * 100) : 0;
  document.getElementById('review-summary').innerHTML = `
    <div class="qz-review-pct">${pct}%</div>
    <div class="qz-review-sub">正答率（${rv.total}問中 ${rv.correct_count}問正解）</div>`;
  const row = it => `
    <div class="qz-review-item ${it.correct === true ? 'ok' : it.correct === false ? 'ng' : 'none'}">
      <div class="qz-review-q"><span class="qz-review-no">第${it.index + 1}問</span>${it.question ? escapeHtml(it.question) : '（画像の問題）'}</div>
      <div class="qz-review-a">正解：${escapeHtml(it.correct_text)}</div>
      ${it.correct === true ? '' : `<div class="qz-review-a you">あなたの答え：${it.your_text ? escapeHtml(it.your_text) : '（未回答）'}</div>`}
      ${it.explanation ? `<div class="qz-review-exp">${escapeHtml(it.explanation)}</div>` : ''}
      <div class="qz-review-more">タップでカード全体を見る</div>
    </div>`;
  reviewOrdered = [...rv.items.filter(i => i.correct === false), ...rv.items.filter(i => i.correct === null), ...rv.items.filter(i => i.correct === true)];
  const sec = (title, list) => list.length ? `<h3 class="qz-review-h">${title}（${list.length}）</h3>${list.map(row).join('')}` : '';
  document.getElementById('review-list').innerHTML =
    sec('間違えた問題', rv.items.filter(i => i.correct === false)) +
    sec('未回答の問題', rv.items.filter(i => i.correct === null)) +
    sec('合っていた問題', rv.items.filter(i => i.correct === true));
  document.querySelectorAll('#review-list .qz-review-item').forEach((el, n) => {
    // 描画順は filter 3つの連結なので、同じ順に並べ直した配列から引く
    el.addEventListener('click', () => openReviewCard(reviewOrdered[n]));
  });
  showScreenQ('review');
}
// ★ 振り返りの1問をタップ → カード全体（問題・画像・選択肢・正解・自分の答え・解説・解答/解説の画像）を表示
let reviewOrdered = [];
function openReviewCard(it) {
  if (!it || document.getElementById('qz-review-card')) return;
  const ov = document.createElement('div');
  ov.id = 'qz-review-card'; ov.className = 'qz-review-card-ov';
  const box = document.createElement('div'); box.className = 'qz-review-card';
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'qz-img-zoom-close'; x.setAttribute('aria-label', '閉じる'); x.textContent = '✕';
  x.addEventListener('click', () => ov.remove());
  const add = (label, node) => { if (label) box.append(orderSmallLabel(label)); box.append(node); };
  const txt = (s, cls) => { const p = document.createElement('p'); p.className = cls || 'qz-extra-text'; p.textContent = s; return p; };
  const imgs = (kind, n) => {
    if (!n) return;
    const b = document.createElement('div'); b.className = 'qz-extra-images'; box.append(b);
    renderQuizImages(b, it.index, kind, n);
  };
  const no = document.createElement('div'); no.className = 'qz-review-no'; no.textContent = '第' + (it.index + 1) + '問'; box.append(no);
  if (it.question) add('問題', txt(it.question));
  imgs('q', it.img_counts?.q || 0);
  if (Array.isArray(it.choices) && it.choices.length) {
    const ul = document.createElement('div'); ul.className = 'qz-review-choices';
    it.choices.forEach((c, i) => {
      const d = document.createElement('div');
      d.className = 'qz-review-choice' + (i === it.correct_index ? ' is-correct' : '') + (i === it.your_index ? ' is-yours' : '');
      d.textContent = c + (i === it.correct_index ? '　✓ 正解' : '') + (i === it.your_index ? '　← あなたの答え' : '');
      ul.append(d);
    });
    add('選択肢', ul);
  } else {
    add('正解', txt(it.correct_text || ''));
    if (it.correct !== true) add('あなたの答え', txt(it.your_text || '（未回答）'));
  }
  imgs('a', it.img_counts?.a || 0);
  if (it.explanation) add('解説', txt(it.explanation));
  imgs('e', it.img_counts?.e || 0);
  ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
  ov.append(box, x);
  document.body.appendChild(ov);
}

function renderResult(room) {
  stopPolling();
  lastReview = room.review || lastReview;
  // 振り返り画面を見ている最中に、遅れて届いた応答で結果画面へ戻さない
  if (document.getElementById('screen-review')?.classList.contains('active')) return;
  // 同じ結果を再描画すると表彰台の演出が最初からやり直しになるので、描画済みなら何もしない
  document.getElementById('result-next-btn').style.display = lastReview ? '' : 'none';
  document.getElementById('result-home-btn').style.display = lastReview ? 'none' : '';
  if (window.__resultShownFor === roomCode && document.getElementById('screen-result')?.classList.contains('active')) return;
  window.__resultShownFor = roomCode;
  showScreenQ('result');
  // ★ 修正：room.players はサーバー側で既にスコア降順（同点は回答時間合計が
  //   短い方が上）に並べ済みなので、ここで再ソートしない（以前はスコアだけで
  //   再ソートしていたため、サーバー側のタイブレークが反映されず崩れていた）。
  const sorted = room.players;
  const ranked = sorted.filter(p => p.calibration_progress == null);
  const podiumOrder = [ranked[1], ranked[0], ranked[2]]; // 2位・1位・3位の順で表示（真ん中が1位）
  // ★ 修正：以前は金・銀・銅の3つが同じ形のアイコンを色だけ変えて表示していたため、
  //   色の差が分かりにくく「全部1位に見える」という指摘があった。線画から塗りつぶしに変え、
  //   色そのものもよりはっきり離す（銀は明度を落とし、銅は彩度を上げる）ことで見分けやすくした。
  // ★ 追加のバグ修正：その際、メダル中央の数字部分（当時は簡易的な縦棒1本）を
  //   3つとも同じpath（"1"に見える棒）のままコピーしてしまっており、2位・3位の
  //   メダルにも常に「1」が表示されていた（「順位が2位3位でもメダルの数字が
  //   1になってる」との指摘で発覚）。数字は実際のSVG<text>で描画し、rankごとに
  //   正しい値（2位なら"2"、3位なら"3"）を出すよう修正。
  function medalSvg(color, rank) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="${color}" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-3px;flex-shrink:0" aria-hidden="true"><path d="M9 9.6 6.3 3.2h3.1L12 8.4"/><path d="M15 9.6 17.7 3.2h-3.1L12 8.4"/><circle cx="12" cy="15" r="5.8"/><text x="12" y="17.6" text-anchor="middle" font-size="7" font-weight="800" fill="#fff" font-family="sans-serif">${rank}</text></svg>`;
  }
  const medalMap = [medalSvg('#94a3b8', 2), medalSvg('#f5b400', 1), medalSvg('#c2703d', 3)];
  const podiumClass = ['qz-podium-2', 'qz-podium-1', 'qz-podium-3'];
  document.getElementById('result-podium').innerHTML = podiumOrder.map((p, i) => {
    if (!p) return `<div class="qz-podium-col ${podiumClass[i]}"></div>`;
    return `
      <div class="qz-podium-col ${podiumClass[i]}">
        <div class="qz-podium-name">${escapeHtml(p.nickname)}</div>${guestTag(p)}
        <div class="qz-podium-score" data-n="${Number(p.score) || 0}" data-unit="${escapeHtml(p.score_unit || '点')}">${p.score}${escapeHtml(p.score_unit || '点')}</div>
        <div class="qz-podium-bar"><span class="qz-podium-medal">${medalMap[i]}</span></div>
      </div>`;
  }).join('');
  // ★ 追加：自分の行を一目で分かるようにハイライトする
  document.getElementById('result-list').innerHTML = sorted.map((p, i) => `
    <div class="qz-lb-row${p.id === STUDENT.id ? ' qz-lb-row-me' : ''}">
      <span class="qz-lb-rank">${p.calibration_progress == null ? i + 1 : '—'}</span>
      <span class="qz-avatar" style="background:${escapeHtml(p.color)};color:${escapeHtml(p.text_color)}">${escapeHtml((p.nickname || '').slice(0, 2).toUpperCase())}</span>
      <span class="qz-lb-name">${escapeHtml(p.nickname)}</span>${guestTag(p)}
      ${p.time_sec != null ? `<span class="qz-lb-time">${Number(p.time_sec).toFixed(1)}${escapeHtml(p.time_unit || '秒')}</span>` : ''}
      <span class="qz-lb-score"${p.calibration_progress == null ? ` data-n="${Number(p.score) || 0}" data-unit="${escapeHtml(p.score_unit || '点')}"` : ''}>${escapeHtml(quizScoreText(p))}</span>
    </div>`).join('');
  if (window.QzFx) {
    QzFx.countUp(document.getElementById('screen-result'));
    QzFx.onResult(String(roomCode));
  }
}

initQuizApp();

// ★ ここまでエラーなく実行できた＝JSが生きている合図として、<body>先頭の
//   「読み込み中…」代替表示（js-fail-fallback、Icons.js参照）を消す。
hideLoadingFallback();
