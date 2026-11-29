/*@ver*/(window.__jsVer=window.__jsVer||{})["Common.js"]="ff84559539";/*@end*/// ============================================================
//  Common.js — 複数ページで同一だった共通関数（ログインセッション・ドロワー等）
//  ★ 関数宣言のみ。SESSION_KEY / LOGIN_PATH / prefetchOtherPages は
//    各ページのJS側で定義されたものを呼び出し時に参照する。
//    const/let の新規宣言は、各ページと名前が衝突するのでここには置かないこと。
//    ページ固有の版（StudyLog.js・TanCheck.js の openDrawer 等、Cardmaker.js・
//    StudyLog.js・TanCheck.js の renderDrawerAccount）は各ページに残してある。
// ============================================================
function getLoginSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
}

async function digestMessage(message) {
  const msgUint8 = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

function openDrawer() {
  document.getElementById('drawer').classList.add('open');
  document.getElementById('drawer-overlay').classList.add('open');
  prefetchOtherPages(); // ★ 追加：メニューを開いた瞬間に他ページを裏で先読み
}

function closeDrawer() {
  document.getElementById('drawer').classList.remove('open');
  document.getElementById('drawer-overlay').classList.remove('open');
}

function requireLoginOrRedirect() {
  const s = getLoginSession();
  if (!s || !s.session_token) {
    sessionStorage.setItem('post_login_redirect', location.href);
    location.href = LOGIN_PATH;
    return null;
  }
  return s;
}

function renderDrawerAccount() {
  const el = document.getElementById('drawer-account');
  if (!el) return;
  el.innerHTML = '';
  el.classList.remove('is-open');
  const s = getLoginSession();
  if (!(s && s.session_token && s.nickname)) {
    const link = document.createElement('a');
    link.className = 'drawer-account-login-link';
    link.href = LOGIN_PATH;
    link.textContent = 'ログインしていません';
    el.appendChild(link);
    return;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'drawer-account-btn';

  const avatar = document.createElement('span');
  avatar.className = 'drawer-account-avatar';
  avatar.textContent = s.nickname.slice(0, 2).toUpperCase();
  if (s.color) avatar.style.background = s.color;
  if (s.text_color) avatar.style.color = s.text_color;
  btn.appendChild(avatar);

  const names = document.createElement('span');
  names.className = 'drawer-account-names';
  const nameEl = document.createElement('span');
  nameEl.className = 'drawer-account-name';
  nameEl.textContent = s.nickname;
  names.appendChild(nameEl);
  if (s.student_id) {
    const idEl = document.createElement('span');
    idEl.className = 'drawer-account-id';
    idEl.textContent = s.student_id;
    names.appendChild(idEl);
  }
  btn.appendChild(names);

  const chevron = document.createElement('span');
  chevron.className = 'drawer-account-chevron';
  chevron.textContent = '›';
  btn.appendChild(chevron);

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    el.classList.toggle('is-open');
  });

  const menu = document.createElement('div');
  menu.className = 'drawer-account-menu';

  // ★ アカウント設定（Discord連携・パスワード変更）は勉強ログページに
  //   実装があるので、そちらを開く（?openAccount=1 を見て自動でモーダルを開く）。
  const settingsLink = document.createElement('a');
  settingsLink.className = 'drawer-account-menu-item';
  settingsLink.href = '/StudyLog.html?openAccount=1';
  settingsLink.innerHTML = Icons.html('settings', {size:16}) + ' アカウント設定（Discord連携・パスワード変更）';
  menu.appendChild(settingsLink);

  // ★ 複数サーバー対応：別のDiscordサーバーへ切り替える（ログアウトしてから
  //   再度ログインしてもらう＝どのサーバーへ行くかはログイン時にサーバー側が
  //   自動判定する。Login.js参照）。
  // ★ 最終ログイン時（current_guild.multi_guild）にBot導入済みの複数サーバーへ
  //   参加していた人にだけ表示する（単一サーバーの人には出さない）。
  var isMultiGuild = false;
  try { isMultiGuild = !!JSON.parse(localStorage.getItem('current_guild')).multi_guild; } catch (e) {}
  if (isMultiGuild) {
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'drawer-account-menu-item';
    switchBtn.innerHTML = Icons.html('refresh', {size:16}) + ' サーバーを切り替える';
    switchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('current_guild');
      location.href = LOGIN_PATH;
    });
    menu.appendChild(switchBtn);
  }

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.className = 'drawer-account-menu-item is-danger';
  logoutBtn.innerHTML = Icons.html('logout', {size:16}) + ' ログアウト';
  logoutBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const ok = await showAppConfirm({ title: 'ログアウトしますか？', okLabel: 'ログアウト', danger: true });
    if (!ok) return;
    localStorage.removeItem(SESSION_KEY);
    location.href = LOGIN_PATH;
  });
  menu.appendChild(logoutBtn);

  el.appendChild(btn);
  el.appendChild(menu);
}

// ============================================================
//  エラーの自動通知（管理者へ）— 2026/11/08 追加
//  ─────────────────────────────────────────────
//  サーバーに届かなかった通信失敗・JSONでない応答を検知したら、
//  /api/report_error へ「どのページの・どのAPIが・どのエラーコードで」失敗したかと、
//  直近のJSエラー・直近の失敗履歴を送る。サーバー側が連番を振って保存し、
//  管理者のDiscord DMへ通知する（同じ失敗の連打は同一番号にまとめられる）。
//  ・session_token／Cookie／入力内容は送らない（Authorizationヘッダは「誰か」を
//    サーバーが引くためだけに付け、保存はされない）。
//  ・この関数自体の失敗は握りつぶす（報告のせいで画面が壊れてはいけない）。
//  ・関数宣言／var のみ（各ページの const と名前が衝突しないように）。
// ============================================================
var __rptSeen = {};
var __rptRecent = [];
var __rptFirstJsErr = '';
window.addEventListener('error', function (e) {
  if (__rptFirstJsErr) return;
  // ★ Cloudflareが自動で差し込む解析ビーコン等の読込失敗（広告ブロッカー・回線不調で起きる）は
  //   サイトの不具合ではなく、本当の原因の手がかりを隠してしまうため記録しない
  if (e.target && e.target.src && /cloudflareinsights\.com/.test(e.target.src)) return;
  var t = (e.target && e.target.src) ? ('読込失敗: ' + e.target.src)
        : ((e.message || '') + ' @' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0));
  __rptFirstJsErr = t.slice(0, 200);
}, true);

function reportApiError(path, errorCode, status, extra) {
  try {
    var p = String(path || '').replace(/^\/+/, '').split('?')[0];
    if (!p || p === 'report_error' || errorCode === 'not_logged_in') return;
    // ★ CardMakerのプレイ時間計測は、画面が隠れている間にサーバーが確定する(no_session)／別画面に置き換えられる(superseded)のが正常動作で、
    //   クライアントが自動で始め直す／止まるため、不具合として通知しない
    if (/^card_play_/.test(p) && (errorCode === 'no_session' || errorCode === 'superseded')) return;
    __rptRecent.push(p + ':' + errorCode);
    if (__rptRecent.length > 5) __rptRecent.shift();
    var key = p + '|' + errorCode;
    if (__rptSeen[key]) return;            // 同じページ表示中の同じ失敗は1回だけ
    __rptSeen[key] = 1;
    var gid = null;
    try { gid = (typeof GUILD_ID !== 'undefined') ? GUILD_ID : null; } catch (e) {}
    if (!gid) return;
    var headers = { 'Content-Type': 'application/json' };
    var s = null;
    try { s = getLoginSession(); } catch (e) {}
    if (s && s.session_token) headers['Authorization'] = 'Bearer ' + s.session_token;
    var diag = [];
    if (__rptFirstJsErr) diag.push('最初のJSエラー: ' + __rptFirstJsErr);
    if (extra) diag.push(String(extra).slice(0, 200));
    diag.push('直近の失敗: ' + __rptRecent.join(', '));
    fetch('/api/report_error', {
      method: 'POST', headers: headers, keepalive: true,
      body: JSON.stringify({
        guild_id: gid,
        page: (location.pathname || '/').slice(0, 40),
        api: p, error: String(errorCode || 'unknown'), status: status || 0,
        diag: diag.join(' / ').slice(0, 900),
      }),
    }).catch(function () {});
  } catch (e) { /* 報告の失敗は無視 */ }
}

// ============================================================
//  更新チェックの共通化（SSE＋保険のポーリング）— 2026/11/14 追加
//  ─────────────────────────────────────────────
//  以前は各ページがそれぞれ「SSE接続を張る＋10秒ごとに全データを取り直して
//  ハッシュを比べる」を持っていた。SSEが正常につながっていれば変更は即座に
//  届くので、10秒ごとの取り直しはほぼ全部が無駄な通信になっていた
//  （タブを開きっぱなしにするだけで1日数万回。裏に回したタブでも動き続ける）。
//  ここにまとめ、次のように動かす。
//  ・SSEの合図が来たらすぐチェックする（今まで通り）。
//  ・保険のポーリングは、SSEがつながっている間は60秒に1回、切れている間は10秒に1回。
//  ・タブが見えていない間は取得しない。見える状態に戻った瞬間に1回チェックする。
//  ・チェックの実行中に次の合図が来ても重ねて走らせず、終わってからもう1回だけ行う
//    （クイズ中など合図が連続する場面で、同じ取得が何本も並行するのを防ぐ）。
//  ・SSE接続は1ページにつき1本を共有する（QuizRoomNotify.js も同じ接続を使う）。
//  ・関数宣言／var のみ（各ページの const と名前が衝突しないように）。
// ============================================================
var __liveEs = {};
function liveEventSource(guildId) {
  var key = String(guildId);
  if (!__liveEs[key]) {
    try { __liveEs[key] = new EventSource('https://chiro-ubuntuserver.tail1130ba.ts.net/events?guild_id=' + encodeURIComponent(key)); }
    catch (e) { return null; }          // EventSource非対応でもポーリングだけで動く
  }
  return __liveEs[key];
}

function startLiveUpdates(checkFn, opts) {
  opts = opts || {};
  var running = false, again = false, missed = false, lastRun = 0, runId = 0;
  function run() {
    if (document.hidden && lastRun !== 0) { missed = true; return; }  // 最初の1回（比較の基準を取る回）だけは非表示でも行う
    // 実行中なら重ねない。ただし30秒たっても返ってこない（通信が固まった）場合は見切って次を始める
    if (running && Date.now() - lastRun < 30000) { again = true; return; }
    running = true;
    lastRun = Date.now();
    var id = ++runId;
    Promise.resolve().then(checkFn).catch(function () {}).then(function () {
      if (id !== runId) return;         // 見切られた古い実行の後始末はしない
      running = false;
      if (again) { again = false; run(); }
    });
  }
  var es = liveEventSource(GUILD_ID);
  if (es) es.addEventListener('message', run);
  setInterval(function () {
    var sseOpen = !!es && es.readyState === 1;
    if (!sseOpen || Date.now() - lastRun >= 60000) run();
  }, 10000);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    // 戻ってきた時：見えない間に合図を取りこぼした／しばらくチェックしていない場合だけ行う
    if (opts.refreshOnVisible !== false && (missed || Date.now() - lastRun >= 10000)) run();
    missed = false;
  });
}
