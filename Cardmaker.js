/*@ver*/(window.__jsVer=window.__jsVer||{})["Cardmaker.js"]="745ac58d31";/*@end*/// ============================================================
//  Cardmaker.js — CardMaker専用スクリプト
//  Cardmaker.html から読み込む
// ============================================================

const API_BASE = "https://chiro-ubuntuserver.tail1130ba.ts.net/";
// ★ 複数サーバー対応：以前は固定値だったが、ログイン（またはサーバーコード）で
//   この端末に覚えさせたサーバーをlocalStorageの"current_guild"から読む形にした
//   （Login.js参照）。まだ一度もサーバーが分かっていない端末はLogin.htmlへ誘導する。
const GUILD_ID = (function () {
  try {
    const g = JSON.parse(localStorage.getItem('current_guild'));
    return g && g.guild_id ? String(g.guild_id) : null;
  } catch (e) { return null; }
})();
if (!GUILD_ID) {
  try { sessionStorage.setItem('post_login_redirect', location.href); } catch (e) {}
  location.replace('/Login.html');
}

// ★ /nameコマンドでサーバーごとに設定された表示名（無ければ"学生勉強会web"）を、
//   ドロワーロゴに反映する。.app-nameはSVGアイコン+末尾テキストの構造なので、
//   末尾のテキストノードだけ書き換える。
(function () {
  try {
    const g = JSON.parse(localStorage.getItem('current_guild'));
    const name = (g && g.guild_name) ? g.guild_name : '学生勉強会web';
    document.querySelectorAll('.app-name').forEach(el => {
      for (let i = el.childNodes.length - 1; i >= 0; i--) {
        if (el.childNodes[i].nodeType === Node.TEXT_NODE) {
          el.childNodes[i].textContent = ' ' + name;
          return;
        }
      }
      el.appendChild(document.createTextNode(' ' + name));
    });
  } catch (e) {}
})();
const LOGIN_PATH = '/Login.html'; // ★ ログインページのパス（Login.jsのREDIRECT_PATHと同じ基準）

// ── ログインセッション（Login.js と共通） ──────
const SESSION_KEY = 'sl_session';

// ★ StudyLog.jsと同様、開いた瞬間に未ログイン（またはsession_tokenの無い
//   パスワード未対応の古い形式のセッション）ならログイン画面へ誘導する。
//   ログイン後にこの画面へ戻ってこられるよう、遷移先をsessionStorageに記憶しておく
//  （Login.js側の getRedirectTarget() が post_login_redirect を見て使う）。
(function() {
  var s = getLoginSession();
  if (!s || !s.session_token) {
    sessionStorage.setItem('post_login_redirect', location.href);
    location.replace(LOGIN_PATH);
  }
})();

// ── ヘッダーのアカウント情報表示 ──────────────
// StudyLog.jsのapplySession()と同じ考え方。ログイン時にLogin.jsが保存した
// nickname / color / text_color をそのまま使う（新たに問い合わせない）。
const STUDENT = (function() {
  var s = getLoginSession() || {};
  return {
    id:        s.student_id,
    nickname:  s.nickname,
    color:     s.color,
    textColor: s.text_color,
  };
})();

// ★ 追加：ドロワー下部に「だれとしてログインしているか」を表示する（2026/08/19）
//   StudyLog.jsのヘッダーアバターと同じ見た目（色付き丸アバター＋ニックネーム）。
//   タップでミニメニュー（アカウント設定／ログアウト）を開閉する。
function renderDrawerAccount() {
  const el = document.getElementById('drawer-account');
  if (!el) return;
  el.innerHTML = '';
  el.classList.remove('is-open');
  if (!STUDENT.nickname) {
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
  avatar.textContent = STUDENT.nickname.slice(0, 2).toUpperCase();
  if (STUDENT.color) avatar.style.background = STUDENT.color;
  if (STUDENT.textColor) avatar.style.color = STUDENT.textColor;
  btn.appendChild(avatar);

  const names = document.createElement('span');
  names.className = 'drawer-account-names';
  const nameEl = document.createElement('span');
  nameEl.className = 'drawer-account-name';
  nameEl.textContent = STUDENT.nickname;
  names.appendChild(nameEl);
  if (STUDENT.id) {
    const idEl = document.createElement('span');
    idEl.className = 'drawer-account-id';
    idEl.textContent = STUDENT.id;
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

  const migratePrivate = document.createElement('button');
  migratePrivate.type = 'button';
  migratePrivate.id = 'private-vault-migrate';
  migratePrivate.className = 'drawer-account-menu-item';
  migratePrivate.style.display = 'none';
  migratePrivate.textContent = '以前の非公開デッキを移行';
  migratePrivate.addEventListener('click', async () => {
    closeDrawer();
    if (await unlockPrivateVaultFromEditor()) await reportPrivateRetry();
  });
  menu.appendChild(migratePrivate);

  // ★ 追加：パスフレーズを忘れた場合に、以前の暗号化デッキを破棄して非公開デッキを使えるようにする
  const discardPrivate = document.createElement('button');
  discardPrivate.type = 'button';
  discardPrivate.id = 'private-vault-discard';
  discardPrivate.className = 'drawer-account-menu-item';
  discardPrivate.style.display = migratePrivate.style.display;
  discardPrivate.textContent = '以前の暗号化デッキを破棄';
  discardPrivate.addEventListener('click', async () => {
    closeDrawer();
    const ok = await showCmConfirm({
      title: '以前の暗号化デッキを破棄しますか？',
      desc: 'パスフレーズで保護されていた以前の非公開デッキは、二度と復元できなくなります。',
      okLabel: '破棄する', okStyle: 'danger',
    });
    if (!ok || !privateVault.remote?.ciphertext) return;
    try {
      // 別タブ・別端末で既に移行/破棄されていることがあるため、最新の状態を取り直してから破棄する
      privateVault.remote = null; privateVault.loading = null; privateVault.conflict = false;
      await loadPrivateDecks();
      if (!privateVault.ready && !privateVault.remote) {
        await showCmAlert({ title: '読み込めませんでした', desc: '通信状態を確認して、もう一度お試しください。' });
        return;
      }
      if (!privateVault.remote?.ciphertext) { discardPrivate.style.display = 'none'; return; }
      await privateVaultRequest('PUT', { revision: privateVault.remote.revision, decks: [], migrate_encrypted: true });
      privateVault.remote = null; privateVault.loading = null;
      await loadPrivateDecks();
      discardPrivate.style.display = 'none';
    } catch (e) {
      privateVault.conflict = false;
      await showCmAlert({ title: '破棄できませんでした', desc: 'もう一度お試しください。' });
    }
  });
  menu.appendChild(discardPrivate);

  const retryPrivate = document.createElement('button');
  retryPrivate.type = 'button';
  retryPrivate.id = 'private-vault-retry';
  retryPrivate.className = 'drawer-account-menu-item';
  retryPrivate.style.display = 'none';
  retryPrivate.textContent = '非公開デッキの保存を再試行';
  retryPrivate.addEventListener('click', () => {
    closeDrawer();
    void reportPrivateRetry();
  });
  menu.appendChild(retryPrivate);

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.className = 'drawer-account-menu-item is-danger';
  logoutBtn.innerHTML = Icons.html('logout', {size:16}) + ' ログアウト';
  logoutBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const ok = await showCmConfirm({ title: 'ログアウトしますか？', okLabel: 'ログアウト', okStyle: 'danger' });
    if (!ok) return;
    localStorage.removeItem(SESSION_KEY);
    location.href = LOGIN_PATH;
  });
  menu.appendChild(logoutBtn);

  el.appendChild(btn);
  el.appendChild(menu);
}
document.addEventListener('click', (e) => {
  const el = document.getElementById('drawer-account');
  if (el && !el.contains(e.target)) el.classList.remove('is-open');
});
renderDrawerAccount();

// ★ 単位チェッカーは1I勉強会（豊田高専情報工学科向けのデータ）専用機能のため、
//   他サーバーではドロワーに表示しない。
if (GUILD_ID !== "1509880344806162544") {
  document.querySelectorAll('a.drawer-item[href="/TanCheck.html"]').forEach(el => el.remove());
}

function applyAccountHeader() {
  var avatarEl   = document.getElementById("header-avatar");
  var nicknameEl = document.getElementById("header-nickname");
  var idEl       = document.getElementById("header-id");
  if (!STUDENT.nickname) return; // ★ 通常はここに来る前にログイン画面へ飛んでいるはずだが念のため

  if (avatarEl) {
    avatarEl.textContent      = STUDENT.nickname.slice(0, 2).toUpperCase();
    avatarEl.style.background = STUDENT.color;
    avatarEl.style.color      = STUDENT.textColor;
  }
  if (nicknameEl) nicknameEl.textContent = STUDENT.nickname;
  if (idEl)       idEl.textContent       = STUDENT.id;

  // ★ 追加：右上のアカウント表示（アバター/ニックネーム/学籍番号）は
  //   以前は見た目だけで押せなかった。StudyLog.jsのヘッダー
  //   （attachAccountClickHandlers）・ドロワー下部のアカウント表示
  //   （renderDrawerAccount）と同じ「タップでアカウント設定を開く」に
  //   揃える。CardMaker自体はアカウント設定モーダルを持たないため、
  //   ドロワーの「⚙️ アカウント設定」と同じ遷移先（StudyLog.js側が
  //   ?openAccount=1を見て自動でモーダルを開く）に飛ばす。
  //   ここから開けば、共有中のデッキ共有リンクの一覧・取り消しにもたどり着ける。
  var headerAccountEl = document.querySelector('.header-account');
  if (headerAccountEl && !headerAccountEl.dataset.clickBound) {
    headerAccountEl.dataset.clickBound = '1';
    headerAccountEl.style.cursor = 'pointer';
    headerAccountEl.title = 'タップしてアカウント設定を開く';
    headerAccountEl.addEventListener('click', function() {
      location.href = '/StudyLog.html?openAccount=1';
    });
  }
}
applyAccountHeader();

// ★ 複数サーバー対応：以前はローカル下書き・並び順キャッシュ等がguildを
//   問わない共通のlocalStorageキーだったため、同じ端末で別サーバーに
//   切り替えても同じ下書きデッキが見えてしまっていた（非公開のはずの
//   デッキが他サーバーにも出てくる不具合）。キーにGUILD_IDを含める形に
//   変更し、旧キーにデータが残っていれば（＝これまで1サーバーだけで
//   使っていた既存ユーザー）現在のguildへ一度だけ引き継ぐ。
function migrateGuildScopedLocalKey(oldKey, newKey) {
  // ★ 修正（不具合修正、2026/08/26）：location.replace('/Login.html')は同期実行中の
  //   スクリプトを即座には止めない（ブラウザが実際にページを離れるまでの間、
  //   このファイルの残りの行はそのまま最後まで実行され続ける）。そのため
  //   GUILD_IDがまだ分からない端末（current_guild未設定）では、この関数が
  //   "cardmaker_decks_v1_null" のような壊れたキーへ向けて移行処理を実行して
  //   しまい、しかも移行元の元データ（oldKey）を消してしまっていた。
  //   ログイン後に本当のGUILD_IDで再度この関数が呼ばれる頃には移行元が
  //   既に無く、下書きデッキ等のローカルデータが"_null"キーの下に迷子になり、
  //   二度と読み込まれなくなる（＝実質的なデータ消失）不具合があった。
  //   GUILD_IDが未確定の間は何もしない（元データにも触らない）ようにする。
  if (!GUILD_ID) return;
  try {
    if (localStorage.getItem(newKey) === null && localStorage.getItem(oldKey) !== null) {
      localStorage.setItem(newKey, localStorage.getItem(oldKey));
      localStorage.removeItem(oldKey);
    }
  } catch (e) {}
}

const STORE_KEY = `cardmaker_decks_v1_${GUILD_ID}`;
migrateGuildScopedLocalKey('cardmaker_decks_v1', STORE_KEY);
function readDeckCache() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { return []; } }
function loadDecks() {
  const cached = readDeckCache();
  return privateVault.ready ? [...privateVault.decks, ...cached.filter(d => d.filename)] : cached;
}

const privateVault = {
  ready: false, remote: null, loading: null, migrateEncrypted: false, decks: [], revision: 0, desired: '[]', saved: '[]',
  pending: null, saving: null, conflict: false, legacy: [],
};
const privateVaultContext = new TextEncoder().encode(JSON.stringify(['CardMaker', 1, GUILD_ID, String(STUDENT.id)]));
const privateVaultForm = document.getElementById('private-vault-form');
const privateVaultStatus = document.getElementById('private-vault-status');
const privateVaultRetry = document.getElementById('private-vault-retry');
const privateVaultMigrate = document.getElementById('private-vault-migrate');
const privateVaultDialog = document.getElementById('private-vault-dialog');

function unlockPrivateVaultFromEditor() {
  privateVaultStatus.textContent = '';
  privateVaultDialog.classList.add('open');
  privateVaultDialog.showModal();
  document.getElementById('private-vault-passphrase').focus();
  return new Promise(resolve => {
    privateVaultDialog.addEventListener('close', () => {
      privateVaultDialog.classList.remove('open');
      privateVaultForm.reset();
      resolve(privateVault.ready);
    }, { once: true });
  });
}

privateVaultDialog?.querySelector('.private-vault-cancel').addEventListener('click', () => privateVaultDialog.close());
privateVaultDialog?.addEventListener('cancel', event => {
  if (privateVaultForm.querySelector('[type="submit"]').disabled) event.preventDefault();
});

async function reportPrivateRetry() {
  if (await flushPrivateVault()) {
    showBanner('非公開デッキをサーバーに保存しました', '#dcfce7', '#166534', Icons.html('checkCircle', {size:15}));
  } else {
    await showCmAlert({ title: 'サーバーに保存できませんでした', desc: privateVaultStatus.textContent });
  }
}

async function privateVaultRequest(method, payload) {
  const session = getLoginSession();
  if (!session?.session_token || String(session.student_id) !== String(STUDENT.id)) {
    throw new Error('CardMakerを開き直してログインしてください。');
  }
  const headers = { Authorization: 'Bearer ' + session.session_token };
  if (payload) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}cardmaker_private_vault?guild_id=${encodeURIComponent(GUILD_ID)}`, {
    method, headers, body: payload && JSON.stringify(payload), cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json();
  if (res.status === 409) privateVault.conflict = true;
  if (!res.ok || !data.ok) throw new Error('vault request failed');
  return data;
}

async function derivePrivateVaultKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: Uint8Array.from(salt.match(/../g), byte => parseInt(byte, 16)),
      iterations: 600000, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

function flushPrivateVault() {
  if (!privateVault.ready || privateVault.conflict) return Promise.resolve(false);
  if (!privateVault.saving) {
    privateVault.saving = writePrivateVault().finally(() => { privateVault.saving = null; });
  }
  return privateVault.saving;
}

async function writePrivateVault() {
  const vault = privateVault;
  if (privateVaultRetry) privateVaultRetry.style.display = 'none';
  try {
    while (vault.pending || vault.desired !== vault.saved || vault.migrateEncrypted) {
      privateVaultStatus.textContent = '非公開デッキを保存中…';
      if (!vault.pending) {
        const snapshot = vault.desired;
        if (new TextEncoder().encode(snapshot).length > 30 * 1024 * 1024) throw new Error('size');
        vault.pending = { snapshot, payload: { revision: vault.revision, decks: JSON.parse(snapshot),
          migrate_encrypted: vault.migrateEncrypted } };
      }
      const response = await privateVaultRequest('PUT', vault.pending.payload);
      vault.revision = response.revision;
      vault.migrateEncrypted = false;
      vault.saved = vault.pending.snapshot;
      vault.pending = null;
    }
    if (vault.legacy.length) {
      const migrated = new Set(vault.legacy.map(d => JSON.stringify(d)));
      localStorage.setItem(STORE_KEY, JSON.stringify(readDeckCache()
        .filter(d => d.filename || !migrated.has(JSON.stringify(d)))));
      vault.legacy = [];
    }
    privateVaultStatus.textContent = '非公開デッキをサーバーに保存済み';
    return true;
  } catch (error) {
    privateVaultStatus.textContent = vault.conflict
      ? '別の端末またはタブで更新されました。この画面の変更は未保存です。必要なデッキをCSVで書き出してからページを開き直してください。'
      : error.message === 'size'
        ? '非公開デッキの保存容量を超えました。画像などを減らしてください。'
        : '非公開デッキをサーバーに保存できませんでした。';
    if (privateVaultRetry && !vault.conflict) privateVaultRetry.style.display = '';
    if (document.querySelector('.screen.active')?.id === 'screen-list') {
      showBanner(privateVaultStatus.textContent, '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    }
    return false;
  }
}

privateVaultForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('private-vault-passphrase');
  const button = privateVaultForm.querySelector('[type="submit"]');
  const passphrase = input.value;
  input.value = '';
  button.disabled = true;
  const cancel = privateVaultDialog.querySelector('.private-vault-cancel');
  if (cancel) cancel.disabled = true;
  privateVaultStatus.textContent = '確認中…';
  try {
    if (!globalThis.crypto?.subtle) throw new Error('このブラウザでは暗号化を利用できません。');
    const remote = privateVault.remote;
    if (!remote?.ciphertext) return;
    const key = await derivePrivateVaultKey(passphrase, remote.salt);
    let restored;
    try {
      const bytes = Uint8Array.from(atob(remote.ciphertext), c => c.charCodeAt(0));
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: privateVaultContext },
        key, bytes.subarray(12),
      );
      restored = JSON.parse(new TextDecoder().decode(decrypted));
    } catch {
      throw new Error('以前のパスフレーズを確認してください。');
    }
    acceptPrivateDecks(remote, restored, true);
    if (privateVaultDialog.open) privateVaultDialog.close();
  } catch (error) {
    privateVaultStatus.textContent = error.message;
  } finally {
    button.disabled = false;
    if (cancel) cancel.disabled = false;
  }
});

function acceptPrivateDecks(remote, restored, migrateEncrypted = false) {
  if (!Array.isArray(restored) || restored.some(d => !d || typeof d.id !== 'string'
    || d.filename || !Array.isArray(d.cards))) {
    throw new Error('非公開デッキの保存形式を読み込めませんでした。');
  }
  const legacy = readDeckCache().filter(d => !d.filename);
  const byId = new Map(restored.map(d => [d.id, d]));
  for (const draft of legacy) {
    if (!byId.has(draft.id)) byId.set(draft.id, draft);
    else if (JSON.stringify(byId.get(draft.id)) !== JSON.stringify(draft)) {
      const id = genId();
      byId.set(id, { ...draft, id, name: draft.name + '（この端末の下書き）' });
      if (privateVaultDialog.open && currentDeckId === draft.id) currentDeckId = id;
    }
  }
  const privateDecks = [...byId.values()];
  Object.assign(privateVault, { ready: true, saved: JSON.stringify(restored), revision: remote.revision, legacy, migrateEncrypted,
    decks: privateDecks, desired: JSON.stringify(privateDecks) });
  decks = loadDecks();
  if (privateVaultMigrate) privateVaultMigrate.style.display = 'none';
  { const _dp = document.getElementById('private-vault-discard'); if (_dp) _dp.style.display = 'none'; }
  if (document.querySelector('.screen.active')?.id === 'screen-list') renderDeckListUI();
  if (migrateEncrypted) void flushPrivateVault();
}

function loadPrivateDecks() {
  if (privateVault.ready || privateVault.remote?.ciphertext) return Promise.resolve();
  if (!privateVault.loading) {
    privateVault.loading = privateVaultRequest('GET').then(remote => {
      privateVault.remote = remote;
      if (remote.ciphertext) {
        if (privateVaultMigrate) privateVaultMigrate.style.display = '';
        const _dp = document.getElementById('private-vault-discard'); if (_dp) _dp.style.display = '';
        privateVaultStatus.textContent = '以前の暗号化デッキがあります';
        return;
      }
      acceptPrivateDecks(remote, remote.decks);
    }).catch(() => {
      privateVaultStatus.textContent = '非公開デッキを読み込めませんでした。もう一度お試しください。';
      showBanner(privateVaultStatus.textContent, '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    }).finally(() => { privateVault.loading = null; });
  }
  return privateVault.loading;
}

window.addEventListener('beforeunload', event => {
  const vault = privateVault;
  if (vault.ready && (vault.migrateEncrypted || vault.pending || vault.desired !== vault.saved)) {
    event.preventDefault();
    event.returnValue = '';
  }
});

async function requirePrivateVault() {
  await loadPrivateDecks();
  if (privateVault.ready && !privateVault.conflict) return true;
  if (privateVault.remote?.ciphertext && !privateVault.ready) return unlockPrivateVaultFromEditor();
  await showCmAlert({
    title: '非公開デッキのサーバー保存',
    desc: privateVaultStatus.textContent,
  });
  return false;
}
// ★ 修正：localStorage の容量（約5MB）を超えると setItem が例外を投げる。以前はここで
//   例外のまま落ちていたため、サーバーから取れた最新の一覧が保存されず、一覧を開き直すたびに
//   loadDecks() が「容量が溢れる前の古い一覧」を読み戻して、新しいデッキが出なくなっていた。
//   公開済みデッキのカード本体はサーバーから取り直せるので、溢れたら本体を外して保存し直す。
function saveDecks(d) {
  if (privateVault.ready) {
    privateVault.decks = d.filter(deck => !deck.filename);
    const snapshot = JSON.stringify(privateVault.decks);
    if (snapshot !== privateVault.desired) {
      privateVault.desired = snapshot;
      void flushPrivateVault();
    }
    d = [...readDeckCache().filter(deck => !deck.filename), ...d.filter(deck => deck.filename)];
  }
  try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); return true; } catch (e) {}
  try {
    let dirty; try { dirty = deckSyncDirty; } catch (e) { dirty = new Set(); } // 宣言より前に呼ばれても落ちないように
    const slim = d.map(x => (x.filename && !dirty.has(x.id) && x.id !== currentDeckId)
      ? { ...x, cards: [], cardsLoaded: false } : x);
    localStorage.setItem(STORE_KEY, JSON.stringify(slim));
    return true;
  } catch (e) { console.warn('[cardmaker] デッキ一覧をこの端末に保存できませんでした', e); }
  return false;
}
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

// ── フォルダ（最大10階層・みんなで共有） ──
// フォルダの本体はサーバー（GitHub上の folders.json）に保存され、全員で共有される。
// ローカルのキャッシュは「サーバーから取得できるまでの間、即座に表示するため」だけに使う。
const FOLDER_CACHE_KEY = `cardmaker_folders_cache_v1_${GUILD_ID}`;
migrateGuildScopedLocalKey('cardmaker_folders_cache_v1', FOLDER_CACHE_KEY);
function loadFoldersCache() { try { return (JSON.parse(localStorage.getItem(FOLDER_CACHE_KEY)) || []).map(f => ({ ...f, color: (typeof f.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(f.color)) ? f.color.toLowerCase() : null })); } catch { return []; } }
function saveFoldersCache(f) { try { localStorage.setItem(FOLDER_CACHE_KEY, JSON.stringify(f)); } catch (e) {} }
const MAX_FOLDER_DEPTH = 10;
// ★ フォルダの色（選択肢）。null = 標準（従来の黄色）。サーバー側も #rrggbb 形式のみ受け付ける。
const FOLDER_COLORS = ['#f5a623', '#ef4444', '#ec4899', '#8b5cf6', '#3b82f6', '#14b8a6', '#22c55e', '#64748b'];
function safeFolderColor(c) { return (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) ? c.toLowerCase() : null; }
function folderIconHtml(f, size) { return Icons.cmHtml('folder', { size, color: f.color || undefined }); }
function folderCardClass(f) { return f.color ? ' has-color' : ''; }
function folderCardStyle(f) { return f.color ? ` style="--fc:${f.color}"` : ''; } // 色は safeFolderColor 済み(#rrggbb)なので埋め込んで安全
let folderColorPicked = null;
function renderFolderColorPicker() {
  const box = document.getElementById('folder-color-picker');
  box.innerHTML = '';
  FOLDER_COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'folder-color-swatch' + ((folderColorPicked || FOLDER_COLORS[0]) === c ? ' selected' : '');
    b.style.background = c;
    b.setAttribute('aria-label', '色 ' + (i + 1));
    b.onclick = () => { folderColorPicked = (i === 0 ? null : c); renderFolderColorPicker(); };
    box.appendChild(b);
  });
}

// ★ 「クイズ過去問」フォルダ（クイズ由来の4択アーカイブ用・システムフォルダ）。
//   固定IDはbot.py側と同じ値。名前変更・削除・移動はできず、中身は
//   フォルダの中でなら自由に作成・移動・編集できるが、外へは出せない。
const QUIZ_ARCHIVE_FOLDER_ID = "quiz_archive_root";

let folders = loadFoldersCache(); // { id, name, parentId }
let currentFolderId = null; // null = ルート

// ── ★ 追加：クイズ用デッキ選択モード（Quiz.htmlの「デッキを選ぶ」から ?pick=quiz で来た場合） ──
//   通常のデッキ一覧をそのまま使い、デッキ／フォルダをタップすると選択のON/OFFになる。
//   フォルダを選ぶとその配下（サブフォルダ含む）の全デッキをまとめて選んだことになる。
let pickMode = null;               // null | 'quiz'
let pickReturnUrl = null;          // 決定・キャンセル時に戻る先
let pickedDeckIds = new Set();     // 個別に選んだデッキの id
let pickedFolderIds = new Set();   // 丸ごと選んだフォルダの id

// ── 一覧（ホーム画面）の並び順 ──────────────
//   フォルダ・公開済みデッキの並び順は、サーバー（GitHub上の list_order.json）に
//   保存され全員で共有される。folders.json と同じく「サーバーが正で、ローカルの
//   キャッシュは届くまでの間だけ即座に表示するために使う」という考え方。
//   ─ 一方、未公開（自分だけの下書き）デッキは他人からは見えないデータなので、
//     その並び順はサーバーへは送らず、この端末だけのローカル保存にとどめる。
const LIST_ORDER_KEY = `cardmaker_list_order_v1_${GUILD_ID}`;                 // この端末で最終的に表示する並び順（共有分＋自分の下書き分）
const SHARED_ORDER_CACHE_KEY = `cardmaker_shared_order_cache_v1_${GUILD_ID}`; // サーバーから取得した「みんなの並び順」のキャッシュ
migrateGuildScopedLocalKey('cardmaker_list_order_v1', LIST_ORDER_KEY);
migrateGuildScopedLocalKey('cardmaker_shared_order_cache_v1', SHARED_ORDER_CACHE_KEY);
function loadListOrderMap() { try { return JSON.parse(localStorage.getItem(LIST_ORDER_KEY)) || {}; } catch { return {}; } }
function saveListOrderMap(m) { try { localStorage.setItem(LIST_ORDER_KEY, JSON.stringify(m)); } catch (e) {} }
function loadSharedOrderCache() { try { return JSON.parse(localStorage.getItem(SHARED_ORDER_CACHE_KEY)) || {}; } catch { return {}; } }
function saveSharedOrderCache(m) { try { localStorage.setItem(SHARED_ORDER_CACHE_KEY, JSON.stringify(m)); } catch (e) {} }
function orderScopeKey(folderId) { return folderId || '__root__'; }

let sharedOrderCache = loadSharedOrderCache(); // { [scope]: [key, ...] } ← サーバーから取得したもの

// そのキーが「みんなで共有される項目（フォルダ／公開済みデッキ）」かどうか。
// 未公開デッキは data-key に "localdeck:" というプレフィックスを付けているので判別できる。
function isSharedOrderKey(key) {
  return key.startsWith('folder:') || key.startsWith('deck:');
}

// サーバー側の並び順（sharedOrder）を、この端末のローカル並び順（localOrder）に
// 「差し込む」形でマージする。
//   ・共有項目（フォルダ／公開済みデッキ）どうしの並びは、サーバー側を正として反映する
//     → 誰か他の人が並び替えても、ここでその結果を取り込める
//   ・自分だけの下書きデッキ（localdeck:）は、これまで通りこの端末での位置を保つ
//   ・localOrderにまだ無かった新しい共有項目は末尾に追加する
function mergeSharedOrderIntoLocal(localOrder, sharedOrder) {
  if (!sharedOrder || !sharedOrder.length) return localOrder || [];
  const base = localOrder || [];
  let si = 0;
  const result = base.map(k => {
    if (!isSharedOrderKey(k)) return k; // 自分だけの下書きはそのままの位置を保つ
    if (si < sharedOrder.length) return sharedOrder[si++];
    return k;
  });
  while (si < sharedOrder.length) result.push(sharedOrder[si++]); // 新しく増えた共有項目は末尾に
  return result;
}

function getSavedListOrder(folderId) {
  const scope = orderScopeKey(folderId);
  const map = loadListOrderMap();
  const local = map[scope] || null;
  const shared = sharedOrderCache[scope];
  if (shared && shared.length) {
    const merged = mergeSharedOrderIntoLocal(local, shared);
    map[scope] = merged; // 次回以降もすぐ使えるよう、マージ結果をこの端末にも保存しておく
    saveListOrderMap(map);
    return merged.length ? merged : null;
  }
  return local;
}
// この端末で確定した並び順（共有分＋下書き分）をまるごとローカルに保存する。
function saveListOrder(folderId, keys) {
  const map = loadListOrderMap();
  map[orderScopeKey(folderId)] = keys;
  saveListOrderMap(map);
}
// items: [{key, html}] の配列。保存済みの並び順があればそれを優先して並べ替え、
// まだ並び順に登場しない新しいフォルダ・デッキ（新規作成分など）は末尾に追加する。
function applySavedListOrder(items, folderId) {
  const saved = getSavedListOrder(folderId);
  if (!saved || !saved.length) return items;
  const byKey = new Map(items.map(it => [it.key, it]));
  const result = [];
  saved.forEach(k => { const it = byKey.get(k); if (it) { result.push(it); byKey.delete(k); } });
  items.forEach(it => { if (byKey.has(it.key)) result.push(it); });
  return result;
}
// ★ 長押しして並び替えた直後、そのままタップ扱いされてフォルダが開いてしまわないための
//   ガード。endDrag() 時にタイムスタンプを記録し、直後のクリックはopenFolder側で無視する。
let cmDragJustEndedAt = 0;
// ★ 追加：ホーム画面（フォルダ・デッキ一覧）を長押しドラッグで並び替え中かどうか。
//   ドラッグ中に renderDeckListUI() が呼ばれて #deck-grid の中身が丸ごと
//   作り直されると、掴んでいた要素が新しいDOMから浮いた状態になり、
//   その後の指の動きで古い要素が新しいgridに再挿入されて「同じ項目が
//   一時的に2つ表示される」不具合が起きるため、ドラッグ中は再描画を
//   スキップするためのガードに使う。
let cmListDragActive = false;

// ★ 修正（不具合修正、2026/08/26）：study_data側（fetchAndMergeStudyData／
//   pushStudyDataToServer）で見つかったのと同じ競合が、この「みんなの並び順」
//   にも存在した。pushSharedOrderToServerがサーバーへ届く前に、10秒おきの
//   checkOrderUpdate→fetchAndMergeOrderが割り込むと、まだ更新されていない
//   古い並び順でsharedOrderCacheを丸ごと上書きしてしまい、自分がドラッグで
//   決めた並びが一瞬で元に戻って見える（＝「わからないマークが消えて見える」
//   のと同じ原因・同じ直し方）。送信中のPromiseを覚えておき、
//   fetchAndMergeOrder側でそれらの完了を待ってから取得する。
let _pendingOrderPushes = [];

// ★ サーバーから「みんなの並び順」を取得してキャッシュに反映する
// ★ 取得・反映に一度でも成功したか。失敗したまま更新チェックの「初回はハッシュを控えるだけ」に
//   進むと、サーバー側が変わるまで古いキャッシュが表示され続けるため、false の間は必ず取り直す。
let orderSynced = false;
async function fetchAndMergeOrder() {
  if (_pendingOrderPushes.length) {
    await Promise.allSettled(_pendingOrderPushes);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const session = getLoginSession();
  const res = await fetch(`${API_BASE}list_order?guild_id=${GUILD_ID}`, {
    signal: controller.signal, cache: 'no-store',
    headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
  });
  clearTimeout(timer);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'list_order failed');
  // ★ 追加：通信中に新しい並び替えが始まっていたら、この応答は古いかもしれない
  //   ので上書きせずに諦める（fetchAndMergeStudyDataと同じ考え方）。
  if (_pendingOrderPushes.length) return false;
  sharedOrderCache = data.order || {};
  saveSharedOrderCache(sharedOrderCache);
  orderSynced = true;
  return true;
}

// ★ この端末でドラッグして決めた並び順のうち「みんなで共有される部分」だけを
//   サーバーへ反映する（自分だけの下書きデッキの並びは送らない）。
// ★ 追加（不具合修正、2026/08/26）：pushStudyDataToServerと同じ理由
//   （fetch()の完了順が発行順どおりとは限らない）で直列化する。
let _orderPushChain = Promise.resolve();

async function pushSharedOrderToServer(folderId, keys) {
  const waitForTurn = _orderPushChain.catch(() => {});
  let myTurnDone;
  _orderPushChain = new Promise(resolve => { myTurnDone = resolve; });
  await waitForTurn;
  const promise = _pushSharedOrderToServerImpl(folderId, keys);
  _pendingOrderPushes.push(promise);
  try {
    return await promise;
  } finally {
    _pendingOrderPushes = _pendingOrderPushes.filter(p => p !== promise);
    myTurnDone();
  }
}
async function _pushSharedOrderToServerImpl(folderId, keys) {
  const sharedKeys = keys.filter(isSharedOrderKey);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    // ★ 複数サーバー対応でsave_orderがログイン必須になったのに合わせ、
    //   他の変更系APIと同じくguild_id/session_tokenを送るようにした
    //   （以前は認証チェック自体が無く送っていなかった）。
    const res = await fetch(`${API_BASE}save_order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guild_id: GUILD_ID,
        session_token: getLoginSession()?.session_token,
        scope: orderScopeKey(folderId),
        keys: sharedKeys,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    if (data.ok) {
      sharedOrderCache[orderScopeKey(folderId)] = sharedKeys;
      saveSharedOrderCache(sharedOrderCache);
    }
    return !!data.ok;
  } catch (e) {
    return false;
  }
}

// ★ サーバーからフォルダ一覧を取得してキャッシュに反映する
let foldersSynced = false; // orderSynced と同じ理由
async function fetchAndMergeFolders() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  // ★ cache: 'no-store' を追加：Chromeなどが list_folders のレスポンスを
  //   ディスクキャッシュから返してしまい、他端末で作成したフォルダが
  //   即座に反映されない不具合を防ぐため、常にサーバーへ問い合わせる。
  const session = getLoginSession();
  const res = await fetch(`${API_BASE}list_folders?guild_id=${GUILD_ID}`, {
    signal: controller.signal, cache: 'no-store',
    headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
  });
  clearTimeout(timer);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'list_folders failed');
  folders = (data.folders || []).map(f => ({ id: f.id, name: f.name, parentId: f.parent_id ?? null, description: f.description || null, color: safeFolderColor(f.color) }));
  saveFoldersCache(folders);
  foldersSynced = true;
  return true;
}

function folderLevel(id) {
  let lvl = 0, cur = folders.find(f => f.id === id);
  while (cur) { lvl++; cur = folders.find(f => f.id === cur.parentId); }
  return lvl;
}
function folderChildren(parentId) {
  return folders.filter(f => f.parentId === parentId)
    .slice().sort((a,b) => a.name.localeCompare(b.name, 'ja'));
}
function folderDescendants(id) {
  const direct = folders.filter(f => f.parentId === id);
  let all = [...direct];
  direct.forEach(f => { all = all.concat(folderDescendants(f.id)); });
  return all;
}
function maxLevelInSubtree(id) {
  const desc = folderDescendants(id);
  return Math.max(folderLevel(id), ...desc.map(f => folderLevel(f.id)));
}
function canMoveFolderTo(folderId, newParentId) {
  if (folderId === newParentId) return false;
  // ★「クイズ過去問」フォルダ自身は移動できない（システムフォルダ）
  if (folderId === QUIZ_ARCHIVE_FOLDER_ID) return false;
  const descIds = folderDescendants(folderId).map(f => f.id);
  if (newParentId && descIds.includes(newParentId)) return false;
  const oldLevel = folderLevel(folderId);
  const newLevel = folderLevel(newParentId) + 1;
  const shift = newLevel - oldLevel;
  if ((maxLevelInSubtree(folderId) + shift) > MAX_FOLDER_DEPTH) return false;
  // ★「クイズ過去問」フォルダの中身は、その外へ移動できない
  if (isFolderInFolderScope(folderId, QUIZ_ARCHIVE_FOLDER_ID) && !isFolderInFolderScope(newParentId, QUIZ_ARCHIVE_FOLDER_ID)) {
    return false;
  }
  return true;
}
function countDecksRecursive(folderId) {
  const direct = decks.filter(d => (d.folderId || null) === folderId).length;
  const subCount = folderChildren(folderId).reduce((sum, f) => sum + countDecksRecursive(f.id), 0);
  return direct + subCount;
}
// フォルダ配下（サブフォルダ含む）の合計カード数
function countCardsRecursive(folderId) {
  const direct = decks
    .filter(d => (d.folderId || null) === folderId)
    .reduce((sum, d) => sum + (d.filename ? (d.count ?? d.cards.length) : d.cards.length), 0);
  const subCount = folderChildren(folderId).reduce((sum, f) => sum + countCardsRecursive(f.id), 0);
  return direct + subCount;
}
// フォルダ配下（サブフォルダ含む）の「わからない」カード数の合計
// ※ カード本体が未読み込み（cardsLoaded === false）のデッキは
//    unsureセットと突き合わせる術がないので、そのデッキ分は数えない
//    （一覧を開いたときに一部のデッキがまだ未読み込みでも壊れないようにするため）
function countUnsureRecursive(folderId) {
  return collectDecksInFolder(folderId).reduce((sum, d) => {
    // ★ 未読み込みデッキは「わからない」記録の件数で暫定表示（読み込み後に正確な値へ置き換わる）
    if (d.cardsLoaded === false) return sum + Math.min(getUnsureSet(d.id).size, d.count ?? Infinity);
    const unsure = getUnsureSet(d.id);
    return sum + d.cards.filter(c => unsure.has(cardKey(c))).length;
  }, 0);
}

// フォルダ配下（サブフォルダ含む）の全デッキを集める
function collectDecksInFolder(folderId) {
  const direct = decks.filter(d => (d.folderId || null) === folderId);
  const subDecks = folderChildren(folderId).reduce((arr, f) => arr.concat(collectDecksInFolder(f.id)), []);
  return [...direct, ...subDecks];
}

// ★ 追加：あるデッキ／フォルダが、指定フォルダの範囲内（サブフォルダ含む）に含まれるかどうか
//   ・folderId が null の場合は「ホーム」＝アプリ全体なので、常に範囲内とみなす
function isDeckInFolderScope(deckId, folderId) {
  if (folderId === null) return true;
  return collectDecksInFolder(folderId).some(d => d.id === deckId);
}
function isFolderInFolderScope(fid, folderId) {
  if (folderId === null) return true;
  if (fid === folderId) return true;
  return folderDescendants(folderId).some(f => f.id === fid);
}

// ★ デッキ版の canMoveFolderTo。フォルダのような階層数制限はデッキには
//   存在しない。
//   ★ 以前は「クイズ過去問フォルダの中にあるデッキは、その外へ移動できない」
//   という制限があったが、2026/08/21にユーザーの要望で撤廃した（クイズ過去問
//   デッキも他のフォルダへ移動できる。代わりに「問題の編集はできない」という
//   別の制限を設けている。openDeckMenu/save_cards参照）。
//   ★ 2026/08/25追加：逆方向の制限を新設。「クイズ過去問」フォルダ（またはその
//   配下）には、みんなでクイズの結果から自動保存されたデッキ（quizArchive）
//   以外を入れられないようにする（サーバー側 save_cards にも同じ制限を追加済み。
//   ここでの制限はUI上で選ばせない／グレーアウトさせるためのもので、直接APIを
//   叩かれた場合の最終防衛はサーバー側が担う）。
function canMoveDeckTo(deckId, targetFolderId) {
  if (isFolderInFolderScope(targetFolderId, QUIZ_ARCHIVE_FOLDER_ID)) {
    const d = decks.find(x => x.id === deckId);
    if (!d || !d.quizArchive) return false;
  }
  return true;
}

// ============================================================
//  ★ 追加：クイズ用デッキ選択モード（pickMode）
//  ─────────────────────────────────────────────
//  Quiz.html「クイズを作る」から「デッキを選ぶ」で ?pick=quiz 付きで開かれると、
//  通常のデッキ一覧の見た目のまま、デッキ／フォルダをタップして複数選択できる
//  ようになる。フォルダを選ぶと、そのフォルダ配下（サブフォルダ含む）の
//  全デッキをまとめて選んだことになる（renderDeckListUI 側の分岐で表示を切り替える）。
// ============================================================

// クイズの4択自動生成に使えるデッキかどうか（公開済み・作成中でない・カードが1枚以上ある）
function isDeckQuizPickable(d) {
  if (!d || !d.filename) return false; // 非公開（ローカル限定）デッキはサーバー側で読めないため対象外
  const isInProgress = d.notYetPublished !== false;
  if (isInProgress) return false;
  const questionCount = d.count ?? d.cards.length;
  return questionCount > 0;
}

// 指定フォルダの祖先（自分自身は含まない）に、選択済みのフォルダがあるかどうか。
// あれば「上位フォルダの選択に含まれて自動的に選ばれている」状態とみなす。
function pickFolderAncestorSelected(folderId) {
  let cur = folderId ? folders.find(f => f.id === folderId) : null;
  while (cur) {
    if (pickedFolderIds.has(cur.id)) return true;
    cur = cur.parentId ? folders.find(f => f.id === cur.parentId) : null;
  }
  return false;
}
function togglePickDeck(deckId, ev) {
  if (ev) ev.stopPropagation();
  const d = decks.find(x => x.id === deckId);
  if (!d || !isDeckQuizPickable(d)) return;
  if (pickFolderAncestorSelected(d.folderId || null)) return; // 上位フォルダ選択で自動的に含まれている
  if (pickedDeckIds.has(deckId)) pickedDeckIds.delete(deckId); else pickedDeckIds.add(deckId);
  renderDeckListUI();
}

function togglePickFolder(folderId, ev) {
  if (ev) ev.stopPropagation();
  const f = folders.find(x => x.id === folderId);
  if (!f) return;
  if (pickFolderAncestorSelected(f.parentId || null)) return; // 上位フォルダ選択で自動的に含まれている
  const hasEligibleDeck = collectDecksInFolder(folderId).some(isDeckQuizPickable);
  if (!hasEligibleDeck) return;
  if (pickedFolderIds.has(folderId)) {
    pickedFolderIds.delete(folderId);
  } else {
    pickedFolderIds.add(folderId);
    // ★ フォルダを選んだら、その配下の個別選択（デッキ・子孫フォルダ）は
    //   フォルダ選択に包含されて冗長になるので整理しておく
    collectDecksInFolder(folderId).forEach(d => pickedDeckIds.delete(d.id));
    folderDescendants(folderId).forEach(sf => pickedFolderIds.delete(sf.id));
  }
  renderDeckListUI();
}

// 現在の選択内容を、実際にクイズへ渡す「デッキ filename の一覧」に展開する
// （フォルダ選択は配下の対象デッキへ、個別選択とあわせて重複なく1つのリストにする）。
function computePickedDecks() {
  const filenameSet = new Set();
  const result = [];
  const add = d => {
    if (!isDeckQuizPickable(d) || filenameSet.has(d.filename)) return;
    filenameSet.add(d.filename);
    result.push({ filename: d.filename, name: d.name });
  };
  pickedFolderIds.forEach(fid => collectDecksInFolder(fid).forEach(add));
  pickedDeckIds.forEach(id => { const d = decks.find(x => x.id === id); if (d) add(d); });
  return result;
}

function updatePickBar() {
  const countEl = document.getElementById('pick-mode-count');
  const confirmBtn = document.getElementById('pick-mode-confirm-btn');
  if (!countEl) return;
  const picked = computePickedDecks();
  countEl.textContent = picked.length ? `${picked.length}件のデッキを選択中` : 'デッキを選んでください';
  if (confirmBtn) confirmBtn.disabled = picked.length === 0;
}

function pickModeCancel() {
  location.href = pickReturnUrl || 'Quiz.html';
}

async function pickModeConfirm() {
  const picked = computePickedDecks();
  if (!picked.length) return;
  sessionStorage.setItem('quizDeckPicker', JSON.stringify(picked));
  location.href = pickReturnUrl || 'Quiz.html?mode=host&fromPicker=1';
}

// URLの ?pick=quiz を見て選択モードを開始する（renderDeckList() で最新の
// decks/folders を取得し終えた後に呼ぶこと）
function initPickModeFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get('pick') !== 'quiz') return;
  pickMode = 'quiz';
  pickReturnUrl = 'Quiz.html?mode=host&fromPicker=1';
  history.replaceState(null, '', location.pathname + location.hash);
  document.body.classList.add('pick-mode-active');
  document.getElementById('pick-mode-banner').style.display = 'block';
  document.getElementById('pick-mode-bar').style.display = 'flex';
  currentFolderId = null; // ホームから選び始める
  renderDeckListUI();
}

// ★ ドラッグ&ドロップの data-key（"deck:<filename>" または "localdeck:<id>"）から
//   実際のデッキidを引く共通ヘルパー（autoOpenFolderDuringDrag と同じ規則）。
function resolveDeckIdFromDragKey(key) {
  const d = key.startsWith('deck:')
    ? decks.find(x => x.filename === key.slice('deck:'.length))
    : decks.find(x => x.id === key.slice('localdeck:'.length));
  return d ? d.id : null;
}

// ★ カードをサーバー送信用のプレーンなオブジェクトに変換する共通ヘルパー。
//   announceNewDeckToServer / syncDeckToServer の両方で使う。
//   choices/correct_indices（選択式デッキのカード）が存在する場合はそれも含めて送る。
//   これを含めずに固定7フィールドだけ送ってしまうと、選択式デッキを1回でも
//   同期した瞬間に選択肢データがサーバー側から失われてしまう。
//   ★ カード種別（type: normal/choice/order）は常に送る。choices は選択式カードだけ、
//   order_* は並び替えカードだけに付ける（種別と無関係な古いフィールドは送らない）。
function cardToServerPayload(c) {
  const t = cardType(c);
  const base = {
    id: c.id, type: t, question: c.question, answer: c.answer, explanation: c.explanation || '',
    imgs_q: c.imgs_q || [], imgs_a: c.imgs_a || [], imgs_e: c.imgs_e || [],
  };
  if (t === 'choice') {
    base.choices = Array.isArray(c.choices) ? c.choices : [];
    base.correct_indices = Array.isArray(c.correct_indices) ? c.correct_indices
      : (typeof c.correct_index === 'number' ? [c.correct_index] : []);
  } else if (t === 'order') {
    // ★ サーバーは項目の空欄・空白のみをエラーにする（自動保存でもデッキ全体が保存失敗する）ため、
    //   送る前に前後の空白を除き、空欄を取り除いておく。ダミーは chips のときだけ送る。
    const style = c.order_style === 'chips' ? 'chips' : 'list';
    const clean = arr => (Array.isArray(arr) ? arr : []).map(x => String(x == null ? '' : x).trim()).filter(x => x);
    base.order_items = clean(c.order_items);
    base.order_distractors = style === 'chips' ? clean(c.order_distractors) : [];
    base.order_style = style;
    base.answer = orderAnswerText(base.order_items, style);
  }
  return base;
}

// ★ 追加：デッキのカードをサーバー送信用の配列にする（save_cards を叩く全経路で使う）。
//   並び替えカードは空欄を除いた項目数が ORDER_MIN〜ORDER_MAX でないとサーバーが
//   デッキ全体の保存を拒否するため、条件を満たさない（書きかけ・壊れた）カードは送らない。
//   通常の作成・編集フォームでは保存時に必ず検証しているので、ここで弾かれるのは
//   CSVや古いデータ由来の例外的なカードだけのはず。
function serverPayloadCards(deck, quiet = false) {
  const out = [];
  let skipped = 0;
  for (const c of (deck.cards || [])) {
    const p = cardToServerPayload(c);
    if (p.type === 'order' && (p.order_items.length < ORDER_MIN || p.order_items.length > ORDER_MAX)) { skipped++; continue; }
    out.push(p);
  }
  if (skipped && !quiet) {
    console.warn(`[CardMaker] 並び順が未完成の並び替えカード ${skipped} 枚はサーバーへ送らずにスキップしました`);
    // ★ 利用者に黙って消えないよう通知する（書きかけカードは端末内には残る）
    if (typeof showBanner === 'function') showBanner(`並び順が未完成の並び替えカード${skipped}枚は、サーバーへ保存されていません。項目を2個以上にして保存し直してください`, '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
  }
  return out;
}

// ★ サーバーへ送る choice_mode（多肢選択デッキかどうか）。サーバー側も
//   「全カードが選択式なら true」と自動決定するので、クライアントも同じ基準で送る。
//   カードが1枚も無い（作成直後など）場合だけ、これまでの deck.choiceMode を維持する。
function deckChoiceModeForServer(deck) {
  const cards = (deck && deck.cards) || [];
  if (!cards.length) return (deck && deck.choiceMode) || null;
  return cards.every(c => cardType(c) === 'choice') ? true : null;
}

// ============================================================
//  ★ 選択式デッキ共通の「選択肢入力欄」ウィジェット
//  ─────────────────────────────────────────────
//  カード新規作成フォーム（ta-choice-rows）・カード編集モーダル
//  （modal-edit-choice-rows）の両方から、同じ prefix ベースの
//  関数群で使い回す。選択肢は2〜5個。
//  ★ 単一正解/複数正解はデッキ単位やカード単位のモード切り替えを持たず、
//    常にチェックボックスで正解を選ばせ、チェックした個数だけで自動的に
//    決まる（1個＝択一問題、2個以上＝複数回答問題）。これにより「この問題は
//    複数回答にする」という設定を問題ごとに個別に意識せずに済む。
// ============================================================
const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E'];
const CHOICE_MIN = 2;
const CHOICE_MAX = 5;

// 今 #${prefix}-rows に入力されている内容を読み出す
function readChoiceEditorState(prefix) {
  const rows = document.querySelectorAll(`#${prefix}-rows .modal-choice-row`);
  const choices = [];
  const correct = [];
  rows.forEach((row, i) => {
    choices.push(document.getElementById(`${prefix}-choice-${i}`).value);
    const inp = document.getElementById(`${prefix}-correct-${i}`);
    if (inp && inp.checked) correct.push(i);
  });
  return { choices, correct };
}

// choices/correctIdx の内容で #${prefix}-rows を描き直す
function renderChoiceEditorRows(prefix, choices, correctIdx) {
  const n = choices.length;
  const rowsHtml = choices.map((val, i) => `
    <div class="modal-choice-row" data-idx="${i}">
      <input type="checkbox" id="${prefix}-correct-${i}" value="${i}">
      <input type="text" class="modal-input" id="${prefix}-choice-${i}" placeholder="選択肢 ${CHOICE_LETTERS[i] || ''}" maxlength="80" style="margin-bottom:0">
      ${n > CHOICE_MIN ? `<button type="button" class="choice-remove-btn" data-ridx="${i}" title="この選択肢を削除">${Icons.html('close', {size:14})}</button>` : ''}
    </div>`).join('');
  const addBtnHtml = n < CHOICE_MAX
    ? `<button type="button" class="block-action-btn" id="${prefix}-add-btn" style="margin-top:.25rem">＋ 選択肢を追加</button>` : '';
  const container = document.getElementById(`${prefix}-rows`);
  container.innerHTML = rowsHtml + addBtnHtml;

  // ★ value属性への直接埋め込みはエスケープ事故（クォート等）の元になるため、
  //   空要素を描画してから .value / .checked をJSで設定する
  choices.forEach((val, i) => { document.getElementById(`${prefix}-choice-${i}`).value = val; });
  correctIdx.forEach(i => { const el = document.getElementById(`${prefix}-correct-${i}`); if (el) el.checked = true; });

  const addBtn = document.getElementById(`${prefix}-add-btn`);
  if (addBtn) addBtn.onclick = () => addChoiceRow(prefix);
  container.querySelectorAll('.choice-remove-btn').forEach(btn => {
    btn.onclick = () => removeChoiceRow(prefix, Number(btn.dataset.ridx));
  });
}

function addChoiceRow(prefix) {
  const { choices, correct } = readChoiceEditorState(prefix);
  if (choices.length >= CHOICE_MAX) return;
  choices.push('');
  renderChoiceEditorRows(prefix, choices, correct);
  document.getElementById(`${prefix}-choice-${choices.length - 1}`).focus();
}

function removeChoiceRow(prefix, idx) {
  const { choices, correct } = readChoiceEditorState(prefix);
  if (choices.length <= CHOICE_MIN) return;
  choices.splice(idx, 1);
  const newCorrect = correct.filter(i => i !== idx).map(i => i > idx ? i - 1 : i);
  renderChoiceEditorRows(prefix, choices, newCorrect);
}

// ============================================================
//  ★ カード種別（通常／選択式／並び替え）
//  ─────────────────────────────────────────────
//  カードに type: "normal" | "choice" | "order" を持たせる。
//  type が無い旧カードは「選択肢が CHOICE_MIN 個以上あれば選択式、それ以外は通常」とみなす。
//  種別の判定は必ずこの cardType() を通すこと（各所で choices の有無を直接見ない）。
// ============================================================
const CARD_TYPES = ['normal', 'choice', 'order'];
const CARD_TYPE_LABELS = { normal: '通常', choice: '選択式', order: '並び替え' };
const ORDER_MIN = 2;              // 並び順の項目数の下限
const ORDER_MAX = 30;             // 並び順の項目数の上限（サーバーの ORDER_ITEMS_MAX と揃える）
const ORDER_DISTRACTOR_MAX = 15;  // ダミー語句の上限（chips形式のみ。サーバーの ORDER_DISTRACTORS_MAX と揃える）
const ORDER_ITEM_MAXLEN = 80;     // 各項目・ダミーの最大文字数

// ★ 項目が足りない書きかけの並び替えカードは採点できないので、通常カード扱いにする
function isGradedOrderCard(c) {
  if (studyOrderAsNormal && isEnglishOrderCard(c)) return false; // ★ 英語の並び替えは、ユーザーが選んだときだけ通常カード（答えを見る形式）で出す
  return !!c && c.type === 'order' && Array.isArray(c.order_items) && c.order_items.filter(x => String(x).trim()).length >= ORDER_MIN;
}
// 並び替えカードの項目が、記号・数字・空白を除いてすべて英字か（日本語の項目を含まないか）
function isEnglishOrderCard(c) {
  if (!c || c.type !== 'order' || !Array.isArray(c.order_items)) return false;
  const letters = c.order_items.join('').match(/\p{L}/gu);
  return !!letters && letters.every(ch => /[A-Za-z]/.test(ch));
}
// プレイ開始時のモーダルで、英語の並び替えカードがあるときだけ「並び替えで解く」トグルを出す
function syncOrderModeRow(cards) {
  const row = document.getElementById('order-mode-row');
  if (!row) return;
  document.getElementById('order-mode-checkbox').checked = true; // 既定は並び替え
  row.style.display = (cards || []).some(isEnglishOrderCard) ? '' : 'none';
}
function isGradedCard(c) { return cardType(c) === 'choice' || isGradedOrderCard(c); }

function cardType(c) {
  if (!c) return 'normal';
  if (CARD_TYPES.includes(c.type)) return c.type;
  return (Array.isArray(c.choices) && c.choices.length >= CHOICE_MIN) ? 'choice' : 'normal';
}

// 並び替えカードの answer 文字列（検索・一覧・CSVなど既存コードが answer を使うため必ず入れる）。
//   list形式は「 → 」、chips形式は半角スペースで連結する。
function orderAnswerText(items, style) {
  return (items || []).join(style === 'chips' ? ' ' : ' → ');
}

// 並び替えカードの入力内容をチェックする。問題なければ null、あればエラー文を返す。
//   フォーム・編集モーダル・CSV読み込みの3か所で同じ基準を使う。
function validateOrderFields(items, distractors, style) {
  if (!Array.isArray(items) || items.length < ORDER_MIN) return `並び順の項目は${ORDER_MIN}個以上必要です`;
  if (items.length > ORDER_MAX) return `並び順の項目は${ORDER_MAX}個までです`;
  if (items.some(s => !s)) return '並び順の項目に空欄があります';
  if (items.some(s => s.length > ORDER_ITEM_MAXLEN)) return `並び順の項目は1つ${ORDER_ITEM_MAXLEN}文字までです`;
  const ds = style === 'chips' ? (distractors || []) : [];
  if (ds.length > ORDER_DISTRACTOR_MAX) return `ダミー語句は${ORDER_DISTRACTOR_MAX}個までです`;
  if (ds.some(s => !s)) return 'ダミー語句に空欄があります';
  if (ds.some(s => s.length > ORDER_ITEM_MAXLEN)) return `ダミー語句は1つ${ORDER_ITEM_MAXLEN}文字までです`;
  return null;
}

// validateOrderFields に加えて、ダミー語句が正解の項目と同じ文字列になっていないかも見る
//   （同じ文字列のチップは見分けがつかず、正しく並べても不正解に見えることがあるため）。
function orderFieldsError(items, distractors, style) {
  const err = validateOrderFields(items, distractors, style);
  if (err) return err;
  if (style === 'chips' && (distractors || []).some(d => items.includes(d))) return 'ダミー語句に、並び順の項目と同じ語句が含まれています';
  return null;
}

// カードの種別を type に設定し、種別ごとのフィールドを data から書き込む。
//   旧種別のフィールド（選択肢・並び順など）はここで必ず片付ける。answer も種別に応じて設定する。
//   data: normal → { answer } / choice → { choices, correct } / order → { items, distractors, style }
function applyCardTypeFields(card, type, data) {
  card.type = type;
  if (type !== 'choice') { delete card.choices; delete card.correct_indices; delete card.correct_index; }
  if (type !== 'order') { delete card.order_items; delete card.order_distractors; delete card.order_style; }
  if (type === 'choice') {
    card.choices = data.choices.slice();
    card.correct_indices = data.correct.slice().sort((x, y) => x - y);
    delete card.correct_index; // 旧形式（単数）のフィールドが残っていれば片付ける
    // answer は正解の選択肢文言（検索・一覧表示など既存コードのため）
    card.answer = card.correct_indices.map(i => card.choices[i]).join(' / ');
    card.imgs_a = [];
  } else if (type === 'order') {
    const style = data.style === 'chips' ? 'chips' : 'list';
    card.order_items = data.items.slice();
    card.order_style = style;
    card.order_distractors = style === 'chips' ? (data.distractors || []).slice() : [];
    card.answer = orderAnswerText(card.order_items, style);
    card.imgs_a = [];
  } else {
    card.answer = data.answer;
  }
  return card;
}

// ============================================================
//  ★ 並び替えカードの入力欄ウィジェット（選択肢ウィジェットと同じ prefix 方式）
//  ─────────────────────────────────────────────
//  #${prefix}-rows（並び順の項目）・#${prefix}-dummy-rows（ダミー語句）・
//  #${prefix}-style-list / -style-chips（形式の切替ボタン）を使う。
//  形式（list/chips）は #${prefix}-rows の data-style に保持する。
// ============================================================
function readOrderEditorState(prefix) {
  const container = document.getElementById(`${prefix}-rows`);
  const style = container && container.dataset.style === 'chips' ? 'chips' : 'list';
  const items = [...document.querySelectorAll(`#${prefix}-rows .order-item-input`)].map(el => el.value);
  const distractors = [...document.querySelectorAll(`#${prefix}-dummy-rows .order-item-input`)].map(el => el.value);
  return { items, distractors, style };
}

// 入力欄へフォーカスして、画面内（モーダルのスクロール領域を含む）に見える位置へスクロールする
function focusOrderInput(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// 1列分（項目 or ダミー）の入力行を描く共通処理
function renderOrderEditorList(containerId, values, opts) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  values.forEach((val, i) => {
    const row = document.createElement('div');
    row.className = 'modal-choice-row order-editor-row';
    const num = document.createElement('span');
    num.className = 'order-editor-num';
    num.textContent = opts.numbered ? String(i + 1) : '×';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'modal-input order-item-input';
    inp.id = `${opts.idPrefix}-${i}`;
    inp.maxLength = ORDER_ITEM_MAXLEN;
    inp.placeholder = opts.placeholder(i);
    inp.style.marginBottom = '0';
    inp.value = val;
    // ★ Enterで直後に新しい枠を作る（日本語入力の変換確定のEnterは除く）
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (opts.onEnter) opts.onEnter(i);
    });
    row.appendChild(num);
    row.appendChild(inp);
    if (values.length > opts.min) {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'choice-remove-btn';
      rm.title = opts.removeTitle;
      rm.innerHTML = Icons.html('close', {size:14}); // 固定のアイコンSVGのみ
      rm.addEventListener('click', () => opts.onRemove(i));
      row.appendChild(rm);
    }
    container.appendChild(row);
  });
  if (values.length < opts.max) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'block-action-btn';
    add.style.marginTop = '.25rem';
    add.textContent = opts.addLabel;
    add.addEventListener('click', opts.onAdd);
    container.appendChild(add);
  }
}

// items/distractors/style の内容で並び替え入力欄全体を描き直す
function renderOrderEditor(prefix, items, distractors, style) {
  const st = style === 'chips' ? 'chips' : 'list';
  const rowsEl = document.getElementById(`${prefix}-rows`);
  rowsEl.dataset.style = st;
  renderOrderEditorList(`${prefix}-rows`, items, {
    idPrefix: `${prefix}-item`, numbered: true, min: ORDER_MIN, max: ORDER_MAX,
    placeholder: i => `${i + 1}番目`, removeTitle: 'この項目を削除', addLabel: '＋ 項目を追加',
    onEnter: idx => {
      const s = readOrderEditorState(prefix);
      // ★ 後ろに空の枠が残っていれば、新しく作らずそこへ移動する（初期の2枠など）
      const emptyAt = s.items.findIndex((v, k) => k > idx && !v.trim());
      if (emptyAt >= 0) { focusOrderInput(`${prefix}-item-${emptyAt}`); return; }
      if (s.items.length >= ORDER_MAX) return;
      s.items.splice(idx + 1, 0, '');
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
      focusOrderInput(`${prefix}-item-${idx + 1}`);
    },
    onAdd: () => {
      const s = readOrderEditorState(prefix);
      if (s.items.length >= ORDER_MAX) return;
      s.items.push('');
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
      focusOrderInput(`${prefix}-item-${s.items.length - 1}`);
    },
    onRemove: idx => {
      const s = readOrderEditorState(prefix);
      if (s.items.length <= ORDER_MIN) return;
      s.items.splice(idx, 1);
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
    },
  });
  renderOrderEditorList(`${prefix}-dummy-rows`, distractors, {
    idPrefix: `${prefix}-dummy`, numbered: false, min: 0, max: ORDER_DISTRACTOR_MAX,
    placeholder: () => 'ダミー語句（まぎらわしい語句）', removeTitle: 'このダミーを削除', addLabel: '＋ ダミー語句を追加',
    onEnter: idx => {
      const s = readOrderEditorState(prefix);
      const emptyAt = s.distractors.findIndex((v, k) => k > idx && !v.trim());
      if (emptyAt >= 0) { focusOrderInput(`${prefix}-dummy-${emptyAt}`); return; }
      if (s.distractors.length >= ORDER_DISTRACTOR_MAX) return;
      s.distractors.splice(idx + 1, 0, '');
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
      focusOrderInput(`${prefix}-dummy-${idx + 1}`);
    },
    onAdd: () => {
      const s = readOrderEditorState(prefix);
      if (s.distractors.length >= ORDER_DISTRACTOR_MAX) return;
      s.distractors.push('');
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
      focusOrderInput(`${prefix}-dummy-${s.distractors.length - 1}`);
    },
    onRemove: idx => {
      const s = readOrderEditorState(prefix);
      s.distractors.splice(idx, 1);
      renderOrderEditor(prefix, s.items, s.distractors, s.style);
    },
  });
  // ダミー語句は chips 形式のときだけ使う
  const dummyBlock = document.getElementById(`${prefix}-dummy-block`);
  if (dummyBlock) dummyBlock.style.display = st === 'chips' ? '' : 'none';
  ['list', 'chips'].forEach(k => {
    const b = document.getElementById(`${prefix}-style-${k}`);
    if (!b) return;
    b.classList.toggle('active', k === st);
    b.setAttribute('aria-pressed', k === st ? 'true' : 'false');
    b.onclick = () => {
      const s = readOrderEditorState(prefix);
      renderOrderEditor(prefix, s.items, s.distractors, k);
    };
  });
}

// 入力欄から読み出した値を前後の空白を除いて整える
function readOrderEditorTrimmed(prefix) {
  const s = readOrderEditorState(prefix);
  return {
    items: s.items.map(x => x.trim()).filter(x => x), // ★ Enterで増えた空の枠は保存時に除く
    distractors: s.style === 'chips' ? s.distractors.map(x => x.trim()).filter(x => x) : [],
    style: s.style,
  };
}

// 種別切替のセグメントボタン（#${groupId} 内の [data-type]）の見た目を合わせる
function syncCardTypeSegment(groupId, type) {
  document.querySelectorAll(`#${groupId} [data-type]`).forEach(b => {
    const on = b.dataset.type === type;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

// ── ログインセッション ─────────────────────
//   SESSION_KEY / getLoginSession はファイル冒頭（強制ログインチェックの
//   ところ）に定義済みなのでここでは何もしない。

let decks = loadDecks();
let currentDeckId  = null;
let menuTargetId   = null;
let imgBuf = { q:[], a:[], e:[] };
let studyCards = [], studyIdx = 0;
let studyReverse = false; // ★ 追加：問題と解答を逆にするモードかどうか
let studyHandwriting = false; // ★ 追加：手書きで答える（文字認識で解答欄へ入力）モードかどうか
let studyAutoGrade = false; // ★ 追加：解答入力欄で自動採点するモードかどうか（反転モード時は常にfalse）
let studyMode = 'all'; // ★ 追加：'all' | 'unsure'（続きから再開時に同じ絞り込みを再現するため）
// ★ 追加：自動採点＋「4択にする」モード（みんなでクイズと同じ形式で解答する）。
//   studyChoicesMap は cardKey → {choices:[4件], correctIndex, shortlist} で、
//   デッキの解答の種類が3種類未満などで4択にできないカードは登録されない
//   （renderStudyCardがその場合だけ通常の解答入力欄にフォールバックする）。
let studyFourChoice = false;
let studyChoicesMap = new Map();
let studyChoiceAnswered = false;
let _fourChoiceAiRunToken = 0; // ★ 学習をやり直した際、古いAI問い合わせの結果が新しいセッションに混ざらないようにする

// ★ 追加：クイズ過去問・多肢選択デッキ（choiceMode）を、通常の学習画面（screen-study）
//   でプレイ中かどうか。studyFourChoiceのAI生成4択とは違い、カード自体が最初から
//   choices/correct_indices を持っているためstudyChoicesMapは使わない
//   （currentStudyChoiceEntry参照）。
let studyIsQuizDeck = false;
let studyOrderAsNormal = false; // ★ 英語の並び替えカードを通常カードとして出すか（startStudyModeで決定）
// cardKey → isCorrect（そのカードの最新の正誤）。素点ではなく採点済みカードの
// 集合として持つことで、「← 前へ」で戻って答え直しても二重加点しない
// （最新の判定で上書きされるだけになる）。
let studyQuizAnswers = new Map();
let studyQuizSelected = new Set(); // 複数正解モードで、まだ確定前に選んでいる選択肢

// ── 安定したカードキー生成（並び替え・サーバー同期に強い） ──
// id が無いカード（例：公開後にサーバーから取り込まれたカード）でも
// 配列のインデックスに依存せず、内容から一意なキーを作る。
function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return h.toString(36);
}
function cardKey(c) {
  return c.id || ('h_' + hashStr((c.question || '') + '||' + (c.answer || '')));
}

// ============================================================
//  ★ 追加：カード保存時の重複／自己矛盾チェック
//  ─────────────────────────────────────────────
//  ・同じデッキ内に「問題文・解答」が両方とも完全一致するカードが
//    既にある場合に警告する（コピペミスなどによる二重登録の防止）。
//  ・「解答」が「問題文」や「解説」と一字一句同じ場合も、入力ミスの
//    可能性が高いので警告する。
//  ・いずれも「間違った入力を強制的にブロックする」のではなく、
//    自前の確認ダイアログ（showCmConfirm）でユーザーに知らせた上で、
//    意図的なものであればそのまま保存を続行できるようにする。
// ============================================================

// 比較用に前後の空白だけを取り除いた文字列を返す（大小文字・全半角などは変えない＝「完全一致」の判定を厳密にするため）
function normalizeForDupCheck(s) {
  return (s || '').trim();
}

// deck.cards の中に「問題文・解答」が両方とも完全一致するカードが無いか調べる。
// excludeIdx を指定すると、そのインデックスのカード自身は比較対象から除外する（編集時用）。
function findDuplicateCardIndex(deck, q, a, excludeIdx = -1) {
  if (!deck || !Array.isArray(deck.cards)) return -1;
  const nq = normalizeForDupCheck(q), na = normalizeForDupCheck(a);
  return deck.cards.findIndex((c, i) =>
    i !== excludeIdx &&
    normalizeForDupCheck(c.question) === nq &&
    normalizeForDupCheck(c.answer)   === na
  );
}

// 保存前に呼び出す：問題があれば確認ダイアログを出し、
// ユーザーが「やめる」を選んだ場合は true（＝保存を中断すべき）を返す。
// ★ cardTypeHint：'order' のときは「解答」が並び順を連結した文字列になるため、
//   問題文・解説との一致チェック（②③。解答欄を前提にした警告）は行わず、重複チェック（①）だけにする。
//   選択式も解説欄を使わないので③は実質発生しない。
async function warnIfDuplicateOrSameCard(deck, q, a, e, excludeIdx = -1, cardTypeHint = 'normal') {
  const nq = normalizeForDupCheck(q), na = normalizeForDupCheck(a), ne = normalizeForDupCheck(e);

  // ① 同じ問題・答えの組み合わせが既にある
  const dupIdx = findDuplicateCardIndex(deck, q, a, excludeIdx);
  if (dupIdx !== -1) {
    const proceed = await showCmConfirm({
      title: '同じ問題と答えのカードが既にあります',
      desc: `このデッキの${dupIdx + 1}枚目と、問題文・解答が完全に一致しています。\n重複登録の可能性があります。このまま保存しますか？`,
      okLabel: 'このまま保存する', cancelLabel: '内容を確認する', okStyle: 'danger',
    });
    if (!proceed) return true;
  }

  if (cardTypeHint === 'order') return false;

  // ② 解答が問題文と完全一致
  if (na && nq && na === nq) {
    const proceed = await showCmConfirm({
      title: '解答が問題文と完全に同じです',
      desc: '解答欄の内容が問題文と一字一句同じになっています。\n入力ミスの可能性があります。このまま保存しますか？',
      okLabel: 'このまま保存する', cancelLabel: '内容を確認する', okStyle: 'danger',
    });
    if (!proceed) return true;
  }

  // ③ 解答が解説と完全一致
  if (na && ne && na === ne) {
    const proceed = await showCmConfirm({
      title: '解答が解説と完全に同じです',
      desc: '解答欄の内容が解説欄と一字一句同じになっています。\n入力ミスの可能性があります。このまま保存しますか？',
      okLabel: 'このまま保存する', cancelLabel: '内容を確認する', okStyle: 'danger',
    });
    if (!proceed) return true;
  }

  return false;
}

// ============================================================
//  自前のダイアログUI（デバイスのOS/ブラウザ標準の confirm() を使わない）
//  ─────────────────────────────────────────────
//  Cardmaker.css の既存クラス（.modal-overlay / .modal-sheet / .modal-handle /
//  .modal-title / .modal-btns / .btn-* / .play-mode-item など）をそのまま
//  流用して動的にモーダルを生成するので、新規CSSを追加せずに他のモーダルと
//  完全に同じ見た目・アニメーションになる。端末やブラウザに依存しない。
// ============================================================

// 選択肢が2つの確認ダイアログ（キャンセル + 実行）。confirm()の代替。
// okStyle: 'blue' | 'danger' | 'outline'（既存のbtnクラスに対応）
function showCmConfirm({ title, desc = '', okLabel = 'OK', cancelLabel = 'キャンセル', okStyle = 'blue' }) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-handle"></div>
        <div class="modal-title">${esc(title)}</div>
        ${desc ? `<div style="font-size:13px;color:var(--text-secondary);margin:-.5rem 0 1rem;line-height:1.6;white-space:pre-line">${esc(desc)}</div>` : ''}
        <div class="modal-btns">
          <button type="button" class="btn btn-ghost" data-val="0">${esc(cancelLabel)}</button>
          <button type="button" class="btn btn-${okStyle}" data-val="1">${esc(okLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    function finish(value) {
      overlay.classList.remove('open');
      setTimeout(() => overlay.remove(), 180);
      resolve(value);
    }
    overlay.querySelectorAll('[data-val]').forEach(btn => {
      btn.addEventListener('click', () => finish(btn.dataset.val === '1'));
    });
    overlay.addEventListener('click', e => { if (e.target === overlay) finish(false); });
  });
}

// ボタン1つだけの通知ダイアログ。alert()の代替。
function showCmAlert({ title, desc = '', okLabel = '閉じる' }) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-handle"></div>
        <div class="modal-title">${esc(title)}</div>
        ${desc ? `<div style="font-size:13px;color:var(--text-secondary);margin:-.5rem 0 1rem;line-height:1.6;white-space:pre-line">${esc(desc)}</div>` : ''}
        <div class="modal-btns">
          <button type="button" class="btn btn-blue" data-val="1" style="flex:1">${esc(okLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    function finish() {
      overlay.classList.remove('open');
      setTimeout(() => overlay.remove(), 180);
      resolve(true);
    }
    overlay.querySelector('[data-val]').addEventListener('click', finish);
    overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  });
}

// 3つ以上の選択肢から選ぶダイアログ（modal-play-mode と同じ見た目）。
// choices: [{ icon, label, sub, value }]。キャンセル時は null を返す。
function showCmChoiceDialog({ title, desc = '', choices, cancelLabel = 'キャンセル' }) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-handle"></div>
        <div class="modal-title">${esc(title)}</div>
        ${desc ? `<div style="font-size:13px;color:var(--text-secondary);margin:-.5rem 0 1rem;line-height:1.6;white-space:pre-line">${esc(desc)}</div>` : ''}
        ${choices.map((c, i) => `
          <div class="play-mode-item" data-idx="${i}">
            <span class="play-mode-icon">${c.icon || ''}</span>
            <div>
              <div>${esc(c.label)}</div>
              ${c.sub ? `<div class="play-mode-sub">${esc(c.sub)}</div>` : ''}
            </div>
          </div>`).join('')}
        <div class="modal-btns" style="margin-top:.5rem">
          <button type="button" class="btn btn-ghost" data-cancel style="flex:1">${esc(cancelLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    function finish(value) {
      overlay.classList.remove('open');
      setTimeout(() => overlay.remove(), 180);
      resolve(value);
    }
    overlay.querySelectorAll('[data-idx]').forEach(el => {
      el.addEventListener('click', () => finish(choices[+el.dataset.idx].value));
    });
    overlay.querySelector('[data-cancel]').addEventListener('click', () => finish(null));
    overlay.addEventListener('click', e => { if (e.target === overlay) finish(null); });
  });
}

// ── ルーター ──────────────────────────
function showScreen(id) {
  // ★ 追加：学習画面（screen-study）を離れる瞬間（完走を待たずに途中で戻る場合）を検出する。
  //   完走時（studyIdx>=studyCards.lengthでstudy-doneを表示する分岐）はscreen-study自体は
  //   アクティブなままなのでここでは検出できず、renderStudyCard側で別途呼んでいる。
  const wasStudying = id !== 'study' && document.getElementById('screen-study')?.classList.contains('active');
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
  window.scrollTo(0, 0);
  if (wasStudying) endCardPlay(); // ★ 追加：途中で学習を終えたので、プレイ時間を確定して保存する
  if (id === 'list' && wasStudying) {
    // ★ プレイ画面から戻るだけのときは、デッキ・フォルダ・並び順・学習データを
    //   サーバーから取り直さない（プレイ中に一覧側のデータは変わっておらず、変わったとしても
    //   定期ポーリングが拾う）。毎回4つのAPIを呼んで一覧が読み込み直しになるのを避け、
    //   プレイ中に進んだ「続きから」「わからない」などの表示だけ手元の状態で更新する。
    renderDeckListUI();
  } else if (id === 'list') {
    decks = loadDecks();
    folders = loadFoldersCache();
    sharedOrderCache = loadSharedOrderCache();
    renderDeckListUI();
    setTimeout(() => renderDeckList(), 0);
  }
}

// ── デッキ一覧 ────────────────────────
function renderDeckListUI() {
  // ★ 追加：フォルダ/デッキを長押しドラッグ中は #deck-grid を再生成しない。
  //   （バックグラウンドポーリングなどからここが呼ばれてDOMが作り直されると、
  //   ドラッグ中の要素が新しいDOMから浮いてしまい、その後の指の動きで
  //   古い要素が再挿入されて項目が2つ表示されてしまうため）
  //   ドラッグ終了後、次のポーリング（最大10秒後）で最新状態に更新される。
  if (cmListDragActive) return;
  // 表示中のフォルダが（他端末での削除などで）無くなっていたらルートに戻す
  if (currentFolderId && !folders.find(f => f.id === currentFolderId)) currentFolderId = null;

  renderBreadcrumb();
  renderInProgressUI(); // ★ 追加：ホームにプレイ中（続きから再開できる）デッキ・フォルダを表示

  // ★ 追加：初回描画が終わったので、JS読み込み前用の静的スケルトンを消す
  const skeleton = document.getElementById('deck-skeleton');
  if (skeleton) skeleton.style.display = 'none';

  const grid  = document.getElementById('deck-grid');
  const empty = document.getElementById('deck-list-empty');

  const childFolders = folderChildren(currentFolderId);
  const childDecks   = decks.filter(d => (d.folderId || null) === currentFolderId);

  if (!childFolders.length && !childDecks.length) {
    grid.style.display='none'; empty.style.display='block';
    document.getElementById('deck-list-empty-text').textContent =
      currentFolderId ? 'このフォルダにはまだ何もありません' : 'まだデッキがありません';
    if (pickMode) updatePickBar();
    return;
  }
  empty.style.display='none'; grid.style.display='flex';

  const folderItems = childFolders.map(f => {
  const cnt = countDecksRecursive(f.id);
  const totalCards = countCardsRecursive(f.id);
  const unsureCount = countUnsureRecursive(f.id);              // ★ 追加
  const isLoadingThisFolder = loadingFolderIds.has(f.id);
  const folderPlayDisabled = totalCards === 0 || isLoadingThisFolder;
  const folderUnsureBadge = unsureCount > 0                     // ★ 追加
    ? `<span class="unsure-badge">${Icons.cmHtml('bookmark', {size:13})} ${unsureCount}</span>` : '';

  // ★ 追加：クイズ用デッキ選択モードでは、通常のプレイ/メニューボタンの代わりに
  //   チェックボックスを出す。フォルダ本体をタップすれば中を見に行けるのはそのまま。
  if (pickMode) {
    const eligibleCount = collectDecksInFolder(f.id).filter(isDeckQuizPickable).length;
    const impliedByAncestor = pickFolderAncestorSelected(f.parentId || null);
    const disabled = eligibleCount === 0 || impliedByAncestor;
    const checked = pickedFolderIds.has(f.id) || impliedByAncestor;
    const cbClass = disabled ? 'pick-checkbox disabled' : checked
      ? (pickedFolderIds.has(f.id) ? 'pick-checkbox checked' : 'pick-checkbox implied') : 'pick-checkbox';
    return { key: `folder:${f.id}`, html: `
  <div class="deck-card folder-card${folderCardClass(f)}${disabled && !checked ? ' pick-disabled' : ''}"${folderCardStyle(f)} data-key="folder:${f.id}" onclick="openFolder('${f.id}')">
    <div class="${cbClass}" onclick="togglePickFolder('${f.id}', event)">${checked ? Icons.html('check', {size:12}) : ''}</div>
    <div class="deck-card-info">
      <div class="deck-card-title">${folderIconHtml(f, 15)} ${esc(f.name)}</div>
      <div class="deck-card-meta">${eligibleCount > 0 ? `${eligibleCount} デッキが対象` : '対象にできるデッキがありません'}${folderUnsureBadge}</div>
    </div>
  </div>` };
  }

  // ★ 追加：フォルダの説明（設定されている場合だけ、1行に省略して表示）
  const folderDescLine = f.description
    ? `<div class="deck-card-desc">${esc(f.description)}</div>` : '';
  return { key: `folder:${f.id}`, html: `
  <div class="deck-card folder-card${folderCardClass(f)}"${folderCardStyle(f)} data-key="folder:${f.id}" onclick="openFolder('${f.id}')">
    <div class="deck-card-info">
      <div class="deck-card-title">${folderIconHtml(f, 15)} ${esc(f.name)}</div>
      <div class="deck-card-meta">${cnt} デッキ・${totalCards} 問${folderUnsureBadge}</div>
      ${folderDescLine}
    </div>
    <div class="deck-card-actions">
      <button class="btn btn-blue btn-sm" onclick="event.stopPropagation();openFolderPlayMode('${f.id}')"
        ${folderPlayDisabled?'disabled':''}>${isLoadingThisFolder ? '<span class="bb-spin"></span>読み込み中…' : '▶ プレイ'}</button>
      <button class="icon-btn" onclick="event.stopPropagation();openFolderMenu('${f.id}')" title="メニュー">${Icons.html('edit', {size:14})}</button>
    </div>
  </div>` };
});
  // ★ 非公開・公開のグループ位置はそのまま、各グループ内だけ新しい順（下が古い）に反転
  //   （※ ユーザーが手で並び替えた後は、下の applySavedListOrder() がこの初期順を上書きする）
  const unpublished = childDecks.filter(d => !d.filename).slice().reverse();
  const published    = childDecks.filter(d =>  d.filename).slice().reverse();
  const orderedDecks = [...unpublished, ...published];

  const deckItems = orderedDecks.map(d => {
    // ★ カード本体を未読み込みのデッキ（公開デッキで cardsLoaded=false）は
    //   d.cards が空のままなので、「わからない」バッジは読み込み後にしか出せない。
    //   ここでは読み込み済みの場合だけ計算する。
    // ★ 問題数は常にサーバー側の count（軽量メタ情報）を優先して表示する。
    //   d.cards はカード本体が未読み込みの間は空配列なので、そちらを見てはいけない。
    //   （pubBadge・unsureBadge の判定でも使うため、先に計算しておく）
    const questionCount = d.filename ? (d.count ?? d.cards.length) : d.cards.length;
    let unsureBadge = '';
    {
      const unsureSet   = getUnsureSet(d.id);
      // ★ カード本体が未読み込みの間は、わからない記録の件数で暫定表示する（読み込み後に正確な値へ置換）。
      //   これで一覧を開いた瞬間にバッジが出る（本体の取得完了を待たない）
      const unsureCount = d.cardsLoaded === false
        ? Math.min(unsureSet.size, d.count ?? Infinity)
        : d.cards.filter(c => unsureSet.has(cardKey(c))).length;
      unsureBadge = unsureCount > 0 ? `<span class="unsure-badge">${Icons.cmHtml('bookmark', {size:13})} ${unsureCount}</span>` : '';
    }
    // ★ 追加：プレイの進捗（青＝プレイ中＝続きから再開できる下書きあり、
    //   緑＝完了＝最後まで学習し終えた記録あり）を、ホーム画面の「プレイ中の
    //   デッキ」カードと同じ見た目（カード左端の色付きライン）で示す。
    //   ホームの「プレイ中/プレイ済み」欄は直近1週間だけの表示だが、こちらは
    //   一覧の各デッキに常時つく表示なので、期間で消さず記録がある限りずっと表示する。
    //   両方の記録がある場合は「今まさに再開できる」方を優先してプレイ中を表示する。
    const studyProgress  = loadStudyProgress(false, d.id);
    const studyCompleted = loadCompletionRecord(false, d.id);
    // ★ バグ修正：クラス名は「学習画面の完走演出」用の既存`.study-done`と衝突しない
    //   専用名（deck-status-*）にしてある（Cardmaker.css側の同コメント参照）。
    const studyStatusClass = studyProgress ? ' deck-status-doing' : studyCompleted ? ' deck-status-done' : '';
    // ★ 公開状態バッジ：作成中／非公開／公開済み／未完成 のいずれか1つだけを表示する。
    //   （以前は「公開済み」と「未完成」を別々のバッジとして両方表示していたが、
    //   分かりにくいので同じ場所に1つだけ出すよう統合した）
    //   ★ 修正：以前は「サーバー登録済み・カード0枚」の場合だけを「作成中」と判定していたため、
    //     まだ一度も「公開して保存」（＝完成／未完成の選択）を経ていないデッキでも、
    //     ただの「保存」ボタンでカードを追加しただけで questionCount>0 になった途端に
    //     「未完成」バッジへ変わってしまっていた（＝「保存しただけなのに未完成と表示される」不具合）。
    //     ここでは d.notYetPublished（＝一度も明示的な「公開して保存」を経ていないかどうか）を
    //     カード枚数に関係なく最優先で判定し、以下の3段階に整理する。
    //     ・「保存」ボタンを押しただけ（公開フローを一度も経ていない）　　　　→ 常に「作成中」
    //     ・「公開して保存」で「未完成として公開する」を選んだことがある　　　→ 「未完成」
    //     ・「公開して保存」で「完成として公開する」を選んだ（その後の状態） → 「公開済み」
    const pubBadge = !d.filename
      ? (d.planPublish !== false
          ? `<span class="pub-badge inprogress">${Icons.html('dot', {size:13})} 作成中</span>`
          : `<span class="pub-badge local">${Icons.html('dot', {size:13})} 非公開</span>`)
      : (d.notYetPublished !== false)
        ? `<span class="pub-badge inprogress">${Icons.html('dot', {size:13})} 作成中${d.published_by ? `（${esc(d.published_by)}）` : ''}</span>`
        : d.incomplete
          ? `<span class="pub-badge draft">${Icons.html('dot', {size:13})} 未完成${d.published_by ? `（${esc(d.published_by)}）` : ''}</span>`
          : `<span class="pub-badge published">${Icons.html('dot', {size:13})} 公開済み${d.published_by ? `（${esc(d.published_by)}）` : ''}</span>`;
    // ★ クイズ過去問デッキだと分かるようにバッジを付ける（プレイ時の挙動が通常の
    //   フラッシュカードと違う＝一人用選択式モードになるため。編集もできない）。
    //   ★ 修正（2026/08/21）：以前はフォルダの位置（isDeckInFolderScope）で判定して
    //   いたが、他のフォルダへ移動できるようにしたのに合わせ、デッキ自身が持つ
    //   quizArchiveフラグ（フォルダを移動しても消えない）で判定するよう変更した。
    //   バッジの文言も「過去問」→「クイズ過去問」に変更（フォルダ名と揃えた）。
    const quizArchiveBadge = d.quizArchive
      ? `<span class="pub-badge archive">${Icons.html('dot', {size:13})} クイズ過去問</span>` : '';
    // ★ 追加：多肢選択デッキ（choiceMode有り）にも、同じ理由で分かるようにバッジを付ける
    //   （「クイズ過去問」フォルダの中でなくてもプレイ時は一人用選択式モードになるため）
    //   ★ quizArchiveBadge と意味が重複するため、そちらが出る場合はこちらは出さない。
    //   ★ 単一/複数は問題ごとに違いうるためデッキ単位では区別せず、常に「選択式」とだけ表示する。
    //   ★ 変更：カードの種別ごとの枚数（deckCardTypeCounts。未読み込みならサーバー索引の card_types）から
    //   「選択式」（全部が選択式）／「並び替え」（全部が並び替え）／「並び替えあり」（通常・選択式に混ざる）／
    //   「混在」（通常と選択式が混ざる）を出し分ける。枚数が分からない旧データは従来どおり choiceMode で判定する。
    const typeCounts = deckCardTypeCounts(d);
    let typeBadgeLabel = '';
    if (typeCounts) {
      const kinds = ['normal', 'choice', 'order'].filter(k => typeCounts[k] > 0);
      if (kinds.length === 1 && kinds[0] === 'choice') typeBadgeLabel = '選択式';
      else if (kinds.length === 1 && kinds[0] === 'order') typeBadgeLabel = '並び替え';
      else if (kinds.includes('order')) typeBadgeLabel = '並び替えあり';
      else if (kinds.length > 1) typeBadgeLabel = '混在';
    } else if (d.choiceMode) {
      typeBadgeLabel = '選択式';
    }
    const choiceModeBadge = (!quizArchiveBadge && typeBadgeLabel)
      ? `<span class="pub-badge archive">${Icons.html('dot', {size:13})} ${typeBadgeLabel}</span>` : '';
    // ★ カード本体が未読み込みの間、プレイ／編集ボタンを押した瞬間に
    //   ネットワーク取得が走ることをユーザーに知らせるためのローディング表示。
    const isLoadingThis = loadingDeckIds.has(d.id);
    // ★ 追加：「作成中」（＝まだ一度も公開して保存していない）状態のデッキはプレイできないようにする。
    //   編集（openEditDeck / openDeckMenu）はこのフラグを見ないので、作成中でも引き続き編集は可能。
    const isInProgress = !d.filename ? (d.planPublish !== false) : (d.notYetPublished !== false);
    const playDisabled = questionCount === 0 || isLoadingThis || isInProgress;
    // ★ 科目名をタイトルの上に小さく表示する。表示名側に重複しないよう、
    //   デッキ名の先頭に「科目名 」が含まれる場合はそれを取り除いて表示する。
    const subjectLabel = d.subject
      ? `<div class="deck-card-subject">${esc(d.subject)}</div>` : '';
    const displayName = (d.subject && d.name.startsWith(d.subject + ' '))
      ? d.name.slice(d.subject.length + 1) : d.name;
    // ★ 並び順のキー：公開済みデッキは全員が同じ filename を持つので、それを共有キーにする。
    //   未公開（自分だけの下書き）デッキは他人には見えないデータなので、他の端末とは
    //   絶対に一致しないローカル専用キー（localdeck:）にし、サーバーには送らない。
    const orderKey = d.filename ? `deck:${d.filename}` : `localdeck:${d.id}`;

    // ★ 追加：クイズ用デッキ選択モードでは、プレイ/メニューボタンの代わりに
    //   カード全体をタップして選択できるチェックボックスUIにする。
    if (pickMode) {
      const eligible = isDeckQuizPickable(d);
      const impliedByAncestor = pickFolderAncestorSelected(d.folderId || null);
      const disabled = !eligible || impliedByAncestor;
      const checked = pickedDeckIds.has(d.id) || impliedByAncestor;
      const cbClass = disabled ? 'pick-checkbox disabled' : (checked ? 'pick-checkbox checked' : 'pick-checkbox');
      const ineligibleNote = !eligible
        ? `<div class="deck-card-note-ineligible">クイズには使えません（非公開・作成中のデッキ）</div>` : '';
      return { key: orderKey, html: `
    <div class="deck-card${disabled && !checked ? ' pick-disabled' : ''}" data-key="${orderKey}" onclick="togglePickDeck('${d.id}', event)">
      <div class="${cbClass}">${checked ? Icons.html('check', {size:12}) : ''}</div>
      <div class="deck-card-info">
        ${subjectLabel}
        <div class="deck-card-title">${esc(displayName)}</div>
        <div class="deck-card-meta">
          ${questionCount} 問
          ${pubBadge}
          ${quizArchiveBadge}
          ${choiceModeBadge}
          ${unsureBadge}
        </div>
        ${ineligibleNote}
      </div>
    </div>` };
    }

    // ★ 追加：デッキの説明（設定されている場合だけ、1行に省略して表示）
    const deckDescLine = d.description
      ? `<div class="deck-card-desc">${esc(d.description)}</div>` : '';
    return { key: orderKey, html: `
    <div class="deck-card${studyStatusClass}" data-key="${orderKey}">
      <div class="deck-card-info">
        ${subjectLabel}
        <div class="deck-card-title">${esc(displayName)}</div>
        <div class="deck-card-meta">
          ${questionCount} 問
          ${pubBadge}
          ${quizArchiveBadge}
          ${choiceModeBadge}
          ${unsureBadge}
        </div>
        ${deckDescLine}
      </div>
      <div class="deck-card-actions">
        <button class="btn btn-blue btn-sm" onclick="openPlayMode('${d.id}')"
          ${playDisabled?'disabled':''}>${isLoadingThis ? '<span class="bb-spin"></span>読み込み中…' : '▶ プレイ'}</button>
        <button class="icon-btn" onclick="openDeckMenu('${d.id}')" title="メニュー" ${isLoadingThis?'disabled':''}>${Icons.html('edit', {size:14})}</button>
      </div>
    </div>` };
  });

  // ★ フォルダ・デッキを合わせ、保存済みの並び順（ユーザーがドラッグして決めた順）があれば適用する
  const combinedItems = applySavedListOrder([...folderItems, ...deckItems], currentFolderId);
  // ★ 追加：最終防御として、万一同じキー（＝同じデッキ／フォルダ）が
  //   何らかの理由で2件並んでしまっていても、ここで必ず1件だけに絞ってから描画する。
  //   （並び順マージ処理などに未知の不具合があっても、画面上の「見た目の複製」だけは常に防げるようにする）
  const seenKeys = new Set();
  const dedupedItems = combinedItems.filter(it => {
    if (seenKeys.has(it.key)) return false;
    seenKeys.add(it.key);
    return true;
  });
  grid.innerHTML = dedupedItems.map(it => it.html).join('');
  if (pickMode) updatePickBar();
}

// ── パンくずリスト ────────────────────
function renderBreadcrumb() {
  const bar = document.getElementById('folder-breadcrumb');
  const descBox = document.getElementById('folder-desc');
  if (!currentFolderId) {
    bar.style.display = 'none'; bar.innerHTML = '';
    descBox.style.display = 'none'; descBox.textContent = '';
    return;
  }
  const chain = [];
  let cur = folders.find(f => f.id === currentFolderId);
  while (cur) { chain.unshift(cur); cur = folders.find(f => f.id === cur.parentId); }
  bar.style.display = 'flex';
  bar.innerHTML = `<span class="crumb" onclick="openFolder(null)">${Icons.html('home', {size:14})} ホーム</span>` +
    chain.map(f => `<span class="crumb-sep">/</span><span class="crumb" onclick="openFolder('${f.id}')">${esc(f.name)}</span>`).join('');
  // ★ 追加：今開いているフォルダ自身に説明が設定されていれば表示する
  //   （textContentで入れるのでescは不要＝ユーザー入力をHTMLとして解釈させない）
  const currentFolder = folders.find(f => f.id === currentFolderId);
  if (currentFolder && currentFolder.description) {
    descBox.textContent = currentFolder.description;
    descBox.style.display = '';
  } else {
    descBox.style.display = 'none'; descBox.textContent = '';
  }
}

// ★ フォルダの通し名（パンくずと同じ辿り方）を「/」区切りの文字列にして返す。
//   検索画面で「今どこを検索しているか」を表示するのに使う。null＝ホーム全体。
function folderPathLabel(folderId) {
  if (!folderId) return null;
  const chain = [];
  let cur = folders.find(f => f.id === folderId);
  while (cur) { chain.unshift(cur); cur = folders.find(f => f.id === cur.parentId); }
  return chain.map(f => f.name).join(' / ');
}

// ============================================================
//  ★ 単語検索（screen-search）は Cardmaker-search.js に分離した
//  ─────────────────────────────────────────────
//  一覧の初期表示には不要な機能なので、実体は別ファイルに移し、
//  loadChunksInBackground()（後述）が初期表示後にバックグラウンドで
//  読み込む。ここに残す openSearchScreen / onSearchInput は、HTML側の
//  onclick/oninput から直接呼ばれる入口（Cardmaker.html）が、万一まだ
//  読み込みが間に合っていないタイミングで呼ばれても壊れないための
//  薄いプロキシ。チャンク読み込みが終わると同名の本物の関数で
//  上書きされるので、これらのプロキシは実質「読み込みを待つだけ」になる。
async function openSearchScreen() {
  await loadChunkWithFeedback('search', '/Cardmaker-search.js');
  return openSearchScreen(); // ★ この時点では本物の実装に差し替わっている
}
function onSearchInput() {
  loadChunk('search', '/Cardmaker-search.js').then(() => onSearchInput());
}

// ── プレイ中（続きから再開できる）デッキ・フォルダ ────────────────────
//   ★ 追加：localStorage に保存されている学習進捗（cm_progress_deck_ / cm_progress_folder_）を
//     すべて拾い出し、まだ存在するデッキ・フォルダに紐づくものだけを表示する。
//   scopeFolderId: 表示範囲。null ならホーム（アプリ全体）、フォルダidならそのフォルダ配下（サブフォルダ含む）のみ。
function getInProgressItems(scopeFolderId) {
  const items = [];
  for (const key of Object.keys(studyDataCache.progress)) {
    let isFolder, id;
    if (key.startsWith('deck:'))        { isFolder = false; id = key.slice('deck:'.length); }
    else if (key.startsWith('folder:')) { isFolder = true;  id = key.slice('folder:'.length); }
    else continue;

    const data = loadStudyProgress(isFolder, id);
    if (!data) continue; // 壊れている・空のデータは無視

    if (isFolder) {
      const folder = folders.find(f => f.id === id);
      if (!folder) continue; // フォルダが削除済みなら無視
      if (!isFolderInFolderScope(id, scopeFolderId)) continue; // ★ 表示範囲外なら除外
      items.push({ isFolder: true, id, name: folder.name, subject: '', icon: Icons.cmHtml('folder', {size:16}),
        idx: data.idx, total: data.order.length, updatedAt: data.updatedAt || 0 });
    } else {
      // ★ 修正（バグ修正）：キーの中身（id）は、公開済みデッキなら
      //   studyDataDeckKey()（＝deck.filename）、下書きなら'local:'+deck.id。
      //   どちらも「そのままdeck.idと一致する」わけではないため、
      //   d.id === id で探すと常に見つからず（＝一覧が丸ごと出ない）
      //   バグになっていた（34a4522でキーの発行側だけ変更し、この読み出し側の
      //   対応漏れ、2026/08/17〜）。studyDataDeckKey()で逆引きする。
      const deck = decks.find(d => studyDataDeckKey(d) === id);
      if (!deck) continue; // デッキが削除済みなら無視
      if (!isDeckInFolderScope(deck.id, scopeFolderId)) continue; // ★ 表示範囲外なら除外
      // ★ デッキ一覧のカードと同じく、科目名をタイトルの上に分けて表示する
      const displayName = (deck.subject && deck.name.startsWith(deck.subject + ' '))
        ? deck.name.slice(deck.subject.length + 1) : deck.name;
      items.push({ isFolder: false, id: deck.id, name: displayName, subject: deck.subject || '', icon: Icons.html('cardmaker', {size:16}),
        idx: data.idx, total: data.order.length, updatedAt: data.updatedAt || 0 });
    }
  }
  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const recentItems = items.filter(it => (now - it.updatedAt) <= ONE_WEEK_MS); // ★ 追加：直近1週間以内にプレイしたものだけに絞る
  recentItems.sort((a, b) => b.updatedAt - a.updatedAt); // 新しく学習していた順
  return recentItems;
}

function renderInProgressUI() {
  const section = document.getElementById('inprogress-section');
  const scroll  = document.getElementById('inprogress-scroll');
  if (section && scroll) {
    // ★ ホームでは全体、フォルダ内ではそのフォルダ配下（サブフォルダ含む）だけに絞って表示する
    const items = getInProgressItems(currentFolderId);
    if (!items.length) {
      section.style.display = 'none'; scroll.innerHTML = '';
    } else {
      section.style.display = 'block';
      scroll.innerHTML = items.map(it => {
        const pct = Math.max(0, Math.min(100, Math.round(((it.idx) / it.total) * 100)));
        return `
        <div class="inprogress-card" onclick="resumeFromHome(${it.isFolder}, '${it.id}')">
          ${it.subject ? `<div class="inprogress-subject">${esc(it.subject)}</div>` : ''}
          <div class="inprogress-title">${it.icon} ${esc(it.name)}</div>
          <div class="inprogress-meta">${it.idx + 1} / ${it.total} 問</div>
          <div class="inprogress-bar-track"><div class="inprogress-bar-fill" style="width:${pct}%"></div></div>
          <div class="inprogress-resume-btn">${Icons.cmHtml('play', {size:14})} 続きから</div>
        </div>`;
      }).join('');
    }
  }
  renderCompletedUI(); // ★ 追加：プレイ済み（完了）欄も同時に更新する
}

// ── プレイ済み（完了した）デッキ・フォルダ ────────────────────
//   ★ 追加：localStorage に保存されている完了記録（cm_completed_deck_ / cm_completed_folder_）を
//     すべて拾い出し、まだ存在するデッキ・フォルダに紐づく直近1週間以内のものだけを表示する。
//   scopeFolderId: 表示範囲。null ならホーム（アプリ全体）、フォルダidならそのフォルダ配下（サブフォルダ含む）のみ。
function getCompletedItems(scopeFolderId) {
  const items = [];
  for (const key of Object.keys(studyDataCache.completed)) {
    let isFolder, id;
    if (key.startsWith('deck:'))        { isFolder = false; id = key.slice('deck:'.length); }
    else if (key.startsWith('folder:')) { isFolder = true;  id = key.slice('folder:'.length); }
    else continue;

    const data = loadCompletionRecord(isFolder, id);
    if (!data) continue; // 壊れている・空のデータは無視

    if (isFolder) {
      const folder = folders.find(f => f.id === id);
      if (!folder) continue; // フォルダが削除済みなら無視
      if (!isFolderInFolderScope(id, scopeFolderId)) continue; // ★ 表示範囲外なら除外
      items.push({ isFolder: true, id, name: folder.name, subject: '', icon: Icons.cmHtml('folder', {size:16}),
        total: data.total, completedAt: data.completedAt });
    } else {
      // ★ 修正（バグ修正）：getInProgressItemsと同じ理由で、d.id === id では
      //   常に見つからず一覧が丸ごと出ないバグになっていた。studyDataDeckKey()
      //   で逆引きする。
      const deck = decks.find(d => studyDataDeckKey(d) === id);
      if (!deck) continue; // デッキが削除済みなら無視
      if (!isDeckInFolderScope(deck.id, scopeFolderId)) continue; // ★ 表示範囲外なら除外
      // ★ デッキ一覧のカードと同じく、科目名をタイトルの上に分けて表示する
      const displayName = (deck.subject && deck.name.startsWith(deck.subject + ' '))
        ? deck.name.slice(deck.subject.length + 1) : deck.name;
      items.push({ isFolder: false, id: deck.id, name: displayName, subject: deck.subject || '', icon: Icons.html('cardmaker', {size:16}),
        total: data.total, completedAt: data.completedAt });
    }
  }
  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const recentItems = items.filter(it => (now - it.completedAt) <= ONE_WEEK_MS); // ★ 直近1週間以内に完了したものだけ
  recentItems.sort((a, b) => b.completedAt - a.completedAt); // 新しく完了した順
  return recentItems;
}

function renderCompletedUI() {
  const section = document.getElementById('completed-section');
  const scroll  = document.getElementById('completed-scroll');
  if (!section || !scroll) return;

  // ★ ホームでは全体、フォルダ内ではそのフォルダ配下（サブフォルダ含む）だけに絞って表示する
  const items = getCompletedItems(currentFolderId);
  if (!items.length) { section.style.display = 'none'; scroll.innerHTML = ''; return; }

  section.style.display = 'block';
  scroll.innerHTML = items.map(it => `
    <div class="completed-card" onclick="replayFromHome(${it.isFolder}, '${it.id}')">
      ${it.subject ? `<div class="completed-subject">${esc(it.subject)}</div>` : ''}
      <div class="completed-title">${it.icon} ${esc(it.name)}</div>
      <div class="completed-meta">${Icons.html('checkCircle', {size:14})} ${it.total} 問 完了</div>
      <div class="completed-replay-btn">${Icons.html('refresh', {size:14})} もう一度プレイ</div>
    </div>`).join('');
}

// ★ 追加：ホーム画面の「プレイ済み」カードをタップしたときに、
//   完了済みなので「続きから」ではなく、通常のプレイモード選択（すべて／わからないだけ等）を開く。
async function replayFromHome(isFolder, id) {
  if (isFolder) {
    await openFolderPlayMode(id);
  } else {
    await openPlayMode(id);
  }
}

// ★ 追加：ホーム画面の「プレイ中のデッキ」カードをタップしたときに、
//   プレイモード選択（すべて／わからないだけ／続きから）を経由せず、
//   直接「続きから」の状態でそのまま学習画面を開く。
async function resumeFromHome(isFolder, id) {
  if (isFolder) {
    const folder = folders.find(f => f.id === id);
    const targetDecks = collectDecksInFolder(id)
      .filter(d => (d.filename ? (d.count ?? d.cards.length) : d.cards.length) > 0);
    if (!targetDecks.length) return;

    loadingFolderIds.add(id);
    renderDeckListUI();
    // ★ プレイ開始時は毎回サーバーの最新カードを取りに行く（force=true）。
    //   キャッシュ済み（cardsLoaded=true）のまま開くと、他の人が直した最新の
    //   修正内容がプレイ画面に反映されない＝「もう直っていたのに気づかず
    //   重複して編集してしまう」事故につながるため。
    // ★ 修正：保留中のサーバー同期を待たずに強制リロードすると、同期前の
    //   古い内容（最悪カード0枚）で上書きされてしまうため、先に待ち合わせる。
    await Promise.all(targetDecks.map(d => waitForPendingSync(d.id)));
    const results = await Promise.all(targetDecks.map(d => ensureDeckCardsLoaded(d.id, true)));
    loadingFolderIds.delete(id);
    renderDeckListUI();

    if (results.some(r => !r.ok)) {
      await showCmAlert({ title: '読み込みに失敗しました', desc: '通信環境を確認してもう一度お試しください。' });
      return;
    }
    folderPlayDecks = targetDecks;
    studyIsFolder = true;
    studyFolderId = id;
    studyDeckId = null;
  } else {
    const deck = decks.find(d => d.id === id);
    if (!deck) return;

    loadingDeckIds.add(id);
    renderDeckListUI();
    // ★ プレイ開始時は毎回サーバーの最新カードを取りに行く（force=true）。理由は上と同じ。
    // ★ 修正：保留中のサーバー同期を待たずに強制リロードすると、同期前の
    //   古い内容（最悪カード0枚）で上書きされてしまうため、先に待ち合わせる。
    await waitForPendingSync(id);
    const result = await ensureDeckCardsLoaded(id, true);
    loadingDeckIds.delete(id);
    renderDeckListUI();

    if (!result.ok) {
      await showCmAlert({ title: '読み込みに失敗しました', desc: '通信環境を確認してもう一度お試しください。' });
      return;
    }
    studyIsFolder = false;
    studyDeckId = id;
  }
  startStudyMode('resume', true); // ★ モーダルを経由しないので、設定の食い違い確認は不要
}

// ── フォルダ間の移動 ──────────────────
function openFolder(id) {
  // ★ 一覧の並び替え（長押しドラッグ）を終えた直後のタップは無視する
  //   （指を離した瞬間に発生するクリックで、意図せずフォルダが開いてしまうのを防ぐ）
  if (Date.now() - cmDragJustEndedAt < 300) return;
  currentFolderId = id;
  renderDeckListUI();
  const body = document.querySelector('#screen-list .cm-scroll-body');
  if (body) body.scrollTop = 0;
}

// ── 追加（デッキ / フォルダ）の選択 ─────
function openAddChoice() { openModal('modal-add-choice'); }
function chooseNewDeck() { closeModal('modal-add-choice'); openNewSet(); }
async function chooseNewFolder() {
  closeModal('modal-add-choice');
  if (folderLevel(currentFolderId) >= MAX_FOLDER_DEPTH) {
    await showCmAlert({
      title: 'フォルダを作成できません',
      desc: `フォルダは${MAX_FOLDER_DEPTH}階層までしか作成できません。`,
    });
    return;
  }
  openFolderNameModal('create', null);
}

// ── フォルダ名の入力（新規作成 / 名前変更） ─
let folderNameMode = 'create'; // 'create' | 'rename'
let folderNameTargetId = null;

function openFolderNameModal(mode, folderId) {
  folderNameMode = mode;
  folderNameTargetId = folderId;
  const input = document.getElementById('folder-name-input');
  const descInput = document.getElementById('folder-desc-input');
  document.getElementById('folder-name-modal-title').textContent =
    mode === 'rename' ? 'フォルダ名を変更' : '新しいフォルダ';
  const targetFolder = mode === 'rename' ? folders.find(f => f.id === folderId) : null;
  input.value = targetFolder?.name || '';
  descInput.value = targetFolder?.description || ''; // ★ 追加：説明欄も一緒に編集する
  folderColorPicked = targetFolder?.color || null;
  renderFolderColorPicker();
  openModal('modal-folder-name');
  setTimeout(() => input.focus(), 150);
}

async function saveFolderName() {
  const input = document.getElementById('folder-name-input');
  const name = input.value.trim();
  if (!name) { shake('folder-name-input'); return; }
  if (await warnIfBugChars(name, 'folder-name-input')) return;
  const description = document.getElementById('folder-desc-input').value.trim(); // ★ 追加
  if (description && await warnIfBugChars(description, 'folder-desc-input')) return;

  const btn = document.querySelector('#modal-folder-name .btn-blue');
  const targetFolder = folderNameMode === 'rename' ? folders.find(f => f.id === folderNameTargetId) : null;
  const body = {
    guild_id: GUILD_ID,
    session_token: getLoginSession()?.session_token, // ★ 追加：変更にはログイン必須
    name,
    description, // ★ 追加：フォルダの説明欄（任意）
    color: folderColorPicked, // ★ 追加：フォルダの色（null=標準）
    parent_id: folderNameMode === 'rename' ? (targetFolder ? targetFolder.parentId : null) : currentFolderId,
    nickname: getLoginSession()?.nickname, // ★ 追加：運用ログの実行者表示用
  };
  if (folderNameMode === 'rename') body.id = folderNameTargetId;

  setBtnLoading(btn, true, '保存中…'); // ★ 修正：単なるdisabledだけでなくスピナーで「処理中」を明示する
  try {
    const res = await fetch(`${API_BASE}save_folder`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
    await fetchAndMergeFolders().catch(() => {}); // 保存自体は成功済み。再取得の失敗で「保存失敗」と誤表示しない
    closeModal('modal-folder-name');
    renderDeckListUI();
  } catch(e) {
    await showCmAlert({ title: 'フォルダの保存に失敗しました', desc: e.message });
  } finally {
    setBtnLoading(btn, false);
  }
}

// ── フォルダメニュー ───────────────────
let folderMenuTargetId = null;
function openFolderMenu(id) {
  folderMenuTargetId = id;
  const f = folders.find(x => x.id === id);
  document.getElementById('folder-menu-name').textContent = f ? f.name : '';
  // ★「クイズ過去問」フォルダ自身はシステムフォルダなので、改名・移動・削除の
  //   操作項目を隠し、代わりに説明だけ表示する（中身の操作は制限しない）。
  const isLocked = id === QUIZ_ARCHIVE_FOLDER_ID;
  document.getElementById('folder-menu-locked-note').style.display = isLocked ? '' : 'none';
  document.getElementById('folder-menu-rename-item').style.display = isLocked ? 'none' : '';
  document.getElementById('folder-menu-move-item').style.display   = isLocked ? 'none' : '';
  document.getElementById('folder-menu-delete-item').style.display = isLocked ? 'none' : '';
  openModal('modal-folder-menu');
}
function folderMenuRename() { closeModal('modal-folder-menu'); openFolderNameModal('rename', folderMenuTargetId); }
function folderMenuMove()   { closeModal('modal-folder-menu'); openMovePicker('folder', folderMenuTargetId); }

async function folderMenuDelete() {
  closeModal('modal-folder-menu');
  const folder = folders.find(f => f.id === folderMenuTargetId);
  if (!folder) return;

  const descIds = folderDescendants(folder.id).map(f => f.id);
  const allFolderIds = [folder.id, ...descIds];
  const targetDecks = decks.filter(d => allFolderIds.includes(d.folderId || null));

  const desc = (targetDecks.length || descIds.length)
    ? `「${folder.name}」を削除すると、中にあるサブフォルダ ${descIds.length} 個とデッキ ${targetDecks.length} 個もすべて削除されます。`
    : `「${folder.name}」を削除しますか？`;
  const ok = await showCmConfirm({
    title: 'フォルダを削除しますか？', desc, okLabel: '削除する', okStyle: 'danger',
  });
  if (!ok) return;

  // 公開済みデッキはサーバー側からも削除する。ただし作成者本人以外の
  // デッキが混ざっている場合、そのデッキだけはサーバー側でブロックされる
  // （creator_approval_required）。以前はこのレスポンスを見ずに常に
  // フォルダ本体まで削除してしまい、「フォルダは消えたのに中の他人の
  // デッキだけ孤立して残る」という不整合が起きていた。1つでもブロック
  // されたら、フォルダ自体の削除も含めて中断する（既に削除できた分だけは
  // ローカルにも反映する）。
  const deletedDecks = [];
  const blockedDecks = [];
  for (const d of targetDecks) {
    if (!d.filename) { deletedDecks.push(d); continue; } // 非公開（ローカルのみの下書き）はそのまま対象
    try {
      const res = await fetch(`${API_BASE}delete_cards`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, filename: d.filename, nickname: getLoginSession()?.nickname }),
      });
      const data = await res.json();
      if (data.ok) deletedDecks.push(d);
      else blockedDecks.push({ deck: d, error: data.error });
    } catch(e) {
      blockedDecks.push({ deck: d, error: e.message });
    }
  }

  if (deletedDecks.length) {
    const removedIds = new Set(deletedDecks.map(d => d.id));
    decks = decks.filter(d => !removedIds.has(d.id));
    saveDecks(decks);
  }

  if (blockedDecks.length) {
    const notOwned = blockedDecks.filter(b => b.error === 'creator_approval_required');
    if (notOwned.length) {
      const names = notOwned.map(b => `「${b.deck.name}」`).join('、');
      await showCmAlert({
        title: 'フォルダを削除できませんでした',
        desc: `${names} は他の人が作成したデッキのため、フォルダごとは削除できません。個別にデッキメニューの「デッキを削除する」から削除を依頼してください。`,
      });
    } else {
      await showCmAlert({ title: '一部のデッキの削除に失敗しました', desc: 'フォルダの削除を中断しました。もう一度お試しください。' });
    }
    renderDeckListUI();
    return;
  }

  // フォルダ自体もサーバー（みんなで共有）から削除
  try {
    const res = await fetch(`${API_BASE}delete_folder`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, id: folder.id, nickname: getLoginSession()?.nickname }), signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
  } catch(e) {
    await showCmAlert({ title: 'サーバーからのフォルダ削除に失敗しました', desc: e.message });
    return;
  }

  if (allFolderIds.includes(currentFolderId)) currentFolderId = folder.parentId || null;
  await fetchAndMergeFolders().catch(() => {});
  renderDeckListUI();
}

// ── 移動先の選択（デッキ / フォルダ 共通） ─
let movePickerKind = null;   // 'deck' | 'folder'
let movePickerTargetId = null;

function openMovePicker(kind, id) {
  movePickerKind = kind;
  movePickerTargetId = id;
  document.getElementById('move-picker-title').textContent =
    kind === 'folder' ? 'フォルダの移動先' : 'デッキの移動先';
  renderMovePickerList();
  openModal('modal-move-picker');
}

function renderMovePickerList() {
  const list = document.getElementById('move-picker-list');
  const currentParent = movePickerKind === 'deck'
    ? (decks.find(d => d.id === movePickerTargetId)?.folderId || null)
    : (folders.find(f => f.id === movePickerTargetId)?.parentId || null);

  // ★ 移動可否の判定は種類ごとに分ける（フォルダは階層数チェック＋「クイズ過去問
  //   フォルダの外へは出せない」を含む canMoveFolderTo、デッキは今のところ
  //   制限の無い canMoveDeckTo）。
  const canMoveTo = movePickerKind === 'folder'
    ? (targetId) => canMoveFolderTo(movePickerTargetId, targetId)
    : (targetId) => canMoveDeckTo(movePickerTargetId, targetId);

  const rows = [];
  // ★ アイコン（固定HTML）とラベル（フォルダ名＝ユーザー入力）を分けて持たせ、
  //   ラベル側だけをesc()に通す（icon側を一緒にesc()すると<svg>タグ自体が
  //   文字列としてエスケープされてしまい描画できなくなるため）。
  rows.push({ id: null, icon: Icons.html('home', {size:14}), label: 'ルート', level: 0, disabled: !canMoveTo(null) });

  function walk(parentId, level) {
    folderChildren(parentId).forEach(f => {
      const disabled = !canMoveTo(f.id);
      rows.push({ id: f.id, icon: Icons.cmHtml('folder', {size:14}), label: f.name, level, disabled });
      walk(f.id, level + 1);
    });
  }
  walk(null, 1);

  list.innerHTML = rows.map(r => {
    const isCurrent = r.id === currentParent;
    const cls = 'move-picker-row'
      + (r.disabled ? ' disabled' : '')
      + (isCurrent ? ' current' : '');
    const idAttr = r.id === null ? 'null' : `'${r.id}'`;
    const clickAttr = r.disabled ? '' : ` onclick="selectMoveTarget(${idAttr})"`;
    return `<div class="${cls}" style="padding-left:${8 + Math.min(r.level, 6) * 18}px"${clickAttr}>${r.icon} ${esc(r.label)}${isCurrent ? ' <span class="move-picker-current-tag">現在</span>' : ''}</div>`;
  }).join('');
}

async function selectMoveTarget(targetId) {
  closeModal('modal-move-picker');

  if (movePickerKind === 'deck') {
    const d = decks.find(x => x.id === movePickerTargetId);
    if (!d || !canMoveDeckTo(d.id, targetId)) return;

    // ★ 修正：公開済みデッキを移動する前に、必ずサーバーから最新のカード本体を
    //   取り直す。失敗時は loadDeckCardsWithRecovery が再試行・強制続行の
    //   選択肢を提示するので、移動できないまま詰むことはない。
    if (d.filename) {
      const loaded = await loadDeckCardsWithRecovery(d.id);
      if (!loaded) return; // ユーザーが「やめる」を選んだ場合は移動しない
    }

    d.folderId = targetId;
    saveDecks(decks);
    renderDeckListUI();
    // ★ 公開済みデッキはサーバー側（みんなの共有フォルダ情報）にも反映する
    if (d.filename) {
      const ok = await queueSyncDeckToServer(d);
      if (!ok) showBanner('サーバーへの移動の反映に失敗しました（ローカルには保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    }
    return;
  }

  // フォルダの移動（みんなで共有）
  const f = folders.find(x => x.id === movePickerTargetId);
  if (!f || !canMoveFolderTo(f.id, targetId)) return;
  try {
    const res = await fetch(`${API_BASE}save_folder`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, id: f.id, name: f.name, parent_id: targetId, nickname: getLoginSession()?.nickname }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
    await fetchAndMergeFolders().catch(() => {});
    renderDeckListUI();
  } catch(e) {
    await showCmAlert({ title: 'フォルダの移動に失敗しました', desc: e.message });
  }
}

// ★ list_cards（軽量メタ情報のみ）を取得して decks にマージする共通処理（画面描画はしない）
//   ─────────────────────────────────────────────
//   以前はここで全デッキの cards 本体（画像含む）を丸ごと取得していたため、
//   デッキ数や画像が増えるほど一覧表示が遅くなっていた。
//   現在の list_cards はカード本体を含まない軽量なメタ情報（name/count/subject/
//   folder_id/published_by/incomplete など）だけを返すので、一覧表示はすぐに終わる。
//   カード本体は、デッキを実際に開く（プレイ／編集）ときに
//   ensureDeckCardsLoaded() で個別に取得する。
// ★ 一覧（list_cards）を一度でも取得・反映できたか。失敗したままハッシュ比較の
//   「初回は保存だけ」に進むと、サーバー側が変わるまで二度と取り直されなくなるため、
//   このフラグが false の間は更新チェック側が必ず取り直す。
let decksSynced = false;
async function fetchAndMergeDecks() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000); // 5秒→15秒（遅い回線で失敗し続けないよう延長）
  // ★ cache: 'no-store' を追加：これが無いと、Chromeなどのブラウザが
  //   list_cards のレスポンスをキャッシュしてしまい、新規作成・公開した
  //   カードが自分の端末の一覧にすぐ反映されないことがあるため。
  const session = getLoginSession();
  const res  = await fetch(`${API_BASE}list_cards?guild_id=${GUILD_ID}`, {
    signal: controller.signal, cache: 'no-store',
    headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
  });
  clearTimeout(timer);
  const txt = await res.text();
  const data = JSON.parse(txt);
  if (!data.ok) throw new Error(data.error || 'list_cards failed'); // 失敗は呼び出し側で再試行できるよう例外にする
  const fetched = data.sets.map(s => {
    // ★ filenameが未記録のローカル下書き（登録直後でfilenameの保存が間に合っていない等）も
    //   同名なら同じデッキとして引き継ぐ（引き継がないとidが変わり「作成中」状態が失われる）。
    //   ただし他人が同名のデッキを公開した場合に取り違えないよう、「自分が登録したばかりの
    //   空の作成中デッキ」（0枚・未完成・公開者が自分）に限る。
    const myNick = getLoginSession()?.nickname;
    const existing = decks.find(d => d.filename === s.filename)
      || (s.count === 0 && s.incomplete && myNick && s.published_by === myNick
          ? decks.find(d => !d.filename && d.planPublish && d.name === s.name) : undefined);
    // ★ この端末で既にカード本体を読み込み済みなら、それを引き継いで再取得を省く。
    //   未読み込みなら空配列のままにし、開いたときに取得する。
    // ★ 修正：ただし、サーバー側の最新枚数（s.count）がこの端末にキャッシュ済みの
    //   枚数より減っている場合は引き継がない。他の人がデッキを編集して枚数を
    //   減らした後、この端末でキャッシュ（多い方の枚数）を持ち越し続けると、
    //   ensureDeckCardsLoaded() の件数不一致セーフティ（減っていたら異常とみなす）が
    //   「一度読み込んだ枚数」を基準にしたまま二度と満たされなくなり、
    //   そのデッキが（本当は正常なのに）永久に開けなくなってしまう。
    //   減っていた場合は未読み込み扱いに戻し、次に開いたときに必ずサーバーから
    //   最新を取り直させることで、この「詰み」を防ぐ。
    // ★ 追加：まだサーバーへ反映できていない手元の追加分（CSV一括読み込み直後など）が
    //   ある間、または今まさにそのデッキを編集中の間は、「サーバーの枚数が少ない」
    //   ことを“古いキャッシュ”と誤判定してカードを空に戻さない。
    //   （戻してしまうと、そのまま「保存」した時に空の内容でサーバーを上書きして
    //   取り込んだカードが消える）
    const hasUnsyncedLocal = !!existing && (
      deckSyncDirty.has(existing.id)
      || (existing.id === currentDeckId
          && document.querySelector('.screen.active')?.id === 'screen-edit'));
    const cachedIsStale = existing && existing.cardsLoaded && !hasUnsyncedLocal
      && typeof s.count === 'number' && s.count < serverPayloadCards(existing, true).length;
    const keepLoadedCards = existing && existing.cardsLoaded && !cachedIsStale;
    return {
      id: existing ? existing.id : genId(),
      name: s.name,
      cards: keepLoadedCards ? existing.cards : [],
      cardsLoaded: !!keepLoadedCards,
      filename: s.filename,
      count: s.count,
      // ★ 漢字デッキかどうか。サーバーが返さない場合は、この端末に残っている値を引き継ぐ
      kanjiMode: s.kanji_mode || (existing && existing.kanjiMode) || null,
      choiceMode: s.choice_mode || null, // ★ 多肢選択デッキかどうか（旧データの互換のため "single"/"multi" 文字列も truthy として扱う）
      cardTypes: (s.card_types && typeof s.card_types === 'object') ? s.card_types : null, // ★ 追加：種別ごとの枚数（バッジ表示用）
      // ★ 追加（2026/08/21）：クイズ過去問デッキかどうか。以前はフォルダの位置
      //   （isDeckInFolderScope）だけで判定していたが、外のフォルダへ移動できる
      //   ようにしたため、デッキ自身が持つこのフラグ（サーバー側で維持される。
      //   save_cards参照）で判定する。
      quizArchive: !!s.quiz_archive,
      subject: s.subject || (existing && existing.subject) || null,
      description: s.description || (existing && existing.description) || null, // ★ 追加：デッキの説明欄（任意）
      published_by: s.published_by || (existing && existing.published_by) || null,
      // ★ 未完成フラグはサーバー側の索引（list_cards）にも保存されるようになったため、
      //   他人の端末でも同じ表示になるようサーバー値を信頼する。
      incomplete: !!s.incomplete,
      // ★ 追加：「作成中」（＝一度も公開して保存を経ていない）かどうかは、サーバー側には
      //   保存されていないローカル限定の状態なので、この端末に記録が残っていればそれを
      //   引き継ぐ。記録が無い（＝他人の端末で初めて見るデッキ）場合は、サーバー登録直後の
      //   カード0枚のまま（旧来の判定基準）だけを「作成中」とみなし、それ以外は
      //   既に公開済みとして扱う（誤って永久に「未完成」表示から動けなくなるのを防ぐため）。
      // ★ サーバーが「完成」(incomplete=false)と報告しているデッキは、別端末や共同編集者が公開した
      //   場合でも「作成中」のまま残らないよう、ローカルの記録より優先して公開済みとする。
      notYetPublished: !!s.incomplete && (existing && typeof existing.notYetPublished === 'boolean'
        ? existing.notYetPublished
        : (s.count === 0)),
      // ★ フォルダ所属はサーバー側が正（みんなで共有）。
      //   has_folder_id が true の場合は、folder_id が null（＝ルート）であっても
      //   それをそのまま信頼する（＝ルートへ移動されたことを正しく反映する）。
      //   has_folder_id が false の場合だけ、まだこの機能に未対応の古いデータなので
      //   ローカルに残っている値をフォールバックとして使う。
      folderId: s.has_folder_id
        ? (s.folder_id || null)
        : (existing ? (existing.folderId || null) : null),
    };
  });
  const publishedIds = new Set(fetched.map(f => f.id));
  // ★ ローカル限定デッキ（未公開）は常にカード本体を持っているので cardsLoaded=true 扱い
  const localOnly = decks.filter(d => !d.filename && !publishedIds.has(d.id))
    .map(d => ({ ...d, cardsLoaded: true }));
  decks = [...localOnly, ...fetched];
  saveDecks(decks);
  decksSynced = true;
  return { changed: true, txt };
}

// ★ 公開済みデッキのカード本体（問題・解答・画像など）を、必要になった時点で取得する。
//   ・ローカル限定（未公開）デッキは常にカードを保持しているので何もしない。
//   ・既に読み込み済み（cardsLoaded=true）でも、force=true が指定された場合は
//     必ずサーバーから最新を取り直す（他の人が後から編集・移動している可能性があるため）。
//   ・取得中は loadingDeckIds に id を入れて一覧を再描画し、「読み込み中…」を表示する。
const bgLoadingDeckIds = new Set(); // 裏の先読み中のデッキ（スピナーは出さず、重複取得の防止だけに使う）
let loadingDeckIds = new Set();
// ★ 戻り値を { ok: true } | { ok: false, reason: 'network' | 'mismatch' | 'not_found', ... } に変更。
//   単純な true/false ではなく「なぜ失敗したか」を区別できるようにし、
//   呼び出し側で「再試行」「強制的に空のまま開く」などの回復手段を提示できるようにする。
// ★ 修正：デッキを開く際のタイムアウトを防ぐための調整。
//   ・画像を多く含む大きなデッキや、通信環境が悪い状況では、以前の8秒という
//     タイムアウト時間だと正常に取得できているのに間に合わず「読み込みに
//     失敗しました」と表示されてしまうことがあった。
//   ・タイムアウト時間を余裕を持たせつつ、さらに一度だけ自動で（ユーザーに
//     気づかれないよう静かに）再試行してから失敗として扱うようにすることで、
//     一時的な通信の遅延・瞬断だけでは失敗扱いにならないようにする。
//   ★ さらに修正：それでもカード枚数がとても多いデッキだけ、20秒固定では
//     間に合わず読み込みに失敗することがあったため、固定値ではなく
//     「カード枚数が多いデッキほどタイムアウトを延ばす」方式にする
//     （list_cards のメタ情報で分かっている枚数を基準にする。枚数が
//     不明なとき・少ないときは従来通り基本値のまま）。青天井にはせず、
//     上限（DECK_LOAD_MAX_TIMEOUT_MS）を設けて壊れたデッキ等で
//     いつまでも待たされ続けることは防ぐ。
const DECK_LOAD_BASE_TIMEOUT_MS = 20000; // 8秒 → 20秒に延長（基本値）
const DECK_LOAD_PER_CARD_MS     = 150;   // カード1枚につき+150ms延長
const DECK_LOAD_MAX_TIMEOUT_MS  = 90000; // 上限90秒

function deckLoadTimeoutMs(expectedCount) {
  if (!expectedCount || expectedCount <= 0) return DECK_LOAD_BASE_TIMEOUT_MS;
  const extended = DECK_LOAD_BASE_TIMEOUT_MS + expectedCount * DECK_LOAD_PER_CARD_MS;
  return Math.min(DECK_LOAD_MAX_TIMEOUT_MS, extended);
}

async function fetchCardSetOnce(filename, timeoutMs = DECK_LOAD_BASE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}get_card_set?guild_id=${GUILD_ID}&filename=${encodeURIComponent(filename)}`, {
      signal: controller.signal, cache: 'no-store',
      headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
    return data;
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
}

// ★ background=true: ユーザーが押したわけではない裏の先読み。読み込み中の印（プレイボタンのスピナー）は出さない
async function ensureDeckCardsLoaded(deckId, force = false, background = false) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck) return { ok: false, reason: 'not_found' };
  if (!deck.filename) { deck.cardsLoaded = true; return { ok: true }; }
  if (deck.cardsLoaded && !force) return { ok: true };

  // ★ 直前まで一覧（list_cardsのメタ情報）で分かっていた問題数を控えておく。
  //   これと比べて、実際に取得できたカード数が不自然に少なければ
  //   「サーバーはok:trueを返したが、実は異常な状態だった」とみなして
  //   失敗扱いにする（＝空データでdeck.cardsを上書きしない）ための安全策。
  //   ★ 修正：deck.count（サーバー由来のメタ情報）だけでなく、この端末に
  //     既に読み込み済みのカード実数（deck.cards.length）も比較対象に含める。
  //     何らかの理由でサーバーへの同期がまだ済んでいない状態でも、
  //     「今ローカルにある枚数より減っている」場合は同じく異常とみなし、
  //     せっかく手元にあるカードを空／少ない件数で上書きしないようにする。
  // ★ サーバーへ送れない書きかけの並び替えカードは端末にしか無く、サーバーの件数には含まれない。
  //   数に入れると毎回「件数が少ない」と誤判定して読み込みが永久に失敗するため、送れる枚数だけで比べる
  const knownCount = deck.cardsLoaded ? serverPayloadCards(deck, true).length : 0;
  const metaCount = typeof deck.count === 'number' ? deck.count : 0;
  const expectedCount = Math.max(knownCount, metaCount) || null;
  // ★ カード枚数が多い（＝データ量が大きい）デッキほどタイムアウトを延ばす
  const timeoutMs = deckLoadTimeoutMs(expectedCount);

  if (background) {
    if (bgLoadingDeckIds.has(deckId) || loadingDeckIds.has(deckId)) return { ok: true };
    bgLoadingDeckIds.add(deckId);
  } else {
    loadingDeckIds.add(deckId);
    if (document.querySelector('.screen.active')?.id === 'screen-list') renderDeckListUI();
  }

  try {
    // ★ 修正：まず1回試し、タイムアウトも含むネットワークエラーの場合だけ、
    //   間を置いて（500ms）もう一度だけ静かに自動再試行する。
    //   これにより、一時的な遅延・瞬断だけでユーザーに失敗を見せてしまうことを防ぐ。
    let data;
    try {
      data = await fetchCardSetOnce(deck.filename, timeoutMs);
    } catch (firstErr) {
      await new Promise(r => setTimeout(r, 500));
      data = await fetchCardSetOnce(deck.filename, timeoutMs);
    }
    const fetchedCards = data.cards || [];
    // ★ 裏の先読みの間に、編集・プレイ側の取得が先に済んでいたら、そちらを優先して上書きしない
    if (background && deck.cardsLoaded) return { ok: true };

    // ★ 安全策：サーバーが ok:true を返していても、直前まで分かっていた問題数
    //   （または、この端末に既に読み込み済みだった実際の枚数）より
    //   取得できたカード数が少ない場合は、通信は成功していても内容としては
    //   信用できないので「失敗」として扱う。
    //   これにより、編集画面が空／一部欠けた状態で開いてしまい、そのまま公開して
    //   サーバー側（または手元）の本物のカードを少ないデータで上書きしてしまう事故を防ぐ。
    if (expectedCount !== null && expectedCount > 0 && fetchedCards.length < expectedCount) {
      console.warn(`[cardmaker] get_card_set が${fetchedCards.length}件しか返しませんでしたが、${expectedCount}件のはずです。 filename=${deck.filename}`);
      return { ok: false, reason: 'mismatch', expectedCount, fetchedCount: fetchedCards.length };
    }

    // ★ サーバーへ送れない書きかけの並び替えカードは端末にしか無いので、取得結果の後ろに残す（黙って消さない）
    const fetchedIds = new Set(fetchedCards.map(c => c && c.id).filter(Boolean));
    const localOnly = deck.cardsLoaded ? (deck.cards || []).filter(c => {
      if (cardType(c) !== 'order' || (c.id && fetchedIds.has(c.id))) return false;
      const p = cardToServerPayload(c);
      return p.order_items.length < ORDER_MIN || p.order_items.length > ORDER_MAX;
    }) : [];
    deck.cards = fetchedCards.concat(localOnly);
    deck.cardsLoaded = true;
    deck.count = fetchedCards.length;
    // ★ カード本体取得時にもサーバー側の未完成フラグを取り込んでおく（念のため）
    if ('incomplete' in data) deck.incomplete = !!data.incomplete;
    saveDecks(decks);
    return { ok: true };
  } catch(e) {
    return { ok: false, reason: 'network' };
  } finally {
    if (background) bgLoadingDeckIds.delete(deckId); else loadingDeckIds.delete(deckId);
    if (document.querySelector('.screen.active')?.id === 'screen-list') renderDeckListUI();
  }
}

// ★ ensureDeckCardsLoaded を呼び出した上で、失敗した場合に
//   「行き止まりのアラートで終わらせず」ユーザーに回復手段を提示する共通処理。
//   ─────────────────────────────────────────────
//   ・reason: 'mismatch'（件数不一致）の場合は、まず必ず最新のメタ情報
//     （list_cards）を取り直してから再判定する。ローカルに残っている古い
//     件数のせいで「本当は0件が正しい」デッキまで誤って詰んでしまうのを防ぐため。
//   ・それでも不一致が解消しない場合は「もう一度試す」「空のまま開く（上級者向け）」
//     の2択を提示し、ユーザーの意思で先に進めるようにする（＝二度と開けなくなる、
//     という事態を避ける）。
//   ・reason: 'network' の場合は、単純に「もう一度試す」か「やめる」かを聞く。
async function loadDeckCardsWithRecovery(deckId) {
  while (true) {
    const result = await ensureDeckCardsLoaded(deckId, true);
    if (result.ok) return true;

    if (result.reason === 'mismatch') {
      // ★ 判定前に最新のメタ情報を取り直す（ローカルの古いcountによる誤判定を防ぐ）
      try { await fetchAndMergeDecks(); } catch(e) {}
      const deck = decks.find(d => d.id === deckId);
      if (!deck) return false;

      // メタ情報を更新した結果、期待件数が0（＝本当に空が正解）になっていれば、
      // ここで改めて通常読み込みすれば矛盾なく成功するはず
      if (deck.count === 0) continue;

      const choice = await showCmChoiceDialog({
        title: '問題データの読み込みに不整合があります',
        desc: `一覧では${result.expectedCount}問のはずですが、サーバーから0問しか取得できませんでした。\nこのまま開いて保存すると、サーバー側のデータが消える可能性があります。`,
        choices: [
          { icon: Icons.html('refresh', {size:20}), label: 'もう一度試す', sub: 'まずはこちらをおすすめします', value: 'retry' },
          { icon: Icons.html('warning', {size:20}), label: '空のまま開く（上級者向け）', sub: '保存すると中身が消える可能性があります', value: 'force' },
        ],
        cancelLabel: 'やめる',
      });
      if (choice === 'retry') continue;
      if (choice === 'force') {
        const d = decks.find(x => x.id === deckId);
        if (d) { d.cards = []; d.cardsLoaded = true; saveDecks(decks); }
        return true;
      }
      return false; // やめる
    }

    // ネットワークエラー・その他の場合
    const retry = await showCmConfirm({
      title: '読み込みに失敗しました',
      desc: '通信環境を確認してもう一度お試しください。',
      okLabel: 'もう一度試す', cancelLabel: 'やめる',
    });
    if (!retry) return false;
    // ループして再試行
  }
}

// ★ 再試行は常に1本のチェーンだけにする（一覧へ戻るたびに増えないよう、予約は必ず取り消してから）。
//   ログイン切れ・サーバー未参加のエラーは待っても直らないので再試行しない。
let deckListRetryTimer = null;
let deckListRetryCount = 0;
let membershipRetryCount = 0; // メンバー確認の一時エラー用（通信エラーのバックオフ回数と分けて数える）
function isAuthFetchError(r) {
  return r.status === 'rejected' && /not_logged_in|guild_membership_required/.test(String(r.reason && r.reason.message));
}
let _authNoticeShown = false;
async function syncDeckListData() {
  const rs = await Promise.allSettled([fetchAndMergeDecks(), fetchAndMergeFolders(), fetchAndMergeOrder(), fetchAndMergeStudyData()]);
  if (document.querySelector('.screen.active')?.id === 'screen-list') renderDeckListUI();
  preloadUnsureBadges();
  clearTimeout(deckListRetryTimer); deckListRetryTimer = null;
  // ★ guild_membership_required は、Bot再起動直後（Discord接続前）にも一時的に返る。
  //   数回は再試行し、それでも続くときだけ「連携できていない」と扱う。
  const onlyMembership = rs.some(isAuthFetchError)
    && !rs.some(r => isAuthFetchError(r) && !/guild_membership_required/.test(String(r.reason.message)));
  if (onlyMembership && membershipRetryCount < 4) {
    membershipRetryCount++;
    deckListRetryTimer = setTimeout(deckListRetryTick, 3000 * membershipRetryCount);
    return;
  }
  if (rs.some(isAuthFetchError) || !rs.some(r => r.status === 'rejected')) {
    deckListRetryCount = 0;
    membershipRetryCount = 0;
    // ★ 追加：ログイン切れ・Discord未連携（サーバーのメンバー確認に通らない）だと、一覧・フォルダ・
    //   時間割などが全部サーバーから取れず、この端末に残った古い内容だけが静かに表示され続けていた。
    //   原因が分かるよう、1回だけはっきり知らせる。
    const authErr = rs.find(isAuthFetchError);
    const _onListScreen = document.querySelector('.screen.active')?.id === 'screen-list';
    const _isNoMember = authErr && /guild_membership_required/.test(String(authErr.reason.message));
    // 編集中などに画面遷移で入力を失わないよう、ログイン画面への誘導は一覧画面にいるときだけ行う（次に一覧へ戻ったとき再判定）
    if (authErr && !_authNoticeShown && (_isNoMember || _onListScreen)) {
      _authNoticeShown = true;
      const noMember = _isNoMember;
      if (!noMember) {
        // ★ ログイン期限切れ（30日）や無効なセッションのまま古い表示を続けても直らないので、
        //   セッションを消してログイン画面へ誘導する（PWAなどブラウザと別に保存されている端末で起きやすい）。
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        await showCmAlert({ title: 'ログインが切れています', desc: 'ログイン期限が切れているため、最新のデッキ・フォルダ・時間割を取得できません。Discordでログインし直してください。', okLabel: 'ログイン画面へ' });
        try { sessionStorage.setItem('post_login_redirect', location.href); } catch (e) {}
        location.replace(LOGIN_PATH);
        return;
      }
      showCmAlert({
        title: noMember ? 'Discordとの連携が確認できません' : 'ログインが切れています',
        desc: (noMember
          ? 'このアカウントはDiscordサーバーのメンバーとして確認できないため、最新のデッキ・フォルダ・時間割を取得できず、この端末に残っている古い内容を表示しています。'
          : 'ログインが切れているため、最新のデッキ・フォルダを取得できず、この端末に残っている古い内容を表示しています。')
          + 'ログイン画面からDiscordでログインし直してください。',
      });
    }
    return;
  }
  deckListRetryCount++;
  const delay = Math.min(30000, 2000 * Math.pow(2, deckListRetryCount));
  deckListRetryTimer = setTimeout(deckListRetryTick, delay);
}
async function deckListRetryTick() {
  deckListRetryTimer = null;
  if (document.hidden || document.querySelector('.screen.active')?.id !== 'screen-list') {
    deckListRetryTimer = setTimeout(deckListRetryTick, 5000); return;
  }
  await syncDeckListData();
}
async function renderDeckList() {
  decks = loadDecks();
  folders = loadFoldersCache();
  renderDeckListUI();
  clearTimeout(deckListRetryTimer); deckListRetryTimer = null;
  await syncDeckListData();
}

// ★ 追加：一覧の「わからない」バッジ（🔖）は、そのデッキのカード本体が
//   読み込み済み（cardsLoaded=true）でないと計算できない（804行目付近）。
//   Safariなど長く使っている端末では過去にデッキを開いたときのキャッシュが
//   残っているため気づきにくいが、Discordの内蔵ブラウザのようにストレージが
//   毎回まっさらな環境だと、一覧を開いた直後はバッジが一件も出ないままになる。
//   「わからない」の記録（studyDataCache.unsure）自体はカード本体と無関係に
//   サーバー同期済みなので、記録があるデッキだけバックグラウンドでカード本体を
//   読み込み直し、バッジを後から反映させる。
//   ★ ensureDeckCardsLoaded() は完了時に list 画面なら自動で再描画するので、
//     ここでは呼び出すだけでよい（await不要＝一覧の表示はブロックしない）。
function preloadUnsureBadges() {
  const targets = decks.filter(d =>
    d.filename && d.cardsLoaded === false && (studyDataCache.unsure[d.filename] || []).length > 0
    && !loadingDeckIds.has(d.id)
  );
  targets.forEach(d => ensureDeckCardsLoaded(d.id, false, true));
}

// ── デッキメニュー ─────────────────────
function openDeckMenu(id) {
  menuTargetId = id;
  const deck = decks.find(d => d.id === id);
  document.getElementById('menu-deck-name').textContent = deck.name;
  document.getElementById('menu-unpublish-item').style.display = deck.filename ? '' : 'none';
  // ★ 追加：共有リンクはサーバー上のファイル（filename）が無いと発行できない
  //   （非公開＝ローカルのみのデッキには対象が無いため）。
  document.getElementById('menu-share-item').style.display = deck.filename ? '' : 'none';
  // ★ 追加（2026/08/21）：クイズ過去問デッキは問題を編集できない
  //   （フォルダ移動・デッキ名の変更・非公開に戻す・削除は引き続き可能）。
  //   サーバー側（save_cards）でも強制しているが、そもそもメニューに
  //   出さないことで迷わせない。
  document.getElementById('menu-edit-item').style.display = deck.quizArchive ? 'none' : '';
  document.getElementById('menu-quiz-archive-note').style.display = deck.quizArchive ? '' : 'none';
  openModal('modal-deck-menu');
}

// ★ 「みんなでクイズを始める」は✏️メニューではなく「▶ プレイ」を押した先の
//   モーダル（modal-play-mode）から呼ぶ。closeModal + startQuizFromDeck で、
//   今プレイしようとしているデッキ（studyDeckId）をそのままクイズに渡す。
function startQuizFromPlayMode() {
  closeModal('modal-play-mode');
  startQuizFromDeck(studyDeckId);
}

// ★ デッキ一覧から、そのデッキを元にした「みんなでクイズ」のホスト作成画面
//   （Quiz.html）へ遷移する。
function startQuizFromDeck(deckId) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck || !deck.filename) {
    showCmAlert({ title: 'クイズを始められません', desc: '公開済みのデッキだけ「みんなでクイズ」を始められます。先に公開してください。' });
    return;
  }
  const url = `Quiz.html?mode=host&deck=${encodeURIComponent(deck.filename)}&name=${encodeURIComponent(deck.name)}`;
  location.href = url;
}
async function menuEdit()   { closeModal('modal-deck-menu'); await openEditDeck(menuTargetId); }
function menuRename() { closeModal('modal-deck-menu'); openRename(menuTargetId, false); }
function menuMove()   { closeModal('modal-deck-menu'); openMovePicker('deck', menuTargetId); }

// ── CSVダウンロード ────────────────────
// ★ 追加（2026/08/27）：デッキの中身をCSV一括読み込みと同じ形式で書き出す。
//   ・サーバー未登録（filenameが無い＝この端末だけの下書き）デッキは、
//     他の誰にも編集され得ないので常に自分が唯一の作成者。クライアント側で
//     組み立てて即ダウンロードする。
//   ・公開済み（filenameあり）デッキは、サーバー側の /export_cards_csv が
//     「このデッキで一番多く問題を作成した人」（既存カードの中身を編集
//     しただけでは変わらない。bot.py _deck_top_contributor 参照）と本人が
//     一致するかを確認してから返す。一致しなければダウンロードできない。
async function menuExportCsv() {
  closeModal('modal-deck-menu');
  const deck = decks.find(d => d.id === menuTargetId);
  if (!deck) return;

  if (!deck.filename) {
    triggerCsvDownload(deck.name, buildDeckCsvText(deck));
    return;
  }

  const session = getLoginSession();
  if (!session || !session.session_token) {
    await showCmAlert({ title: 'ログインが必要です', desc: 'CSVダウンロードにはログインが必要です。' });
    return;
  }

  const loadResult = await ensureDeckCardsLoaded(deck.id);
  if (!loadResult.ok) {
    await showCmAlert({ title: '読み込みに失敗しました', desc: 'カードの読み込みに失敗しました。もう一度お試しください。' });
    return;
  }

  try {
    const qs = new URLSearchParams({ guild_id: GUILD_ID, filename: deck.filename });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${API_BASE}export_cards_csv?${qs.toString()}`, {
      signal: controller.signal,
      headers: { 'Authorization': 'Bearer ' + session.session_token },
    });
    clearTimeout(timer);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (data.error === 'not_creator') {
        await showCmAlert({
          title: 'ダウンロードできません',
          desc: `このデッキで一番多く問題を作成した${data.owner_nickname || '作成者'}さんだけがCSVダウンロードできます（カードの内容を編集しただけでは対象になりません）。`,
        });
      } else {
        await showCmAlert({ title: 'ダウンロードに失敗しました', desc: data.error || '不明なエラーです。' });
      }
      return;
    }
    const blob = await res.blob();
    triggerCsvDownload(deck.name, blob);
  } catch (e) {
    await showCmAlert({ title: '通信エラー', desc: 'CSVのダウンロードに失敗しました。' });
  }
}

// bot.py _csv_field と同じエスケープ規則（カンマ・ダブルクォート・改行を
// 含む場合だけダブルクォートで囲む）。ローカル下書きデッキのCSV組み立てにのみ使う
// （公開済みデッキはサーバー側 _deck_to_csv_text が生成したものをそのまま使う）。
function csvField(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
// ★ 追加：並び順・ダミー語句のセル（項目を「|」で連結）。項目中の「\」は「\\」に、
//   「|」は「\|」にエスケープする（「\」を先に置換する。bot.py _csv_pipe_join と同じ規則）。
function csvPipeJoin(items) {
  if (!Array.isArray(items)) return '';
  return items.map(x => String(x).replace(/\\/g, '\\\\').replace(/\|/g, '\\|')).join('|');
}
// bot.py _deck_to_csv_text のクライアント側版（ローカル下書きデッキ専用）。
// ★ 書式の選び方もサーバーと同じ：並び替えカードを含む、または通常・選択式が混在し
//   choice_mode が無いデッキは種別列付きの統一書式。それ以外で choice_mode があるか
//   選択式カードを含むなら選択式書式、それ以外は通常書式（今までのデッキの書式は変えない）。
function buildDeckCsvText(deck) {
  const lines = [];
  const types = deck.cards.map(cardType);
  const hasOrder = types.includes('order'), hasChoice = types.includes('choice'), hasNormal = types.includes('normal');
  const choiceMode = deck.filename ? deck.choiceMode : deckChoiceModeForServer(deck);
  if (hasOrder || (hasNormal && hasChoice && !choiceMode)) {
    lines.push(['種別', '問題', '解答', '解説', '選択肢1', '選択肢2', '選択肢3', '選択肢4', '選択肢5', '正解', '並び順', 'ダミー', '形式'].join(','));
    for (const c of deck.cards) {
      const t = cardType(c);
      const p = t === 'order' ? cardToServerPayload(c) : null;
      const row = [CARD_TYPE_LABELS[t], c.question || '', p ? p.answer : (c.answer || ''), c.explanation || ''];
      if (t === 'choice') {
        const choices = c.choices || [];
        for (let i = 0; i < 5; i++) row.push(choices[i] != null ? choices[i] : '');
        const correct = [...(c.correct_indices || [])].sort((a, b) => a - b);
        row.push(correct.map(i => i + 1).join(','));
      } else {
        for (let i = 0; i < 6; i++) row.push('');
      }
      if (p) row.push(csvPipeJoin(p.order_items), csvPipeJoin(p.order_distractors));
      else row.push('', '');
      row.push(p ? (p.order_style === 'chips' ? '語句' : 'リスト') : '');
      lines.push(row.map(csvField).join(','));
    }
  } else if (choiceMode || hasChoice) {
    lines.push(['問題', '選択肢1', '選択肢2', '選択肢3', '選択肢4', '選択肢5', '正解', '解説'].join(','));
    for (const c of deck.cards) {
      const choices = c.choices || [];
      const row = [c.question || ''];
      for (let i = 0; i < 5; i++) row.push(choices[i] != null ? choices[i] : '');
      const correct = [...(c.correct_indices || [])].sort((a, b) => a - b);
      row.push(correct.map(i => i + 1).join(','), c.explanation || '');
      lines.push(row.map(csvField).join(','));
    }
  } else {
    lines.push(['問題', '解答', '解説'].join(','));
    for (const c of deck.cards) {
      lines.push([c.question || '', c.answer || '', c.explanation || ''].map(csvField).join(','));
    }
  }
  return '﻿' + lines.join('\r\n') + '\r\n'; // 先頭にBOM（Excelでの文字化け対策）
}
// テキスト or Blob を、サニタイズしたデッキ名のファイル名でダウンロードさせる。
function triggerCsvDownload(deckName, content) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: 'text/csv;charset=utf-8' });
  const safeName = (deckName || 'cards').replace(/[\\/:*?"<>|]/g, '_');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${safeName}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function menuUnpublish() {
  closeModal('modal-deck-menu');
  let deck = decks.find(d => d.id === menuTargetId);
  if (!deck || !deck.filename) return;
  const ok = await showCmConfirm({
    title: '非公開に戻しますか？',
    desc: `「${deck.name}」を公開一覧から削除し、非公開領域に保存します。公開中に作られたコピーやGitHubの履歴には内容が残る場合があります。`,
    okLabel: '非公開に戻す', okStyle: 'danger',
  });
  if (!ok) return;
  if (!await requirePrivateVault()) return;
  const deckId = deck.id;
  const loaded = await ensureDeckCardsLoaded(deckId, true);
  deck = decks.find(d => d.id === deckId);
  if (!loaded.ok || !deck?.filename || !deck.cardsLoaded) {
    await showCmAlert({ title: '非公開に戻せませんでした', desc: 'カードを読み込めませんでした。時間を置いてもう一度お試しください。' });
    return;
  }
  // ★ 追加：先に非公開領域へ保存し、サーバーへの保存成功を確認してから公開側を消す
  //   （保存に失敗したまま公開側を消すとデッキが失われるため）
  const prevState = { filename: deck.filename, count: deck.count, published_by: deck.published_by, incomplete: deck.incomplete, planPublish: deck.planPublish, notYetPublished: deck.notYetPublished };
  const revertState = () => { Object.assign(deck, prevState); saveDecks(decks); renderDeckListUI(); };
  deck.filename = null;
  saveDecks(decks);
  if (!await flushPrivateVault()) {
    revertState();
    await showCmAlert({ title: '非公開に戻せませんでした', desc: '非公開領域への保存に失敗したため、公開側は消していません。' + privateVaultStatus.textContent });
    return;
  }
  // ★ 注意：ここでdeck.filenameを戻さない（非公開側の写しと同じオブジェクトのため。戻すと写しが消える／二重になる）
  let deleteDefinitelyFailed = false; // サーバーが「削除していない」と明確に答えた場合だけtrue
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${API_BASE}delete_cards`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, filename: prevState.filename, nickname: getLoginSession()?.nickname }), signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok && data.error !== 'ファイルが見つかりません') { // 既に無いなら削除済みと同じ扱い
      deleteDefinitelyFailed = true;
      // ★ 追加：作成者本人以外は直接削除できない（サーバー側の作成者確認機能）。
      //   ローカルからは何も消さず、代わりに作成者への削除依頼フォームを開く。
      if (data.error === 'creator_approval_required') {
        revertState();
        openRequestDeleteModal('deck', prevState.filename, deck.name, data.owner_nickname);
        return;
      }
      throw new Error(data.error || '削除失敗');
    }
    deck.filename = null; deck.count = undefined; deck.published_by = null; deck.incomplete = false;
    deck.planPublish = false; // ★ 追加：明示的に非公開へ戻した場合は「作成中」ではなく「非公開」表示にする
    deck.notYetPublished = true; // ★ 追加：再度公開する場合は改めて「公開して保存」を経る必要がある状態に戻す
    decks = decks.filter(d => d.id !== deck.id).concat(deck);
    saveDecks(decks); renderDeckListUI();
    showBanner('非公開に戻しました', '#f1f5f9', '#334155', Icons.cmHtml('unpublish', {size:15}));
  } catch(e) {
    if (deleteDefinitelyFailed) {
      revertState();
      await showCmAlert({ title: 'GitHubからの削除に失敗しました', desc: e.message });
    } else {
      // 通信切れなどで、サーバー側で削除されたか分からない。非公開側の写しは消さず（デッキを失わないため）、
      // 公開側がまだ残っていれば一覧の更新後に確認して削除してもらう。
      deck.count = undefined; deck.published_by = null; deck.incomplete = false;
      deck.planPublish = false; deck.notYetPublished = true;
      saveDecks(decks); renderDeckListUI();
      await showCmAlert({ title: '公開側の削除結果を確認できませんでした', desc: '非公開側には保存済みです。一覧を更新して、公開側に同じデッキが残っていないか確認してください。' });
    }
  }
}

// ── 共有リンク（ログインしていない人にもデッキ1件だけ閲覧専用で見せる） ──
// ★ 追加（2026/08/24）：デッキメニューの「共有リンクを作る」から開く。
//   見せるのはこのデッキの中身だけ・変更権は一切与えない・1日3件までの
//   仕組みはすべてサーバー側（create_deck_share等）で強制している。
let deckShareCtx = null; // { filename, deckId }

async function menuShare() {
  closeModal('modal-deck-menu');
  const deck = decks.find(d => d.id === menuTargetId);
  if (!deck || !deck.filename) return;
  deckShareCtx = { filename: deck.filename, deckId: deck.id };
  document.getElementById('deck-share-err').style.display = 'none';
  document.getElementById('deck-share-quota').textContent = '';
  document.getElementById('deck-share-list').innerHTML = '';
  openModal('modal-deck-share');
  await loadDeckShareList();
}

async function loadDeckShareList() {
  if (!deckShareCtx) return;
  try {
    const session = getLoginSession();
    const qs = new URLSearchParams({ guild_id: GUILD_ID, filename: deckShareCtx.filename });
    const res = await fetch(`${API_BASE}list_deck_shares?${qs.toString()}`, {
      cache: 'no-store',
      headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '取得に失敗しました');
    document.getElementById('deck-share-quota').textContent = `本日あと${data.remaining_today}件作成できます（1日3件まで）`;
    renderDeckShareList(data.shares || []);
  } catch (e) {
    document.getElementById('deck-share-quota').textContent = '';
  }
}

function renderDeckShareList(shares) {
  const wrap = document.getElementById('deck-share-list');
  wrap.innerHTML = '';
  // ★ 発行済みのリンクが無いときは見出しごと隠す（「取り消しボタンが
  //   見当たらない」という混乱は、リンクが1件も無い状態でも起きていた）。
  document.getElementById('deck-share-list-label').style.display = shares.length ? '' : 'none';
  if (!shares.length) return;
  shares.forEach(s => {
    const row = document.createElement('div');
    row.style.cssText = 'background:var(--bg);border-radius:var(--r-md);padding:10px 12px;margin-bottom:8px';

    const urlRow = document.createElement('div');
    urlRow.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:6px';
    const urlBox = document.createElement('div');
    urlBox.style.cssText = 'flex:1;min-width:0;font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    urlBox.textContent = s.url;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-ghost btn-sm';
    copyBtn.textContent = 'コピー';
    copyBtn.addEventListener('click', () => copyShareLink(s.url, copyBtn));
    urlRow.appendChild(urlBox);
    urlRow.appendChild(copyBtn);
    row.appendChild(urlRow);

    const meta = document.createElement('div');
    meta.style.cssText = 'font-size:11.5px;color:var(--text-tertiary);margin-bottom:6px';
    const expiresStr = new Date(s.expires_at * 1000).toLocaleDateString('ja-JP');
    meta.textContent = `${s.created_by_nickname || '（不明）'}さんが作成・${expiresStr}まで有効`;
    row.appendChild(meta);

    // ★ 修正：以前は他と見分けにくい薄いテキストボタンだったため、
    //   「取り消しボタンがどこにあるか分からない」という指摘を受けて、
    //   アイコン付き・全幅の危険色ボタン（btn-danger）にして目立たせた。
    const revokeBtn = document.createElement('button');
    revokeBtn.type = 'button';
    revokeBtn.className = 'btn btn-danger btn-sm';
    revokeBtn.style.width = '100%';
    revokeBtn.innerHTML = Icons.html('trash', {size:14}) + ' このリンクを取り消す';
    revokeBtn.addEventListener('click', () => revokeDeckShare(s.token));
    row.appendChild(revokeBtn);

    wrap.appendChild(row);
  });
}

async function copyShareLink(url, btn) {
  try {
    await navigator.clipboard.writeText(url);
    if (btn) { const orig = btn.textContent; btn.textContent = 'コピーしました'; setTimeout(() => btn.textContent = orig, 1500); }
  } catch (e) {
    await showCmAlert({ title: 'コピーできませんでした', desc: 'リンクを長押し（選択）してコピーしてください。' });
  }
}

async function createDeckShareLink() {
  if (!deckShareCtx) return;
  const errEl = document.getElementById('deck-share-err');
  errEl.style.display = 'none';
  const btn = document.getElementById('deck-share-create-btn');
  setBtnLoading(btn, true, '作成中…');
  try {
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}create_deck_share`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session?.session_token, filename: deckShareCtx.filename }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    setBtnLoading(btn, false);
    if (!data.ok) {
      if (data.error === 'creator_approval_required') {
        const deck = decks.find(d => d.filename === deckShareCtx.filename);
        closeModal('modal-deck-share');
        openRequestShareModal(deckShareCtx.filename, deck ? deck.name : deckShareCtx.filename, data.owner_nickname);
        return;
      }
      if (data.error === 'share_limit_reached') {
        errEl.textContent = '本日の共有作成上限（3件）に達しています。明日また作成できます。';
        errEl.style.display = '';
        return;
      }
      throw new Error(data.error || '作成に失敗しました');
    }
    await loadDeckShareList();
    showBanner('共有リンクを作成しました', '#dcfce7', '#166534', Icons.cmHtml('globe', {size:15}));
    copyShareLink(data.url);
  } catch (e) {
    setBtnLoading(btn, false);
    errEl.textContent = e.message || '通信環境を確認してもう一度お試しください。';
    errEl.style.display = '';
  }
}

async function revokeDeckShare(token) {
  const ok = await showCmConfirm({
    title: 'このリンクを取り消しますか？',
    desc: 'このリンクを持っている人は、以後このデッキを見られなくなります。',
    okLabel: '取り消す', okStyle: 'danger',
  });
  if (!ok) return;
  try {
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}revoke_deck_share`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session?.session_token, token }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '取り消しに失敗しました');
    await loadDeckShareList();
  } catch (e) {
    await showCmAlert({ title: '取り消しに失敗しました', desc: e.message });
  }
}

// ── 共有の確認依頼（作成者本人以外が共有リンクを作りたいとき） ──
// menuShare→createDeckShareLink() がサーバーから creator_approval_required を
// 受け取ったときに呼ばれる。ここでは何も発行せず、理由を添えて
// /request_deck_share を叩き、作成者にDiscordで確認してもらうだけ。
let requestShareCtx = null; // { filename, deckName }

function openRequestShareModal(filename, deckName, ownerNickname) {
  requestShareCtx = { filename, deckName };
  document.getElementById('request-share-desc').textContent =
    `「${deckName}」の作成者（${ownerNickname || '作成者'}さん）に共有の確認が必要です。理由を書いて送信すると、作成者にDiscordで確認が届きます。承諾されたら、もう一度「共有リンクを作る」を押すと発行できます。`;
  document.getElementById('request-share-reason').value = '';
  document.getElementById('request-share-err').style.display = 'none';
  const btn = document.getElementById('request-share-submit-btn');
  setBtnBusy(btn, false); btn.disabled = false; btn.textContent = '送信する';
  openModal('modal-request-share');
}

async function submitRequestShare() {
  if (!requestShareCtx) return;
  const reason = document.getElementById('request-share-reason').value.trim();
  const errEl = document.getElementById('request-share-err');
  errEl.style.display = 'none';
  if (!reason) {
    errEl.textContent = '理由を入力してください';
    errEl.style.display = '';
    return;
  }
  const btn = document.getElementById('request-share-submit-btn');
  setBtnBusy(btn, true, '送信中…');
  try {
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}request_deck_share`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guild_id: GUILD_ID, session_token: session?.session_token,
        filename: requestShareCtx.filename, reason,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '送信に失敗しました');
    closeModal('modal-request-share');
    const via = data.notified_via === 'web_pending'
      ? '作成者がDiscord未連携のため、次回サイトを開いたときに確認されます。'
      : '作成者にDiscordで確認を送りました。承認されたら、もう一度「共有リンクを作る」を押すと発行できます。';
    showBanner(via, '#dcfce7', '#166534', Icons.html('mailSent', {size:15}));
  } catch (e) {
    setBtnBusy(btn, false);
    errEl.textContent = e.message;
    errEl.style.display = '';
  }
}

// ── 削除の確認依頼（作成者本人以外が削除／非公開に戻そうとしたとき） ──
// サーバーが creator_approval_required を返したときに menuDelete()/
// menuUnpublish() から呼ばれる。ここでは何も削除せず、理由を添えて
// /request_delete を叩き、作成者にDiscordで確認してもらうだけ。
let requestDeleteCtx = null; // { category, filename, targetName }

function openRequestDeleteModal(category, filename, targetName, ownerNickname) {
  requestDeleteCtx = { category, filename, targetName };
  document.getElementById('request-delete-desc').textContent =
    `「${targetName}」の作成者（${ownerNickname || '作成者'}さん）に削除の確認が必要です。理由を書いて送信すると、作成者にDiscordで確認が届きます。`;
  document.getElementById('request-delete-reason').value = '';
  document.getElementById('request-delete-err').style.display = 'none';
  const btn = document.getElementById('request-delete-submit-btn');
  setBtnBusy(btn, false); btn.disabled = false; btn.textContent = '送信する';
  openModal('modal-request-delete');
}

async function submitRequestDelete() {
  if (!requestDeleteCtx) return;
  const reason = document.getElementById('request-delete-reason').value.trim();
  const errEl = document.getElementById('request-delete-err');
  errEl.style.display = 'none';
  if (!reason) {
    errEl.textContent = '理由を入力してください';
    errEl.style.display = '';
    return;
  }
  const btn = document.getElementById('request-delete-submit-btn');
  setBtnBusy(btn, true, '送信中…');
  try {
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}request_delete`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guild_id: GUILD_ID, session_token: session?.session_token,
        category: requestDeleteCtx.category, filename: requestDeleteCtx.filename, reason,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '送信に失敗しました');
    closeModal('modal-request-delete');
    const via = data.notified_via === 'web_pending'
      ? '作成者がDiscord未連携のため、次回サイトを開いたときに確認されます。'
      : '作成者にDiscordで確認を送りました。承認されると削除されます。';
    showBanner(via, '#dcfce7', '#166534', Icons.html('mailSent', {size:15}));
  } catch (e) {
    setBtnBusy(btn, false);
    errEl.textContent = e.message;
    errEl.style.display = '';
  }
}

async function menuDelete() {
  closeModal('modal-deck-menu');
  const okDelete = await showCmConfirm({
    title: 'このデッキを削除しますか？', desc: 'この操作は取り消せません。',
    okLabel: '削除する', okStyle: 'danger',
  });
  if (!okDelete) return;
  const deck = decks.find(d => d.id === menuTargetId);
  if (deck && deck.filename) {
    try {
      const res = await fetch(`${API_BASE}delete_cards`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, filename: deck.filename, nickname: getLoginSession()?.nickname }),
      });
      // ★ 修正：以前はレスポンスの中身（data.ok）を見ておらず、サーバー側が
      //   削除に失敗（{ok:false}）しても例外にはならないため気付かず、
      //   下のdecks.filter()でローカルの一覧からだけ消えてしまっていた
      //   （サーバー上には残ったまま＝他の端末には残り続ける不整合）。
      const data = await res.json();
      if (!data.ok) {
        // ★ 追加：作成者本人以外は直接削除できない（サーバー側の作成者確認機能）。
        //   ローカルからは何も消さず、代わりに作成者への削除依頼フォームを開く。
        if (data.error === 'creator_approval_required') {
          openRequestDeleteModal('deck', deck.filename, deck.name, data.owner_nickname);
          return;
        }
        throw new Error(data.error || '削除失敗');
      }
    } catch(e) {
      const localOnly = await showCmConfirm({
        title: 'GitHubからの削除に失敗しました',
        desc: 'ローカルからだけ削除しますか？',
        okLabel: 'ローカルから削除', okStyle: 'danger',
      });
      if (!localOnly) return;
    }
  }
  decks = decks.filter(d => d.id !== menuTargetId);
  saveDecks(decks); renderDeckList();
}

// ── 新規作成 ──────────────────────────
function openNewSet() {
  document.getElementById('new-set-name').value = '';
  document.getElementById('new-plan-publish').checked = false;
  showScreen('new');
  loadSubjects();
  setTimeout(() => document.getElementById('new-set-name').focus(), 200);
}

async function loadSubjects() {
  const sel = document.getElementById('new-subject');
  sel.innerHTML = '<option value="">読み込み中…</option>';
  try {
    // ★ cache: 'no-store' を追加：科目（チャンネル）一覧が古いまま
    //   表示され続けることを防ぐため。
    const res  = await fetch(`${API_BASE}channels?guild_id=${GUILD_ID}`, { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok || !data.channels.length) throw new Error();
    sel.innerHTML = '<option value="">科目を選択（任意）</option>' +
      data.channels.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
  } catch(e) {
    sel.innerHTML = '<option value="">（科目を取得できませんでした）</option>';
  }
}

async function startEdit() {
  const subject = document.getElementById('new-subject').value;
  const input   = document.getElementById('new-set-name').value.trim();
  if (!input) { shake('new-set-name'); return; }
  if (await warnIfBugChars(input, 'new-set-name')) return;
  const planPublish = document.getElementById('new-plan-publish').checked;
  if (!planPublish && !await requirePrivateVault()) return;
  // ★ 追加：サーバーへの登録待ち（announceNewDeckToServer）の間、
  //   ボタンが押せた／今処理中だと分かるようスピナー表示に切り替える。
  const btn = document.getElementById('btn-create-deck');
  setBtnLoading(btn, true, '作成中…');
  const name = subject ? `${subject} ${input}` : input;
  // 公開予定は作成者が選んだ場合だけ有効にする。
  // ★ 変更：「多肢選択デッキにする」トグルは廃止した。カードの種別（通常／選択式／並び替え）は
  //   カードごとに選ぶ方式になり、choice_mode は「全カードが選択式なら true」とサーバーが自動で決める。
  //   deck.choiceMode は旧データ互換のための読み取り専用の値なので、新規作成時は常に null。
  const choiceMode = null;
  // ★ 追加：漢字デッキにするか（プレイ時に手書き解答がデフォルトになる。手書きは「通常」カードにだけ使われる）
  const kanjiMode = document.getElementById('new-kanji-mode-enabled').checked ? true : null;
  // ★ notYetPublished: まだ一度も「公開して保存」（完成／未完成の選択）を経ていないことを表す。
  //   これが true の間は、カードが何枚あっても常に「作成中」バッジとして扱う（プレイ不可・編集は可）。
  const deck = { id: genId(), name, subject, cards: [], cardsLoaded: true, folderId: currentFolderId, planPublish, notYetPublished: true, choiceMode, kanjiMode };
  decks.push(deck); saveDecks(decks);
  // ★ 追加：公開予定なら、この時点（作成ボタンを押した直後）でサーバーにも
  //   「まだ中身は空・作成中」として登録し、他の人の一覧にもすぐ表示されるようにする。
  //   （失敗しても致命的ではないので、その場合はこれまで通りこの端末だけの
  //     下書きとして続行する＝一覧のバッジは「作成中」のまま変わらない）
  if (planPublish) {
    await announceNewDeckToServer(deck.id);
  }
  setBtnLoading(btn, false); // ★ 追加：この後すぐ画面遷移するが、念のため元に戻しておく
  openEditDeck(deck.id);
}

// ★ 追加：デッキ作成直後、公開予定なら中身が空の状態でもサーバーに登録して
//   「🟠 作成中」として他の人の一覧にも表示されるようにする処理。
//   ・save_cards は既存のAPIをそのまま利用する（cards: [] ・ incomplete: true ・ silent: true）。
//   ・カード枚数が0件のまま incomplete=true のデッキは「作成中」バッジとして
//     区別して表示する（renderDeckListUI 側のロジックを参照）。
//   ・Discordへの通知は送らない（silent:true）。
async function announceNewDeckToServer(deckId) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck) return;
  const session = getLoginSession();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    // ★ 修正：以前はここで常に cards: [] を送ってしまっていたため、
    //   （例：デッキ名編集モーダルで「公開予定」を後からONにした場合など）
    //   既にローカルで作成済みのカードが無視され、サーバー側は「0枚」として
    //   登録されてしまっていた。その結果、次に編集画面を開いた際に強制的な
    //   最新化（force reload）でローカルのカードがサーバー側の0枚で
    //   上書きされて消えてしまう、という重大な不具合につながっていた。
    //   ここでは必ず「今ローカルにある実際のカード」をそのまま送る
    //   （まだ1枚も無ければ結果的に空配列になるだけで、これまで通り）。
    const cards = serverPayloadCards(deck);
    const res = await fetch(`${API_BASE}save_cards`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: deck.name,
        cards,
        guild_id: GUILD_ID,
        session_token: session ? session.session_token : undefined,
        subject: deck.subject || null,
        description: deck.description || null, // ★ 追加：デッキの説明欄（任意）
        folder_id: deck.folderId || null,
        publisher_id: session ? session.student_id : null,
        publisher_nickname: session ? session.nickname : '匿名',
        silent: true,      // ★ 作成しただけなのでDiscord通知はしない
        incomplete: true,  // ★ まだ「保存して公開」を経ていないので「未完成（作成中）」扱いにする
        kanji_mode: deck.kanjiMode || null, // ★ 漢字デッキかどうか
        choice_mode: deckChoiceModeForServer(deck), // ★ 多肢選択デッキかどうか
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
    // ★ POST完了までの間に他の同期処理でdecks配列が入れ替わっている可能性があるため、
    //   必ずこの時点で最新のdecksからidで探し直してから更新・保存する。
    decks = loadDecks();
    const target = decks.find(d => d.id === deckId);
    if (target) {
      target.filename = data.filename;
      target.count = cards.length; // ★ 修正：実際に送ったカード数を反映する（常に0にしない）
      target.cardsLoaded = true;
      target.published_by = session ? session.nickname : '匿名';
      target.incomplete = true;
      target.notYetPublished = true; // ★ まだ「公開して保存」を経ていないので「作成中」のまま
      saveDecks(decks);
    }
  } catch (e) {
    // ★ サーバー登録に失敗した場合は、これまで通りこの端末だけの下書き
    //   （filenameなし）として続行する。次にカードを保存して公開すれば
    //   その時にサーバーへ反映される。
  }
}

// ── カード編集画面 ────────────────────
// ★ 公開済みデッキはカード本体が未読み込みの可能性があるので、
//   編集画面を開く前に ensureDeckCardsLoaded() で取得しておく。
async function openEditDeck(deckId) {
  currentDeckId = deckId;
  const deck = decks.find(d => d.id === deckId);
  if (!deck) return;

  // ★ 編集は「サーバー全体を丸ごと上書き保存」につながる操作なので、
  //   キャッシュ済みでも必ず最新のカードを取り直す。失敗した場合は
  //   loadDeckCardsWithRecovery が「もう一度試す／空のまま開く」を
  //   ユーザーに選ばせるので、行き止まりにならない。
  // ★ 修正：直前の操作（カード追加/削除など）のサーバー同期がまだ完了していない
  //   場合に備え、強制リロードの前に必ずその完了を待つ（データ消失防止）。
  await waitForPendingSync(deckId);
  const ok = await loadDeckCardsWithRecovery(deckId);
  if (!ok) return; // ユーザーが「やめる」を選んだ場合は編集画面を開かない

  document.getElementById('edit-deck-title').textContent = deck.name;
  // ★ 追加：デッキに説明が設定されていれば表示する（textContentなのでescは不要）
  const descBox = document.getElementById('edit-deck-desc');
  if (deck.description) {
    descBox.textContent = deck.description;
    descBox.style.display = '';
  } else {
    descBox.style.display = 'none'; descBox.textContent = '';
  }
  // ★ 修正（2026/08/27、再度revert）：一時期は「サーバー登録済み（公開予定／
  //   作成中を含む）」でも「保存」ボタンを常に表示し、通知なしで静かに
  //   サーバーへ反映していた（利便性優先）。しかしこれだと、他の人や自分が
  //   公開・登録済み（未完成の「作成中」状態を含む）のデッキを編集した際、
  //   「完成/未完成の選択」を経ないまま「保存」だけで変更が公開側にも
  //   静かに反映されてしまい、意図しない状態で公開され続ける形になるという
  //   指摘を受けた。サーバーに登録済み（filenameがある＝他の人にも見えている）
  //   デッキは、必ず「公開して保存」（完成/未完成の選択を経る）だけを通す
  //   ようにする。まだ一度もサーバーに登録していない（この端末だけの下書き）
  //   デッキだけ、従来通り気軽な「保存」を残す。
  document.getElementById('btn-save-local').style.display = deck.filename ? 'none' : '';
  document.getElementById('btn-done').textContent = deck.filename ? '公開して保存' : '保存して公開';
  // ★ 変更：作るカードの種別の初期値は「最後のカードの種別」（カードが無ければ、
  //   旧多肢選択デッキなら選択式、それ以外は通常）。以降は clearEditor() ではリセットせず保持する。
  const lastCard = deck.cards[deck.cards.length - 1];
  applyCardFormType(lastCard ? cardType(lastCard) : (deck.choiceMode ? 'choice' : 'normal'));
  clearEditor(); renderCreatedList(); showScreen('edit');
  setTimeout(() => document.getElementById('ta-q').focus(), 200);
}

// ★ 作業中（次に追加する）カードの種別。clearEditor() ではリセットせず、
//   種別ボタンで切り替えるか、別のデッキの編集画面を開いたときだけ変わる。
let currentFormType = 'normal';

// ★ 変更：applyCardFormChoiceMode を一般化。カード新規作成フォームを、
//   通常（解答/解説）・選択式（選択肢）・並び替え（並び順＋解説）のどの見た目にするか切り替える。
//   入力欄の中身は消さない（種別を行き来しても書きかけの内容が残る）。
//   CSV読み込みは、選択式のときだけ選択式用（qa-choice-csv-block）を出す
//   （どちらの読み込みも見出しに「種別」列があれば混在形式として読む）。
function applyCardFormType(type) {
  const t = CARD_TYPES.includes(type) ? type : 'normal';
  currentFormType = t;
  syncCardTypeSegment('ta-type-seg', t);
  document.getElementById('qa-csv-block').style.display         = t === 'choice' ? 'none' : '';
  document.getElementById('qa-choice-csv-block').style.display  = t === 'choice' ? '' : 'none';
  document.getElementById('qa-answer-block').style.display      = t === 'normal' ? '' : 'none';
  document.getElementById('qa-choices-block').style.display     = t === 'choice' ? '' : 'none';
  document.getElementById('qa-order-block').style.display       = t === 'order' ? '' : 'none';
  // まだ一度も描画していない入力欄だけ用意する（書きかけの内容は消さない）
  if (!document.querySelector('#ta-choice-rows .modal-choice-row')) renderChoiceEditorRows('ta-choice', ['', ''], []);
  if (!document.querySelector('#ta-order-rows .order-item-input')) renderOrderEditor('ta-order', ['', ''], [], 'list');
}

function clearEditor() {
  ['q','a','e'].forEach(k => {
    const el = document.getElementById('ta-'+k);
    el.value = '';
    autoResize(el);
    el.dispatchEvent(new Event('input', { bubbles: true })); // ★ 数式プレビューもクリアする
    imgBuf[k] = [];
    document.getElementById('imgs-'+k).innerHTML = '';
  });
  // ★ 選択肢・並び順の入力欄も、カードを1枚保存するたびに空へ戻す。
  //   種別（currentFormType）と並び替えの形式（list/chips）は次のカードにも引き継ぐ。
  renderChoiceEditorRows('ta-choice', ['', ''], []);
  const prevOrderRows = document.getElementById('ta-order-rows');
  const prevStyle = prevOrderRows && prevOrderRows.dataset.style === 'chips' ? 'chips' : 'list';
  renderOrderEditor('ta-order', ['', ''], [], prevStyle);
}

// ============================================================
//  ★ CSVから一括読み込み（編集画面）は Cardmaker-csvimport.js に分離した
//  ─────────────────────────────────────────────
//  実体は別ファイルに移し、loadChunksInBackground() が背景で読み込む。
//  ここに残す2つは、編集画面のファイル選択（Cardmaker.htmlのonchange）
//  から呼ばれる入口。チャンク読み込み完了後は同名の本物の実装に
//  上書きされる。
async function handleCsvImport(event) {
  await loadChunkWithFeedback('csvimport', '/Cardmaker-csvimport.js');
  return handleCsvImport(event); // ★ この時点では本物の実装に差し替わっている
}
async function handleChoiceCsvImport(event) {
  await loadChunkWithFeedback('csvimport', '/Cardmaker-csvimport.js');
  return handleChoiceCsvImport(event);
}

// ★ 追加：多肢選択デッキの「カードを追加」フォーム（ta-choice-rows）から1枚追加する。
//   通常デッキの inline 追加（saveCard内、ta-a/ta-e使用）と役割は同じ。
//   戻り値：'added'（追加した）／'skip'（何も入力されておらず何もしなかった。
//   通常デッキと同じく空のまま「次へ／保存」を押した場合はこれ）／'invalid'（入力不備で中断）。
async function addChoiceCardFromForm(deck, q) {
  const { choices: rawChoices, correct } = readChoiceEditorState('ta-choice');
  const choices = rawChoices.map(c => c.trim());
  const explanation = document.getElementById('ta-e').value.trim();
  const anyInput = !!q || choices.some(c => c) || !!explanation || imgBuf.e.length > 0;
  if (!anyInput) return 'skip';

  if (!q) { shake('ta-q'); return 'invalid'; }
  const emptyIdx = choices.findIndex(c => !c);
  if (emptyIdx !== -1) { shake(`ta-choice-choice-${emptyIdx}`); return 'invalid'; }
  // ★ 単一/複数正解は問題ごとに正解チェックの数で自動的に決まる（1個＝択一、2個以上＝複数回答）。
  //   ここでは「1つも選ばれていない」ことだけをエラーにする。
  if (correct.length === 0) {
    await showCmAlert({ title: '正解を1つ以上選んでください', desc: '選択肢の左のチェックボックスで、正解を選んでください。1つだけ選べば択一問題、2つ以上選べば複数回答問題になります。' });
    return 'invalid';
  }
  if (await warnIfBugChars(q, 'ta-q')) return 'invalid';
  for (let i = 0; i < choices.length; i++) {
    if (await warnIfBugChars(choices[i], `ta-choice-choice-${i}`)) return 'invalid';
  }

  // ★ answer は正解の選択肢文言をまとめたもの。単語検索・一覧表示など
  //   「answerは文字列である」という前提の既存コードをそのまま動かすため。
  const answerText = correct.map(i => choices[i]).join(' / ');
  if (await warnIfBugChars(explanation, 'ta-e')) return 'invalid';
  if (await warnIfDuplicateOrSameCard(deck, q, answerText, explanation, -1, 'choice')) return 'invalid';

  const card = { id: genId(), question: q, answer: '', explanation, imgs_q: [...imgBuf.q], imgs_a: [], imgs_e: [...imgBuf.e] };
  applyCardTypeFields(card, 'choice', { choices, correct });
  deck.cards.push(card);
  saveDecks(decks);
  document.getElementById('edit-counter').textContent = deck.cards.length + '枚';
  if (deck.filename) queueSyncDeckToServer(deck);
  return 'added';
}

// ★ 追加：並び替えカードを「カードを追加」フォーム（ta-order-rows）から1枚追加する。
//   戻り値は addChoiceCardFromForm と同じ（'added' / 'skip' / 'invalid'）。
async function addOrderCardFromForm(deck, q) {
  const { items, distractors, style } = readOrderEditorTrimmed('ta-order');
  const e = document.getElementById('ta-e').value.trim();
  const anyInput = !!q || items.some(x => x) || distractors.length > 0;
  if (!anyInput) return 'skip';

  if (!q) { shake('ta-q'); return 'invalid'; }
  const emptyIdx = items.findIndex(x => !x);
  if (emptyIdx !== -1) { shake(`ta-order-item-${emptyIdx}`); return 'invalid'; }
  const err = orderFieldsError(items, distractors, style);
  if (err) { await showCmAlert({ title: '並び順を確認してください', desc: err }); return 'invalid'; }
  if (await warnIfBugChars(q, 'ta-q')) return 'invalid';
  for (let i = 0; i < items.length; i++) {
    if (await warnIfBugChars(items[i], `ta-order-item-${i}`)) return 'invalid';
  }
  for (let i = 0; i < distractors.length; i++) {
    if (await warnIfBugChars(distractors[i], 'ta-order-rows')) return 'invalid';
  }
  if (await warnIfBugChars(e, 'ta-e')) return 'invalid';
  if (await warnIfDuplicateOrSameCard(deck, q, orderAnswerText(items, style), e, -1, 'order')) return 'invalid';

  const card = { id: genId(), question: q, answer: '', explanation: e, imgs_q: [...imgBuf.q], imgs_a: [], imgs_e: [...imgBuf.e] };
  applyCardTypeFields(card, 'order', { items, distractors, style });
  deck.cards.push(card);
  saveDecks(decks);
  document.getElementById('edit-counter').textContent = deck.cards.length + '枚';
  if (deck.filename) queueSyncDeckToServer(deck);
  return 'added';
}

async function saveCard(mode) {
  const q = document.getElementById('ta-q').value.trim();
  const deck = decks.find(d => d.id === currentDeckId);

  // ★ 変更：デッキ単位（deck.choiceMode）ではなく、作業中の種別（currentFormType）で分岐する
  if (currentFormType === 'choice') {
    const added = await addChoiceCardFromForm(deck, q);
    if (added === 'invalid') return; // 入力不備。編集を続けさせる
  } else if (currentFormType === 'order') {
    const added = await addOrderCardFromForm(deck, q);
    if (added === 'invalid') return;
  } else {
    const a = document.getElementById('ta-a').value.trim();
    const e = document.getElementById('ta-e').value.trim();
    if (q || a) {
      if (!q || !a) { shake(!q ? 'ta-q' : 'ta-a'); return; }
      if (await warnIfBugChars(q, 'ta-q')) return;
      if (await warnIfBugChars(a, 'ta-a')) return;
      if (await warnIfBugChars(e, 'ta-e')) return;
      if (await warnIfDuplicateOrSameCard(deck, q, a, e)) return;
      deck.cards.push({ id:genId(), type:'normal', question:q, answer:a,
        explanation: e,
        imgs_q:[...imgBuf.q], imgs_a:[...imgBuf.a], imgs_e:[...imgBuf.e] });
      saveDecks(decks);
      document.getElementById('edit-counter').textContent = deck.cards.length + '枚';
      // ★ 修正：サーバー登録済み（filenameあり＝「作成中」含む）のデッキは、
      //   カードを1枚追加するたびに必ずサーバーへも反映しておく。
      //   ここで反映しないと、編集画面を出てもう一度開いたときの強制リロード
      //   （openEditDeck → loadDeckCardsWithRecovery）でサーバー側の
      //   古い（まだこのカードを知らない）データに上書きされ、
      //   せっかく追加したカードがローカルごと消えてしまう不具合があった。
      if (deck.filename) queueSyncDeckToServer(deck);
    }
  }
  if (mode === 'publish') {
    // ★ 未ログインチェック（公開ボタンを押した時だけ）／自前UIで確認する
    if (!getLoginSession()) {
      const proceedAnon = await showCmConfirm({
        title: 'ログインしていません',
        desc: 'このまま公開すると「匿名」として公開されます。',
        cancelLabel: 'ログイン画面へ',
        okLabel: '匿名のまま公開する',
        okStyle: 'blue',
      });
      if (!proceedAnon) {
        sessionStorage.setItem('post_login_redirect', location.href); // ログイン後に戻ってくる先を記憶
        location.href = LOGIN_PATH;
        return;
      }
    }
    // ★ 完成／未完成を選択してもらう（自前UI）。未完成なら通知なし（silent）で公開する
    const choice = await showCmChoiceDialog({
      title: 'このデッキは完成していますか？',
      desc: '未完成として公開すると、Discordへの通知は送られません。\nあとから編集して完成にできます。',
      choices: [
        { icon: Icons.html('checkCircle', {size:20}), label: '完成として公開する',   sub: '通知が送信されます',   value: 'complete' },
        { icon: Icons.html('dot', {size:26, color:'#eab308'}), label: '未完成として公開する', sub: '通知は送信されません', value: 'draft' },
      ],
    });
    if (!choice) return; // キャンセル
    // ★ deck.id だけを渡し、publishDeck 側で常に最新のdecks配列から探し直す
    //   （画面遷移で decks 配列が入れ替わっても更新が失われないようにするため）
    publishDeck(deck.id, choice === 'complete');
  } else if (mode === 'local') {
    const cached = saveDecks(decks);
    if (!deck.filename) {
      const saveBtn = document.getElementById('btn-save-local');
      if (!privateVault.ready) {
        clearEditor(); renderCreatedList();
        if (!cached) {
          await showCmAlert({ title: '保存できませんでした', desc: '変更を端末に保存できませんでした。ページを閉じずにもう一度お試しください。' });
          return;
        }
        if (!await requirePrivateVault()) return;
      }
      setBtnLoading(saveBtn, true, 'サーバーに保存中…');
      const ok = await flushPrivateVault();
      setBtnLoading(saveBtn, false);
      if (!ok) {
        clearEditor(); renderCreatedList();
        await showCmAlert({ title: 'サーバーに保存できませんでした', desc: privateVaultStatus.textContent });
        return;
      }
      showScreen('list');
      showBanner('非公開デッキをサーバーに保存しました', '#dcfce7', '#166534', Icons.html('checkCircle', {size:15}));
      return;
    }
    // ★ 2026/08/27時点：openEditDeck()が「保存」ボタン自体をfilenameがある
    //   デッキでは隠すようにしたため、通常はこの`if (deck.filename)`には
    //   到達しない（そのようなデッキは必ず「公開して保存」＝mode==='publish'
    //   を通る）。ボタンが無くてもこの関数が直接呼ばれるケースに備えた保険
    //   として、念のためこの分岐は残してある。
    if (deck.filename) {
      // ★ 追加：サーバー反映を待つ間、押した感が分かるようスピナー表示にする
      const saveBtn = document.getElementById('btn-save-local');
      setBtnLoading(saveBtn, true, '保存中…');
      const ok = await queueSyncDeckToServer(deck);
      setBtnLoading(saveBtn, false);
      if (!ok) showBanner('サーバーへの保存に失敗しました（ローカルには保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    }
    showScreen('list');
  } else {
    clearEditor(); renderCreatedList();
    document.getElementById('edit-scroll').scrollTo(0,0);
    document.getElementById('ta-q').focus();
  }
}

// ★ deckId で受け取り、サーバーへの保存が完了するたびに毎回「最新のdecks配列」から
//   対象を探し直して更新する。
//   ─────────────────────────────────────────────
//   以前は deck オブジェクトへの参照を直接書き換えていたが、この関数の冒頭で
//   showScreen('list') を呼ぶと内部で decks = loadDecks() が実行され、
//   decks 配列全体が新しいオブジェクト群に入れ替わってしまう。
//   その結果、渡された deck オブジェクトは新しい decks 配列に含まれない
//   「孤立した参照」になり、公開完了後の filename 更新が保存されず
//   一覧表示がいつまでも「非公開」のままになる不具合があった。
async function publishDeck(deckId, isComplete = true) {
  saveDecks(decks); showScreen('list');

  // showScreen('list') 実行後の最新の decks から対象デッキを取得する
  // 名前変更などの同期がまだ飛んでいる場合、後から届いて「完成」を「未完成」に
  // 戻してしまわないよう、先に順番待ちの同期が終わるのを待つ。
  await waitForPendingSync(deckId);
  const deck = decks.find(d => d.id === deckId);
  if (!deck) return;

  const session = getLoginSession();
  // ★ 修正：choices/correct_indices（多肢選択デッキのカード）も含めて送るよう、
  //   他の同期経路と同じ cardToServerPayload を使う。以前はここだけ独自に
  //   固定6フィールドへ詰め替えていたため、多肢選択デッキを初めて
  //   「公開して保存」した瞬間に選択肢データが失われてしまっていた。
  // ★ 安全策：カード本体を外して保存された（cardsLoaded===false）公開済みデッキの空のcardsを
  //   そのまま送ると、サーバー上のデッキが0枚で上書きされてしまう。送信を中止する。
  if (deck.filename && deck.cardsLoaded === false) {
    showBanner('カードを読み込み中のため保存できませんでした。もう一度お試しください', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    ensureDeckCardsLoaded(deck.id, true).catch(() => {});
    return;
  }
  const cards = serverPayloadCards(deck);
  // ★ 追加：サーバー側の is_update（＝filenameが既に存在するか）だけでは、
  //   「作成中（作成時にannounceNewDeckToServerで登録済み）」のデッキが
  //   初めて『公開して保存』されたときも filename が既に存在するため
  //   「更新」と判定されてしまい、通知が「新規公開」ではなく「更新されました」
  //   という誤った文言になってしまっていた。
  //   ここでは「一度でも実際に『公開して保存』を経たことがあるか」
  //   （＝deck.notYetPublished）を見て、まだなら「これが初めての公開」として
  //   サーバーへ明示的に伝える。
  const isFirstPublish = deck.notYetPublished !== false;
  const body = {
    name: deck.name,
    cards,
    guild_id: GUILD_ID,
    session_token: session ? session.session_token : undefined,
    subject: deck.subject || null,                       // ★ 科目ごとのチャンネル振り分け用
    description: deck.description || null,               // ★ 追加：デッキの説明欄（任意）
    folder_id: deck.folderId || null,                     // ★ フォルダ所属（みんなで共有）
    publisher_id: session ? session.student_id : null,     // ★ 公開者の学籍番号
    publisher_nickname: session ? session.nickname : '匿名', // ★ 公開者のニックネーム
    silent: !isComplete, // ★ 未完成として公開する場合は通知しない
    incomplete: !isComplete, // ★ 未完成フラグをサーバーに保存し、他の人の端末にも表示させる
    first_publish: isFirstPublish, // ★ 追加：通知文言を「公開」/「更新」どちらにするか判定するためのヒント
    kanji_mode: deck.kanjiMode || null, // ★ 漢字デッキかどうか
        choice_mode: deckChoiceModeForServer(deck), // ★ 追加：多肢選択デッキかどうか
  };
  if (deck.filename) body.filename = deck.filename;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const _pubBody = JSON.stringify(body);
    if (deckBodyTooLarge(_pubBody)) {
      clearTimeout(timer);
      showBanner('画像が多すぎて公開できません（約30MB超）。画像を減らすか、デッキを分けてください', '#fee2e2', '#991b1b', Icons.html('save', {size:15}));
      return;
    }
    const res  = await fetch(`${API_BASE}save_cards`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: _pubBody, signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');

    // ★ ここが重要：POST完了までの間にバックグラウンド同期（10秒ごとのポーリング等）
    //   で decks 配列が再び入れ替わっている可能性があるため、必ずこの時点で
    //   もう一度 loadDecks() し、id で探し直してから更新・保存する。
    decks = loadDecks();
    // ★ バックグラウンド同期でデッキのidが振り直されていることがあるため、idで見つからなければ
    //   サーバーが返したfilename・名前でも探す（見つからないと「作成中」のまま更新されなかった）。
    const target = decks.find(d => d.id === deckId)
      || (data.filename && decks.find(d => d.filename === data.filename));
    // 別のfilenameを既に持つデッキ（他人のデッキを取り違えた場合など）の filename は書き換えない
    if (target && (!target.filename || target.filename === data.filename)) {
      target.filename = data.filename;
      // 容量対策で本体が外れた保存を読み直した場合（cardsLoaded===false）は、0枚・読み込み済みと誤記録しない
      target.count = cards.length;
      if (target.cardsLoaded !== false) {
        target.cardsLoaded = true; // ★ 今まさに公開したデッキなのでカード本体は既にこの端末にある
      }
      target.published_by = session ? session.nickname : '匿名';
      target.incomplete = !isComplete; // ★ 一覧の未完成バッジ表示用に保持（サーバーにも保存済み）
      deckSyncDirty.delete(deckId); // 公開して保存でサーバーと一致したので未反映の目印を外す
      target.notYetPublished = false; // ★ 追加：「公開して保存」を実際に経たので、以降は未完成／公開済みで判定する
      saveDecks(decks);
    }
    renderDeckListUI();
    showBanner(
      isComplete ? '保存して公開しました！' : '未完成として公開しました（通知なし）',
      isComplete ? '#dcfce7' : '#fef9c3',
      isComplete ? '#166534' : '#854d0e',
      isComplete ? Icons.html('checkCircle', {size:15}) : Icons.html('dot', {size:15})
    );
  } catch(e) {
    if (e && e.message === 'payload_too_large') {
      showBanner('画像が多すぎて公開できません（サーバー上限超え）。画像を減らすか、デッキを分けてください', '#fee2e2', '#991b1b', Icons.html('save', {size:15}));
    } else {
      showBanner('ローカルに保存しました（GitHub同期失敗）', '#fffbeb', '#92400e', Icons.html('save', {size:15}));
    }
  }
}

// ★ 作成済みカード一覧の描画。各行にドラッグハンドル（⠿）を付け、
//   data-key にカードの安定キー（cardKey）を持たせておく。
//   ドラッグ処理側はこの data-key を使って最終的な並び順を復元する。
function renderCreatedList() {
  const deck = decks.find(d => d.id === currentDeckId);
  const section = document.getElementById('created-section');
  const list    = document.getElementById('created-list');
  if (!deck||!deck.cards.length) { section.style.display='none'; return; }
  section.style.display='block';
  list.innerHTML = deck.cards.map((c,i) => `
    <div class="created-item" data-key="${esc(cardKey(c))}">
      <span class="drag-handle" title="ドラッグして並び替え">⠿</span>
      <div class="created-item-num">${i+1}</div>
      <div class="created-item-body">
        <div class="created-item-q">${cardType(c) !== 'normal' ? `<span class="created-item-type">${CARD_TYPE_LABELS[cardType(c)]}</span>` : ''}${esc(mathToPlainText(c.question))}</div>
        <div class="created-item-a">${esc(mathToPlainText(c.answer))}</div>
      </div>
      <div class="created-item-btns">
        <button class="btn btn-ghost btn-sm" onclick="openCardEditModal(${i})">編集</button>
        <button class="btn btn-danger btn-sm" onclick="deleteCardFromDeck(${i})">削除</button>
      </div>
    </div>`).join('');
}

// ============================================================
//  ★ 作成済みカードのドラッグ並び替えは Cardmaker-cardreorder.js に分離した
//  ─────────────────────────────────────────────
//  実体は別ファイルに移し、loadChunksInBackground() が背景で読み込む。
//  イベント委任のセットアップだけなので、こちらには呼び出し入口（プロキシ）
//  は不要。チャンクが読み込まれた時点で自動的にリスナーが登録される
//  （一覧の初期表示より後に読み込まれるが、編集画面を開いてカードを
//  ドラッグするまでには十分間に合う）。
// ============================================================

// ============================================================
//  ★ 追加：ホーム画面（デッキ・フォルダ一覧）の並び替え
//  ─────────────────────────────────────────────
//  ・スマホは横幅に余裕がないため、編集画面のような専用ハンドル（⠿）は
//    追加しない。代わりにカード本体（ボタン部分を除く）を長押しすると
//    そのまま並び替えモードに入る、という編集画面と同じ「掴んで動かす」
//    操作感をボタン無しで実現する。
//  ・短いタップはこれまで通り（フォルダを開く／何もしない）。
//    長押し＋移動、または長押しだけでも「ドラッグ扱い」とし、
//    指を離した瞬間に発生するクリックは openFolder 側で無視する
//    （cmDragJustEndedAt によるガード。冒頭のstate変数として定義済み）。
//  ・並び順はフォルダ・デッキ共通の data-key（例: "folder:xxx" / "deck:yyy"）で
//    保存し、フォルダ／デッキが混在したまま自由に並び替えられる。
//  ・renderDeckListUI() は毎回 #deck-grid の中身を丸ごと再生成するので、
//    要素ごとにリスナーを付けず、#deck-grid自体に1回だけイベント委任する。
// ============================================================
(function setupListDragReorder() {
  const grid = document.getElementById('deck-grid');
  if (!grid) return;

  const LONG_PRESS_MS  = 380; // これだけ指を止めたままにすると並び替えモードに入る
  const MOVE_CANCEL_PX = 10;  // 判定前にこれ以上動いたら「スクロール」とみなし長押しをキャンセル
  // ★ 修正：タッチ開始と同時に touch-action:none にしていたのをやめ、
  //   この時間（ms）だけ「様子見」してからtouch-action:noneを適用するようにする。
  //   詳細は onPointerDown 内のコメント参照。
  const TOUCH_ACTION_DELAY_MS = 60;

  // ★ 修正：grid の touch-action は 'pan-y'（縦スクロールはブラウザのネイティブ処理に任せる）にする。
  //   以前は常に 'none' にして、その代わりJSで手動スクロール（慣性込み）を
  //   再現していたが、ネイティブのスクロール感（滑らかさ・慣性・ラバーバンド等）
  //   には及ばず「うまくスクロールできない」原因になっていた。
  //   ─────────────────────────────────────────
  //   'pan-y' にしておくと、指を動かした瞬間にブラウザ側がそれを
  //   「スクロールしたいのだ」と判断してネイティブスクロールを開始してくれる
  //   （その際 pointercancel が飛んでくるので、下の onPointerUp 側で
  //   長押し判定を自動的にキャンセルできる）。
  //   一方、指を止めたまま LONG_PRESS_MS 経過すれば、その時点ではまだ
  //   ネイティブスクロールは始まっていないので、こちらで安全にドラッグ
  //   （並び替え）モードへ移行できる。
  grid.style.touchAction = 'pan-y';

  let pressTimer = null;
  let pressItem = null;
  let pressPointerId = null;
  let pressStartX = 0, pressStartY = 0;

  let dragEl = null;
  let startY = 0;
  let lastClientY = 0;
  let lastClientX = 0; // ★ 追加：フォルダの上に重なっているか判定するためX座標も保持する
  let autoScrollRAF = null;
  let scrollParent = null;

  // ★ 変更（2026/11/25）：デッキ／フォルダをドラッグ中、フォルダの上に重ねると青枠が出て、
  //   そのまま指を離すとそのフォルダの中へ入る（Windowsのエクスプローラーと同じ操作）。
  //   以前は重ねたまま少し待つとフォルダが自動で開き、掴んだ項目と一緒にページも移動していたが、
  //   今は現在のページに留まる。逆に、フォルダの中にいる時は画面上部の「外へ出す」バーへ
  //   重ねて（青枠）離すと、親フォルダへ移動する。
  // ★ 追加：指先の微妙な震え・elementFromPointの一瞬の誤検出などで、重ねているつもりでも
  //   一瞬だけ対象を見失うことがあるため、見失ってもすぐには青枠を消さず、この猶予時間内に
  //   同じ対象へ戻ってくればリセットしなかったことにする（猶予待ちの間に離した場合は対象外）。
  const HOVER_MISS_GRACE_MS = 200;
  let hoverFolderEl = null;
  let hoverFolderTimer = null;
  let hoverTargetId = null; // ★ 変更（2026/11/25）：重ねているフォルダのid（ルート＝null）。離した時にここへ入れる
  let hoverClearTimer = null; // ★ 追加：上記の猶予時間用タイマー
  let hoverBlockedEl = null; // ★ 追加：移動先として無効な対象に赤枠を出している間、その要素を覚えておく
  // ★ バグ修正：デッキ／フォルダを掴んだ位置がたまたま画面の上端／下端付近
  //   （例：スクロールしてすぐ見えている一番上の項目を掴んだ場合など）だと、
  //   指を全く動かしていないのに自動スクロールが始まり、そのまま一番上／
  //   一番下まで一瞬で並び替わってしまう不具合があった。
  //   これを防ぐため「掴んだ位置（dragOriginY）からその方向へ実際に
  //   指を動かした」場合にだけ自動スクロールを有効にする。
  let dragOriginY = 0;
  const EDGE_ARM_PX = 24; // これだけ掴んだ位置から動かして初めて自動スクロールが有効になる

  // ★ touch-action:noneは「指がほとんど動かないまま少し待った後」にだけ適用する
  //   （＝TOUCH_ACTION_DELAY_MS。詳細はonPointerDown内のコメント参照）。
  //   これにより、普通のスワイプ操作はtouch-actionに一切触れられることなく
  //   ネイティブスクロールがそのまま働く。万一、猶予時間内に既にtouch-action:none
  //   が適用された直後に指が動いてしまった場合（レアなタイミングのケース）だけ、
  //   ネイティブスクロールはもう使えないのでJSの手動スクロールで代わりに動かす。
  let touchActionItem = null;   // touch-actionをnoneにした対象（後で元に戻すため）
  let touchActionTimer = null;  // ★ 追加：touch-action:noneを適用するまでの「様子見」タイマー
  let manualScrollActive = false;
  let manualScrollParent = null;
  let manualScrollLastY = 0;
  let manualScrollPointerId = null; // ★ cancelPress()でpressPointerIdがnullになった後も
                                     //   同じ指の動きを追跡し続けるための専用ID
  // ★ 追加：長押し判定中（またはtouch-action:noneの間）にスワイプへ切り替わった際の
  //   「手動スクロール」が、touchmoveのたびにscrollTopを直接書き換えていたため、
  //   ネイティブスクロールの滑らかさ・慣性に比べて「がくがく」して見えていた。
  //   ─────────────────────────────────────────
  //   毎フレーム（requestAnimationFrame）でまとめて1回だけscrollTopを反映するように
  //   バッチ化し、体感の滑らかさをネイティブスクロールに近づける。
  let manualScrollPendingDelta = 0;
  let manualScrollRAF = null;

  function getItems() {
    return Array.from(grid.querySelectorAll(':scope > .deck-card'));
  }

  // ★ HTML構造に依存せず、実際にスクロールしている祖先要素を探す
  //   （このページの実際のスクロール領域は .cm-scroll-body だが、
  //   将来レイアウトが変わっても壊れないように動的に探す）
  function findScrollParent(el) {
    let node = el.parentElement;
    while (node) {
      const style = getComputedStyle(node);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
        return node;
      }
      node = node.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function autoScrollTick() {
    if (!dragEl || !scrollParent) { autoScrollRAF = null; return; }
    const rect = scrollParent.getBoundingClientRect();
    const edge = 60, maxSpeed = 14;
    let speed = 0;
    // ★ 修正：端に近いだけでなく、掴んだ位置からその方向へ実際に
    //   EDGE_ARM_PX 以上動かしていることも条件に加える。
    // 「外へ出す」バー表示中は、上向き自動スクロールの帯をバーの下端から数える
    //   （バーの判定と帯が重なると、スクロール中ずっと「外へ出す」になってしまうため）
    const barEl = document.getElementById('folder-exit-dropzone');
    const topLine = (barEl && barEl.style.display !== 'none') ? Math.max(rect.top, barEl.getBoundingClientRect().bottom) : rect.top;
    if (lastClientY < topLine + edge && lastClientY < dragOriginY - EDGE_ARM_PX) {
      speed = -maxSpeed * Math.min(1, (topLine + edge - lastClientY) / edge);
    } else if (lastClientY > rect.bottom - edge && lastClientY > dragOriginY + EDGE_ARM_PX) {
      speed = maxSpeed * Math.min(1, (lastClientY - (rect.bottom - edge)) / edge);
    }
    if (speed !== 0) {
      const before = scrollParent.scrollTop;
      scrollParent.scrollTop += speed;
      const actualDelta = scrollParent.scrollTop - before;
      if (actualDelta !== 0) { startY -= actualDelta; moveDrag(lastClientX, lastClientY); }
    }
    autoScrollRAF = requestAnimationFrame(autoScrollTick);
  }

  function beginDrag(item, clientY, initialDy) {
    initialDy = initialDy || 0; // ★ 追加：フォルダ切り替え直後の再開時、指の位置とカードの見た目を
                                 //   一致させるための初期オフセット（通常の掴み始めは0でよい）
    dragEl = item;
    cmListDragActive = true; // ★ ドラッグ中は renderDeckListUI() 側で再描画をスキップさせる
    startY = clientY - initialDy;
    lastClientY = clientY;
    dragOriginY = clientY; // ★ 追加：自動スクロール発動判定の基準点
    scrollParent = findScrollParent(grid);
    dragEl.classList.add('dragging');
    dragEl.style.position = 'relative';
    dragEl.style.zIndex = '10';
    dragEl.style.boxShadow = '0 6px 18px rgba(0,0,0,.20)';
    dragEl.style.opacity = '0.92';
    dragEl.style.touchAction = 'none';
    dragEl.style.transform = `translateY(${initialDy}px) scale(1.02)`;
    if (navigator.vibrate) navigator.vibrate(12); // ★ つかんだ瞬間に軽い振動でフィードバック（対応端末のみ）
    if (autoScrollRAF === null) autoScrollRAF = requestAnimationFrame(autoScrollTick);
    updateFolderExitDropzoneVisibility(); // ★ 追加：フォルダの中でドラッグを始めたら、上部の「外へ出す」受け皿を出す
  }

  function moveDrag(clientX, clientY) {
    if (!dragEl) return;
    lastClientY = clientY;
    lastClientX = clientX;
    const dy = clientY - startY;
    dragEl.style.transform = `translateY(${dy}px) scale(1.02)`;

    const dragRect = dragEl.getBoundingClientRect();
    const dragCenter = dragRect.top + dragRect.height / 2;

    const items = getItems();
    for (const other of items) {
      if (other === dragEl) continue;
      const r = other.getBoundingClientRect();
      const otherCenter = r.top + r.height / 2;
      const otherIsAfter = !!(dragEl.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (otherIsAfter && dragCenter > otherCenter) {
        grid.insertBefore(dragEl, other.nextSibling);
        startY = clientY;
        dragEl.style.transform = 'translateY(0px) scale(1.02)';
        break;
      } else if (!otherIsAfter && dragCenter < otherCenter) {
        grid.insertBefore(dragEl, other);
        startY = clientY;
        dragEl.style.transform = 'translateY(0px) scale(1.02)';
        break;
      }
    }

    // ★ 追加：フォルダの上に重なっているかどうかをチェックし、重なっていれば
    //   一定時間後に自動的にそのフォルダを開く
    checkHoverFolder(clientX, clientY);
  }

  // ★ 追加：指（ポインタ）の真下にあるフォルダカード、または画面上部のパンくず付近を調べ、
  //   少しの間そこに留まっていたら自動的に「フォルダの中へ入る」／「親フォルダへ戻る」を行う。
  //   ドラッグ中の要素自身は判定対象から除外する。
  const EXIT_ZONE_MARGIN_PX = 40; // 「外へ出す」バーの下側に足す当たり判定の余白
  function checkHoverFolder(clientX, clientY) {
    if (!dragEl) return;

    // ① まず「一覧の上端まで持ち上げたら親フォルダへ戻る」ゾーンを判定する
    //   （フォルダの中にいる時だけ。ルート表示中は戻り先が無いので対象外）
    //   ★ 修正：指の生の位置（clientY）ではなく、実際に見えているカード自身の
    //   上端で判定するようにした。#folder-exit-dropzoneは.cm-scroll-bodyの外
    //   （＝スクロール領域の外）にあるため、指の位置だけで判定すると、カードの
    //   見た目はスクロール領域の上端でクリップされて先に見えなくなってしまい
    //   （＝もう反応が無いように見える）、実際にはそこからさらに指を動かし
    //   続けないと反応しない、という分かりにくい挙動になっていた。カード自身が
    //   クリップされ始める（＝見えなくなる）のとほぼ同時に反応するようにする。
    const exitZone = getExitZoneRect();
    // ★ 2026/11/25：指がバー（＋下の余白）に入った、またはカードの上端がバーの少し手前まで来たら
    //   「外へ出す」にする。以前はカード上端がバーの下端に届くまで持ち上げる必要があり出しにくかった。
    //   余白(+40px)は一覧が先頭までスクロール済みの時だけ（スクロール中は上端付近のカードとの
    //   並び替えと区別できないため）。バーは一覧に重ねて表示している（一覧は押し下がらない）ので、掴んだ位置から上へ実際に
    //   動かした時だけ有効にする。これで掴んだ直後・ほぼ動かしていない時の誤反応を防ぐ。
    const movedUp = clientY < dragOriginY - EDGE_ARM_PX;
    if (exitZone && movedUp && (clientY <= exitZone.bottom + (scrollParent && scrollParent.scrollTop > 0 ? 0 : EXIT_ZONE_MARGIN_PX)
        || dragEl.getBoundingClientRect().top <= exitZone.bottom)) {
      const parentFolder = folders.find(f => f.id === currentFolderId);
      const parentId = parentFolder ? (parentFolder.parentId ?? null) : null;
      const dragKey = dragEl.dataset.key;
      let ok = true;
      if (dragKey.startsWith('folder:')) {
        ok = canMoveFolderTo(dragKey.slice('folder:'.length), parentId);
      } else {
        const deckId = resolveDeckIdFromDragKey(dragKey);
        ok = deckId ? canMoveDeckTo(deckId, parentId) : true;
      }
      if (ok) {
        applyHoverTarget(exitZone.el, parentId);
      } else {
        // ★ 追加：フォルダの階層制限等で「今は出せない」場合も、何も起きない
        //   （＝反応していないだけに見える）のではなく赤枠で理由があることを示す。
        applyBlockedHoverTarget(exitZone.el);
      }
      return;
    }

    // dragEl自身が指の真下にあるとelementFromPointがそれを拾ってしまうため、
    // 判定中だけ一時的にpointer-eventsを外して「透明」にする
    const prevPE = dragEl.style.pointerEvents;
    dragEl.style.pointerEvents = 'none';
    const under = document.elementFromPoint(clientX, clientY);
    dragEl.style.pointerEvents = prevPE;

    const folderCard = under ? under.closest('.folder-card') : null;

    if (folderCard && folderCard.parentElement === grid && folderCard !== dragEl) {
      const fid = folderCard.dataset.key.slice('folder:'.length);
      const dragKey = dragEl.dataset.key;
      // 掴んでいるのがフォルダで、その移動先が自分自身／自分の子孫フォルダの場合は
      // 開けない（無限ループ・不正な階層構造の防止。canMoveFolderToで判定）
      let allowed;
      if (dragKey.startsWith('folder:')) {
        allowed = canMoveFolderTo(dragKey.slice('folder:'.length), fid);
      } else {
        const deckId = resolveDeckIdFromDragKey(dragKey);
        allowed = !deckId || canMoveDeckTo(deckId, fid);
      }
      if (allowed) {
        applyHoverTarget(folderCard, fid);
      } else {
        // ★ 追加：例えばフォルダの階層が上限（10階層）に達していて移動できない場合など、
        //   「フォルダに重ねているのに何も起きない」という分かりにくさを解消するため、
        //   赤枠で「ここには移動できない」ことを示す（自動では開かない）。
        applyBlockedHoverTarget(folderCard);
      }
      return;
    }

    scheduleClearHoverFolder(); // ★ 修正：即座に消さず、少し待ってから消す（上のコメント参照）
    clearBlockedHover();
  }

  // ★ 追加：ドラッグ中、フォルダの中にいる間だけ画面上部に「外へ出す」受け皿バーを
  //   表示する。以前はパンくずリスト付近（狭く、スクロールで見えなくなることもある）に
  //   重ねる必要があったが、常に画面最上部に留まる大きな専用スペースに変更した。
  function updateFolderExitDropzoneVisibility() {
    const bar = document.getElementById('folder-exit-dropzone');
    if (!bar) return;
    bar.style.display = (dragEl && currentFolderId) ? '' : 'none';
  }

  // ★ 追加：② のゾーン判定用。画面上部の「外へ出す」受け皿バーの位置を返す。
  //   ルート表示中（受け皿が非表示）は戻り先が無いのでnullを返す。
  function getExitZoneRect() {
    const bar = document.getElementById('folder-exit-dropzone');
    if (!bar || bar.style.display === 'none') return null;
    const r = bar.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, el: bar };
  }

  // ★ 追加：ホバー対象（フォルダカード or パンくず）が確定した際の共通処理。
  //   同じ対象に留まり続けている間だけタイマーを進め、離れたらリセットする。
  function applyHoverTarget(el, targetFolderId) {
    clearBlockedHover(); // ★ 追加：直前まで赤枠（移動不可）だった場合はそれを消す
    // ★ 追加：猶予時間中に対象を再検出できた（同じ対象でも別の対象でも）ので、
    //   保留中の「消す」予約はキャンセルする（hoverFolderTimer自体はそのまま継続）。
    if (hoverClearTimer) { clearTimeout(hoverClearTimer); hoverClearTimer = null; }
    if (hoverFolderEl === el) { hoverTargetId = targetFolderId; return; } // 既に同じ対象に青枠を出している
    clearHoverFolder();
    hoverFolderEl = el;
    hoverTargetId = targetFolderId;
    // ★ 変更（2026/11/25）：Windowsのように、重ねている間は青枠を出すだけにし、
    //   フォルダは自動では開かない。指を離した時（endDrag）にそのフォルダの中へ入れる。
    hoverFolderEl.style.outline = '3px solid #3b82f6';
    hoverFolderEl.style.outlineOffset = '-3px';
  }

  // ★ 追加：対象を見失った瞬間に即座に消さず、HOVER_MISS_GRACE_MSだけ待ってから消す。
  //   その間にapplyHoverTargetが呼ばれれば（＝対象を再検出できれば）、このタイマーは
  //   キャンセルされ、進行中のホバー判定（hoverFolderTimer）は途切れない。
  function scheduleClearHoverFolder() {
    if (!hoverFolderEl || hoverClearTimer) return; // 何もホバーしていない／既に予約済みなら何もしない
    hoverClearTimer = setTimeout(() => {
      hoverClearTimer = null;
      clearHoverFolder();
    }, HOVER_MISS_GRACE_MS);
  }

  function clearHoverFolder() {
    if (hoverClearTimer) { clearTimeout(hoverClearTimer); hoverClearTimer = null; }
    if (hoverFolderTimer) { clearTimeout(hoverFolderTimer); hoverFolderTimer = null; }
    if (hoverFolderEl) {
      hoverFolderEl.style.outline = '';
      hoverFolderEl.style.outlineOffset = '';
      hoverFolderEl = null;
    }
  }

  // ★ 追加：移動先として無効な対象（フォルダの階層上限に達している等、
  //   canMoveFolderTo/canMoveDeckToがfalseを返すケース）に重ねている間、
  //   「反応していないだけ」に見えないよう赤枠で知らせる。自動では開かない
  //   （hoverFolderTimer自体を持たない、開ける方のホバー状態とは別物）。
  function applyBlockedHoverTarget(el) {
    clearHoverFolder(); // 開ける方のホバー状態（青枠・タイマー）は解除しておく
    if (hoverBlockedEl === el) return; // 既に同じ対象に赤枠を出している
    clearBlockedHover();
    hoverBlockedEl = el;
    hoverBlockedEl.style.outline = '3px solid #ef4444';
    hoverBlockedEl.style.outlineOffset = '-3px';
  }

  function clearBlockedHover() {
    if (hoverBlockedEl) {
      hoverBlockedEl.style.outline = '';
      hoverBlockedEl.style.outlineOffset = '';
      hoverBlockedEl = null;
    }
  }

  // ★ 変更（2026/11/25）：指を離した時に、重ねていたフォルダの中（戻りゾーンなら親フォルダ）へ
  //   項目を実際に移動する。以前はフォルダを自動で開いて一緒にページも移動していたが、
  //   今は現在のページに留まり、移動した項目だけが一覧から消える。
  async function dropDraggedIntoFolder(key, targetFolderId) {
    if (key.startsWith('folder:')) {
      const fid = key.slice('folder:'.length);
      const f = folders.find(x => x.id === fid);
      if (!f) return false;
      f.parentId = targetFolderId; // 楽観的にローカルへ反映
      saveFoldersCache(folders);
      fetch(`${API_BASE}save_folder`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: getLoginSession()?.session_token, id: f.id, name: f.name, parent_id: targetFolderId, nickname: getLoginSession()?.nickname }),
        signal: AbortSignal.timeout(8000),
      }).then(res => res.json()).then(data => {
        if (!data.ok) showBanner('フォルダ移動のサーバー反映に失敗しました', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
        else fetchAndMergeFolders().catch(() => {});
      }).catch(() => showBanner('フォルダ移動のサーバー反映に失敗しました（この端末には保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15})));
    } else {
      const d = key.startsWith('deck:')
        ? decks.find(x => x.filename === key.slice('deck:'.length))
        : decks.find(x => x.id === key.slice('localdeck:'.length));
      if (!d) return false;
      if (d.filename) {
        const loaded = await loadDeckCardsWithRecovery(d.id);
        if (!loaded) return false; // 「やめる」を選んだ場合は移動しない
      }
      d.folderId = targetFolderId;
      saveDecks(decks);
      if (d.filename) {
        queueSyncDeckToServer(d).then(ok => {
          if (!ok) showBanner('サーバーへの移動の反映に失敗しました（ローカルには保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
        });
      }
    }
    return true;
  }

  function endDrag(allowDrop = true) {
    if (!dragEl) return;
    // ★ 変更（2026/11/25）：青枠が出ている（＝今まさにフォルダの上に重なっている）状態で
    //   離したら、そのフォルダへ入れる。対象を見失って猶予待ち（hoverClearTimer）の間は対象外。
    const dropKey = dragEl.dataset.key;
    // allowDrop=false は pointercancel（システムジェスチャー等で中断）。この場合は移動しない。
    const dropTarget = (allowDrop && hoverFolderEl && !hoverClearTimer) ? { id: hoverTargetId } : null;
    clearHoverFolder(); // ★ ドロップ時にフォルダのハイライト・自動オープン待ちタイマーを解除する
    clearBlockedHover(); // ★ 追加：赤枠（移動不可）が出たままだった場合も解除する
    if (autoScrollRAF !== null) { cancelAnimationFrame(autoScrollRAF); autoScrollRAF = null; }
    dragEl.classList.remove('dragging');
    dragEl.style.transform = '';
    dragEl.style.zIndex = '';
    dragEl.style.boxShadow = '';
    dragEl.style.opacity = '';
    dragEl.style.position = '';
    dragEl.style.touchAction = '';
    dragEl = null;
    updateFolderExitDropzoneVisibility(); // ★ 追加：ドラッグ終了で受け皿を隠す
    cmListDragActive = false; // ★ 再描画スキップガードを解除（次のポーリングで最新状態に更新される）

    // ★ DOM上の最終的な並び順（data-key）をこのフォルダのスコープに保存する
    const orderedKeys = getItems().map(it => it.dataset.key).filter(k => !(dropTarget && k === dropKey));
    const orderFolderId = currentFolderId;
    const saveOrderNow = () => saveListOrder(orderFolderId, orderedKeys);
    if (!dropTarget) saveOrderNow();  // 移動する場合は、移動が成功してから並び順を確定する

    // ★ フォルダ／公開済みデッキ（＝みんなに共有される項目）が含まれていれば、
    //   サーバーにも反映して他の人の一覧にも同じ並びを届ける。
    //   自分だけの下書きデッキしか含まれていない場合はサーバー通信自体を省略する。
    const pushOrder = () => {
      if (orderedKeys.some(isSharedOrderKey)) {
        pushSharedOrderToServer(orderFolderId, orderedKeys).then(ok => {
          if (!ok) showBanner('並び替えのサーバー反映に失敗しました（この端末には保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
        });
      }
    };
    if (!dropTarget) pushOrder();

    // ★ 指を離した瞬間に発生するクリックで意図せずフォルダが開かないようにするガード
    cmDragJustEndedAt = Date.now();

    if (dropTarget) {
      dropDraggedIntoFolder(dropKey, dropTarget.id)
        .then(moved => { if (moved) { saveOrderNow(); pushOrder(); } })
        .catch(() => showBanner('フォルダへの移動に失敗しました', '#fffbeb', '#92400e', Icons.html('warning', {size:15})))
        .finally(() => renderDeckListUI()); // 移動した項目を現在の一覧から取り除く
    }
  }

  function cancelPress() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    if (touchActionTimer) { clearTimeout(touchActionTimer); touchActionTimer = null; } // ★ 追加
    pressItem = null; pressPointerId = null;
    // ★ 追加：実際のドラッグに移行しなかった（＝dragElがまだ無い）場合だけ、
    //   ここで再描画ブロックを解除する。既にドラッグ中（dragElあり）の場合は
    //   endDrag() 側の解除に任せる（そちらの方が後）。
    if (!dragEl) cmListDragActive = false;
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragEl) return; // 既に別の指・別のポインタでドラッグ中
    const item = e.target.closest('.deck-card');
    if (!item || item.parentElement !== grid) return;
    // ▶プレイ／✏️メニューなどのボタンから始まった場合は、通常のタップ操作を優先する
    if (e.target.closest('button, .btn, .icon-btn, a')) return;

    pressItem = item;
    pressPointerId = e.pointerId;
    pressStartX = e.clientX;
    pressStartY = e.clientY;
    // ★ バグ修正：長押し判定が成立する前（pressTimer発火前）の待機中に
    //   バックグラウンドポーリングなどから renderDeckListUI() が呼ばれて
    //   #deck-grid が丸ごと作り直されると、pressItem が新しいDOMから浮いた
    //   「孤立した古い要素」になってしまう。その状態で長押しが成立して
    //   beginDrag(pressItem, ...) が呼ばれると、既に画面上に新しく描画された
    //   本物の項目とは別に、この孤立した古い要素も見た目上表示されてしまい、
    //   「デッキ／フォルダが一時的に2つ表示される」不具合の原因になっていた。
    //   これを防ぐため、長押し判定中（＝指を置いてから離す/確定するまでの間）も
    //   ドラッグ中と同様に再描画をスキップさせる。
    cmListDragActive = true;

    if (e.pointerType === 'touch') {
      // ★ 修正：以前はタッチ開始と同時にtouch-action:noneにしていたが、
      //   これだと普通にスワイプでスクロールしたいだけの操作でも、その瞬間だけ
      //   ネイティブスクロールが止められてしまい「スワイプしづらい／引っかかる」
      //   原因になっていた（この後JS側の手動スクロールに切り替わるが、
      //   慣性が無いぶんネイティブスクロールより明らかに動きが重くなる）。
      //   ─────────────────────────────────────────
      //   そこで、指を置いてからTOUCH_ACTION_DELAY_MSの間だけ「様子見」し、
      //   その間に指がある程度動けば「スクロールしたいのだ」と判断して
      //   このタイマーをキャンセルする（＝touch-actionには一切触れず、
      //   ネイティブスクロールに完全に任せる。onPointerMove側もこの場合は
      //   手動スクロールへ切り替えない）。
      //   逆に、その間ほとんど動かなければ「長押し（並び替え）したいのだ」と
      //   判断してtouch-action:noneを適用する。このタイミングであれば、
      //   まだ最初のtouchmoveが発生していないため、iOS Safariでも問題なく
      //   反映される（「長押し成立後（380ms後）まで遅らせると手遅れになる」
      //   というのは、その間に指がある程度動いてしまっているケースの話）。
      manualScrollParent = findScrollParent(item);
      manualScrollLastY = e.clientY;
      manualScrollActive = false;
      touchActionTimer = setTimeout(() => {
        touchActionTimer = null;
        if (pressItem !== item) return; // 既に指を離した／スクロールに切り替わっていたら何もしない
        touchActionItem = item;
        touchActionItem.style.touchAction = 'none';
      }, TOUCH_ACTION_DELAY_MS);
    }

    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (!pressItem) return;
      // ★ 追加の安全策：万一ここまでの間に何らかの理由で pressItem が
      //   #deck-grid から外れてしまっていたら（＝孤立した古い要素なら）、
      //   ドラッグを開始せずに静かに諦める（見た目上の複製を防ぐ）。
      if (!pressItem.isConnected || pressItem.parentElement !== grid) { cancelPress(); return; }
      try { pressItem.setPointerCapture(pressPointerId); } catch (_) {}
      lastClientX = pressStartX; // ★ フォルダ重なり判定の初期X座標
      beginDrag(pressItem, pressStartY);
    }, LONG_PRESS_MS);
  }

  // ★ 追加：手動スクロールの差分（manualScrollPendingDelta）を、画面の描画タイミング
  //   （requestAnimationFrame）に合わせて1フレームに1回だけ scrollTop へ反映する。
  function manualScrollTick() {
    manualScrollRAF = null;
    if (!manualScrollActive) { manualScrollPendingDelta = 0; return; }
    if (manualScrollPendingDelta !== 0 && manualScrollParent) {
      manualScrollParent.scrollTop += manualScrollPendingDelta;
      manualScrollPendingDelta = 0;
    }
  }

  function onPointerMove(e) {
    if (dragEl && e.pointerId === pressPointerId) {
      e.preventDefault();
      moveDrag(e.clientX, e.clientY);
      return;
    }
    // ★ 長押し判定キャンセル後も、cancelPress()でpressPointerIdはnullに
    //   なってしまうため、同じ指の手動スクロールは別IDで追跡を続ける。
    if (manualScrollActive && e.pointerId === manualScrollPointerId) {
      e.preventDefault();
      // ★ 修正：以前はここで毎回 scrollTop を直接書き換えていたため、
      //   touchmoveイベントの発火間隔のブレがそのまま描画のガタつき
      //   （がくがく）として見えてしまっていた。
      //   ここでは差分を貯めておくだけにし、実際の反映は下のrAFループで
      //   画面の描画タイミングに合わせて1回ずつまとめて行うことで、
      //   ネイティブスクロールに近い滑らかさにする。
      const delta = manualScrollLastY - e.clientY; // 指を上に動かした→下にスクロール
      manualScrollPendingDelta += delta;
      manualScrollLastY = e.clientY;
      if (manualScrollRAF === null) manualScrollRAF = requestAnimationFrame(manualScrollTick);
      return;
    }

    if (pressPointerId === null || e.pointerId !== pressPointerId) return; // 追跡中の指以外は無視

    // 長押し確定前：しきい値を超えて動いたら「スクロールしたいのだ」とみなし、
    // 長押し判定をキャンセルする。
    // ★ タッチの場合は touch-action:none にしてあるためネイティブスクロールは
    //   もう発生しないので、以降はこちらで手動スクロールを行う。
    if (pressTimer) {
      const dx = e.clientX - pressStartX, dy = e.clientY - pressStartY;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        // ★ 修正：touch-actionがまだ'none'になっていない（＝touchActionTimerがまだ
        //   発火していない）場合は、ネイティブスクロールがまだ生きているということなので
        //   JSの手動スクロールへ切り替える必要はない（切り替えると二重にスクロールして
        //   カクつく）。touchActionItemが既にセットされている場合だけ、ネイティブ
        //   スクロールがもう使えない状態なので手動スクロールで代わりに動かす。
        if (e.pointerType === 'touch' && touchActionItem) {
          manualScrollPointerId = e.pointerId;
          manualScrollActive = true;
        }
        cancelPress();
      }
    }
  }

  function resetTouchAction() {
    if (manualScrollRAF !== null) { cancelAnimationFrame(manualScrollRAF); manualScrollRAF = null; }
    manualScrollPendingDelta = 0;
    if (touchActionItem) { touchActionItem.style.touchAction = ''; touchActionItem = null; }
    manualScrollActive = false;
    manualScrollParent = null;
    manualScrollPointerId = null;
  }

  function onPointerUp(e) {
    if (dragEl && e.pointerId === pressPointerId) { endDrag(e.type !== 'pointercancel'); cancelPress(); resetTouchAction(); return; }
    if (e.pointerId === pressPointerId) { cancelPress(); resetTouchAction(); return; }
    if (e.pointerId === manualScrollPointerId) { resetTouchAction(); }
  }

  grid.addEventListener('pointerdown', onPointerDown);
  grid.addEventListener('pointermove', onPointerMove, { passive: false });
  grid.addEventListener('pointerup', onPointerUp);
  grid.addEventListener('pointercancel', onPointerUp);

  // ★ 追加の保険：フォルダの自動オープン／自動で戻る操作の直後は、指が一時的に
  //   #deck-grid の外（パンくず付近など）にあることがあり、万一ポインターキャプチャの
  //   張り直しがうまく効かない端末があっても、指を離した／キャンセルされたイベント自体は
  //   documentまでは必ずバブリングしてくる。ここで拾って必ず後片付け（endDrag等）が
  //   走るようにし、touch-action:none等が要素に残り続ける事故を防ぐ。
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerUp);

  // ★ 修正：並び替え中にスマホの画面が勝手にスクロールしてしまう不具合の対策。
  //   ─────────────────────────────────────────
  //   このコードは「触れた瞬間に対象カードの touch-action を 'none' にすれば、
  //   その後のブラウザのネイティブスクロールを抑えられる」という前提で
  //   組まれているが、実機（特にAndroid Chromeなど）では pointerdown 内で
  //   touch-action を書き換えても、タイミングによってはブラウザ側の
  //   ジェスチャー判定に間に合わず、ネイティブの縦スクロールが始まってしまう
  //   ことがある。その場合、長押しでドラッグが「始まったように見える」のに
  //   指を動かすと画面ごとスクロールしてしまう、という症状になる。
  //   touch-action の設定タイミングに依存しない、より確実な方法として、
  //   素の touchmove イベントを passive:false で監視し、このカード上で
  //   長押し判定中・ドラッグ中・手動スクロール中のいずれかであれば
  //   毎回 e.preventDefault() してネイティブスクロールの発生自体を止める。
  function onNativeTouchMove(e) {
    // ★ 修正：以前は「長押し判定中（pressPointerId !== null）」というだけで
    //   毎回 preventDefault していたため、ただのスワイプでも最初の一瞬だけ
    //   ネイティブスクロールが止められ「スワイプしづらい」原因になっていた。
    //   touchActionItem（＝実際にtouch-action:noneを適用した対象）がある時だけ
    //   preventDefaultすれば十分で、それ以外（様子見中）はネイティブスクロールに
    //   触れないようにする。
    if (dragEl || manualScrollActive || touchActionItem) {
      e.preventDefault();
    }
  }
  grid.addEventListener('touchmove', onNativeTouchMove, { passive: false });
})();

async function deleteCardFromDeck(idx) {
  const ok = await showCmConfirm({
    title: 'このカードを削除しますか？', okLabel: '削除する', okStyle: 'danger',
  });
  if (!ok) return;
  const deck = decks.find(d => d.id === currentDeckId);
  deck.cards.splice(idx, 1); saveDecks(decks);
  document.getElementById('edit-counter').textContent = deck.cards.length + '枚';
  renderCreatedList();
  // ★ 修正：追加時と同じ理由で、削除もサーバー登録済みなら即座に反映しておく
  //   （そうしないと、次に編集画面を開いたときの強制リロードで
  //     削除前の古いカードがサーバーから復活してしまう）
  if (deck.filename) queueSyncDeckToServer(deck);
}
async function confirmLeaveEdit() {
  const ok = await showCmConfirm({
    title: '編集を終了しますか？', desc: '一覧画面に戻ります。',
    okLabel: '終了する', okStyle: 'blue',
  });
  if (ok) showScreen('list');
}

// ── カード編集モーダル（デッキ編集画面 / 学習画面 共通） ─────
let editingDeckId  = null;
let editingCardKey = null;
let editingContext = 'editor'; // 'editor'（デッキ編集画面）| 'study'（プレイ中）

// ★ 追加：カード編集モーダル内での画像編集用バッファ
//   デッキ編集画面の新規カード作成用バッファ（imgBuf）とは別に持つことで、
//   モーダルを開いている最中に新規カード作成側のバッファを壊さないようにする。
let editImgBuf = { q: [], a: [], e: [] };
// ★ 追加：img-file-input の change イベントが「新規カード作成用（editor）」と
//   「カード編集モーダル用（modal）」のどちらから呼ばれたかを区別するためのフラグ
let imgContext = 'editor';

// ★ 追加：カード編集モーダルを開く前に、公開済みデッキなら
//   サーバーから最新のカードを読み込み直しておく（一度だけ）。
//   ─────────────────────────────────────────
//   他の端末・他の人が先に編集して公開していた場合、古いキャッシュの
//   まま編集して保存すると、その人の変更を上書きして消してしまう。
//   これを防ぐため、モーダルを開く直前に必ず最新化する。
//   （失敗時は loadDeckCardsWithRecovery が再試行/中止をユーザーに委ねる）
async function reloadCardBeforeEdit(deckId) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck || !deck.filename) return true; // 未公開デッキはローカルのみなので不要
  // ★ 修正：例えば「10番のカードを作って次へ→すぐ6番を編集」のように、
  //   直前の追加/削除のサーバー同期（queueSyncDeckToServer）がまだ完了していない
  //   状態でここに来ることがある。その状態でいきなり強制リロードすると、
  //   サーバーがまだ知らない直前の変更がこの端末からも消えてしまうため、
  //   まず保留中の同期処理の完了を待ってから最新化する。
  await waitForPendingSync(deckId);
  return await loadDeckCardsWithRecovery(deckId);
}

async function openCardEditModal(idx) {
  const deck = decks.find(d => d.id === currentDeckId);
  if (!deck) return;
  // ★ 修正：ここは「今まさにこの端末で開いているデッキ編集画面」の中で、
  //   同じデッキの別のカードを編集するケース。openEditDeck() が
  //   この編集セッションの最初に既にサーバーから最新化しており、それ以降の
  //   追加・削除もローカル→サーバーの順に同期キューへ積まれている。
  //   ここで毎回さらに強制的にサーバーから取り直すと、
  //   直前に送った変更がサーバー側にまだ反映しきっていない（反映に数秒かかる等）
  //   タイミングでは、その反映前の古い内容で上書きしてしまい、
  //   「10番を作って次へ→すぐ6番を編集」のような操作でカードが消える事故に
  //   つながっていた。この画面の中で編集する分には、この端末のローカルの内容が
  //   最新であることは保証されているため、強制リロードはしない。
  const freshCard = deck.cards[idx];
  if (!freshCard) return;
  openCardEditModalCommon(deck.id, freshCard, 'editor');
}

// ★ プレイ中に今表示しているカードを編集する
async function editCurrentStudyCard() {
  const c = studyCards[studyIdx];
  if (!c) return;
  const deckId = c.__deckId || studyDeckId; // ★
  const key = cardKey(c);

  const ok = await reloadCardBeforeEdit(deckId);
  if (!ok) return; // ユーザーが読み込みを中止した

  const deck = decks.find(d => d.id === deckId);
  const freshCard = deck ? deck.cards.find(x => cardKey(x) === key) : null;
  if (!freshCard) {
    await showCmAlert({ title: 'このカードは既に削除されています', desc: '最新の内容に更新しました。' });
    return;
  }
  openCardEditModalCommon(deckId, freshCard, 'study');
}

let editingIsQuizChoice = false; // ★ 互換用：編集中のカードが選択式かどうか（editingCardType === 'choice' と同じ）
let editingCardType = 'normal';   // ★ 編集モーダルで今選んでいる種別（保存時にこの種別で書き戻す）
let editingOrigType = 'normal';   // ★ 編集を始めたときの種別（種別を変えたかどうかの判定用）

function openCardEditModalCommon(deckId, c, context) {
  editingDeckId  = deckId;
  editingCardKey = cardKey(c);
  editingContext = context;
  editingOrigType = cardType(c);

  document.getElementById('modal-edit-q').value = mathToPlainText(c.question);
  autoResize(document.getElementById('modal-edit-q'));
  document.getElementById('modal-edit-q').dispatchEvent(new Event('input', { bubbles: true }));

  // ★ 変更：種別を編集中に切り替えられるよう、全種別の入力欄を最初にまとめて用意しておき、
  //   applyModalEditType() では表示/非表示だけを切り替える（切り替えても書きかけの内容は消えない）。
  //   他の種別の欄には、元の値があればそれを、無ければ空欄を入れておく。
  const t = editingOrigType;
  document.getElementById('modal-edit-a').value = t === 'normal' ? mathToPlainText(c.answer) : '';
  document.getElementById('modal-edit-e').value = mathToPlainText(c.explanation || '');
  ['modal-edit-a','modal-edit-e'].forEach(id => {
    const el = document.getElementById(id);
    autoResize(el);
    el.dispatchEvent(new Event('input', { bubbles: true })); // ★ 既存の数式プレビューを反映させる
  });
  // ★ 旧形式（correct_index単数）のカードにも対応する
  const correctIndices = Array.isArray(c.correct_indices) ? c.correct_indices
    : (typeof c.correct_index === 'number' ? [c.correct_index] : []);
  renderChoiceEditorRows('modal-edit-choice',
    t === 'choice' && Array.isArray(c.choices) ? c.choices : ['', ''],
    t === 'choice' ? correctIndices : []);
  renderOrderEditor('modal-edit-order',
    t === 'order' && Array.isArray(c.order_items) && c.order_items.length ? c.order_items : ['', ''],
    t === 'order' && Array.isArray(c.order_distractors) ? c.order_distractors : [],
    t === 'order' ? c.order_style : 'list');

  // ★ 追加：既存の画像をモーダル専用バッファへコピーして表示する
  //   （元の配列を直接触らず、保存時にまとめて書き戻すため）
  editImgBuf = {
    q: [...(c.imgs_q || [])],
    a: [...(c.imgs_a || [])],
    e: [...(c.imgs_e || [])],
  };
  ['q','a','e'].forEach(k => renderModalImgStrip(k));

  applyModalEditType(t);
  document.getElementById('card-edit-ok').style.display  = 'none';
  document.getElementById('card-edit-err').style.display = 'none';
  openModal('modal-card-edit');
}

// ★ 追加：編集モーダルの種別を切り替える（表示する入力欄を出し分けるだけ）
function applyModalEditType(type) {
  const t = CARD_TYPES.includes(type) ? type : 'normal';
  editingCardType = t;
  editingIsQuizChoice = t === 'choice';
  syncCardTypeSegment('modal-edit-type-seg', t);
  document.getElementById('modal-edit-answer-block').style.display      = t === 'normal' ? '' : 'none';
  document.getElementById('modal-edit-choices-block').style.display     = t === 'choice' ? '' : 'none';
  document.getElementById('modal-edit-order-block').style.display       = t === 'order' ? '' : 'none';
}

function showCardEditError(errBar, msg) {
  errBar.innerHTML = Icons.html('close', {size:14}) + ' ' + esc(msg);
  errBar.style.display = 'block';
  setTimeout(() => errBar.style.display = 'none', 3000);
}

// ★ 追加：編集後のカード内容を、プレイ中の配列（studyCards）の同じカードにも書き戻す。
//   以前は deck.cards と同じオブジェクト参照だったため自動的に反映されていたが、
//   カード編集前に deck.cards を丸ごと読み込み直すようになったため、
//   もはや同じ参照とは限らない。取りこぼさないよう明示的に書き戻す
//   （種別を変えた場合に旧種別のフィールドが残らないよう、対象のキーは一度消してから写す）。
const CARD_CONTENT_KEYS = ['type', 'question', 'answer', 'explanation', 'imgs_q', 'imgs_a', 'imgs_e',
  'choices', 'correct_indices', 'correct_index', 'order_items', 'order_distractors', 'order_style'];
function syncEditedCardToStudy(deck, card) {
  const studySameIdx = studyCards.findIndex(sc =>
    cardKey(sc) === editingCardKey && (sc.__deckId || studyDeckId) === deck.id
  );
  if (studySameIdx === -1) return null;
  const sc = studyCards[studySameIdx];
  CARD_CONTENT_KEYS.forEach(k => { delete sc[k]; });
  CARD_CONTENT_KEYS.forEach(k => {
    if (card[k] !== undefined) sc[k] = Array.isArray(card[k]) ? [...card[k]] : card[k];
  });
  return sc;
}

async function saveCardEdit() {
  const q = document.getElementById('modal-edit-q').value.trim();
  const errBar = document.getElementById('card-edit-err');
  const type = editingCardType;

  const deck = decks.find(d => d.id === editingDeckId);
  if (!deck) { closeModal('modal-card-edit'); return; }
  const idx = deck.cards.findIndex(c => cardKey(c) === editingCardKey);
  if (idx === -1) { closeModal('modal-card-edit'); return; }

  // ── 種別ごとの入力チェックと、書き戻す内容の組み立て ──
  let typeData;
  const explanation = document.getElementById('modal-edit-e').value.trim();
  if (type === 'choice') {
    const { choices: rawChoices, correct } = readChoiceEditorState('modal-edit-choice');
    const choices = rawChoices.map(c => c.trim());
    // ★ 単一/複数正解は問題ごとに正解チェックの数で自動的に決まる（1個＝択一、2個以上＝複数回答）。
    //   ここでは「1つも選ばれていない」ことだけをエラーにする。
    if (!q || choices.some(c => !c) || correct.length === 0) {
      showCardEditError(errBar, '問題文・すべての選択肢・正解を1つ以上選ぶことはすべて必須です');
      return;
    }
    if (await warnIfBugChars(q, 'modal-edit-q')) return;
    for (let i = 0; i < choices.length; i++) {
      if (await warnIfBugChars(choices[i], `modal-edit-choice-choice-${i}`)) return;
    }
    if (await warnIfBugChars(explanation, 'modal-edit-e')) return;
    typeData = { choices, correct };
  } else if (type === 'order') {
    const { items, distractors, style } = readOrderEditorTrimmed('modal-edit-order');
    if (!q) { showCardEditError(errBar, '問題文は必須です'); return; }
    const err = orderFieldsError(items, distractors, style);
    if (err) { showCardEditError(errBar, err); return; }
    if (await warnIfBugChars(q, 'modal-edit-q')) return;
    for (let i = 0; i < items.length; i++) {
      if (await warnIfBugChars(items[i], `modal-edit-order-item-${i}`)) return;
    }
    for (let i = 0; i < distractors.length; i++) {
      if (await warnIfBugChars(distractors[i], 'modal-edit-order-rows')) return;
    }
    if (await warnIfBugChars(explanation, 'modal-edit-e')) return;
    if (await warnIfDuplicateOrSameCard(deck, q, orderAnswerText(items, style), explanation, idx, 'order')) return;
    typeData = { items, distractors, style };
  } else {
    const a = document.getElementById('modal-edit-a').value.trim();
    if (!q || !a) { showCardEditError(errBar, '問題文と解答は必須です'); return; }
    if (await warnIfBugChars(q, 'modal-edit-q')) return;
    if (await warnIfBugChars(a, 'modal-edit-a')) return;
    if (await warnIfBugChars(explanation, 'modal-edit-e')) return;
    if (await warnIfDuplicateOrSameCard(deck, q, a, explanation, idx)) return;
    typeData = { answer: a };
  }

  // 既存オブジェクトを直接書き換える（種別が変わった場合は旧種別のフィールドを片付ける）
  const card = deck.cards[idx];
  card.question    = q;
  card.explanation = explanation;
  // 解答の画像は通常カードで使い、解説の画像は全種別で使う。
  card.imgs_q = [...editImgBuf.q];
  card.imgs_a = type === 'normal' ? [...editImgBuf.a] : [];
  card.imgs_e = [...editImgBuf.e];
  applyCardTypeFields(card, type, typeData);

  syncEditedCardToStudy(deck, card);

  saveDecks(decks);
  closeModal('modal-card-edit');

  if (editingContext === 'study') {
    // 通常カードのまま中身だけ変えた場合は、めくり状態を保ったまま表示だけ更新する。
    // 種別が変わった／選択式・並び替えの場合は解答欄の作りが変わるので、カードを描き直す。
    if (type === 'normal' && editingOrigType === 'normal') refreshStudyCardDisplay(card);
    else renderStudyCard();
  } else if (editingContext === 'listview') {
    // ★ 追加：一覧表示画面から編集した場合はその一覧を再描画する
    renderListView();
  } else {
    renderCreatedList();
  }

  // ★ 公開済みならサーバー（GitHub）側にも反映する
  if (deck.filename) {
    const ok = await queueSyncDeckToServer(deck);
    if (ok) {
      showBanner('保存しました', '#dcfce7', '#166534', Icons.html('save', {size:15}));
    } else {
      showBanner('サーバーへの反映に失敗しました（ローカルには保存済み）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    }
  } else {
    // 未公開デッキはローカル保存のみ
    showBanner('保存しました（ローカル）', '#dcfce7', '#166534', Icons.html('save', {size:15}));
  }
}

// プレイ中の表示だけを更新（めくり状態はそのまま維持）
function refreshStudyCardDisplay(c) {
  // ★ 反転モードなら問題⇔解答を入れ替えて表示する（データ自体は変えない）
  const rev = studyReverse && cardType(c) === 'normal'; // ★ 反転は通常カードだけ
  const qText = rev ? c.answer   : c.question;
  const qImgs = rev ? c.imgs_a   : c.imgs_q;
  const aText = rev ? c.question : c.answer;
  const aImgs = rev ? c.imgs_q   : c.imgs_a;

  setMathText(document.getElementById('study-q-text'), qText);
  renderImgList(document.getElementById('study-q-imgs'), qImgs);
  setMathText(document.getElementById('study-a-text'), aText);
  renderImgList(document.getElementById('study-a-imgs'), aImgs);
  renderStudyExplanation(c);
}

function renderStudyExplanation(card) {
  const text = card.explanation || '';
  const images = card.imgs_e || [];
  setMathText(document.getElementById('study-e-text'), text);
  renderImgList(document.getElementById('study-e-imgs'), images);
  document.getElementById('study-expl-wrap').style.display = text || images.length ? '' : 'none';
}

// ── デッキ名変更 ──────────────────────
let renamingDeckId = null;
let renamingFromEdit = false;
async function openRename(id, fromEdit) {
  const deck = decks.find(d => d.id === id);
  if (!deck) return;   // 編集中に裏の同期でデッキが一覧から消えた場合
  renamingDeckId = id;
  renamingFromEdit = !!fromEdit;
  const currentSubject = deck.subject || '';
  const currentName = currentSubject && deck.name.startsWith(currentSubject + ' ')
    ? deck.name.slice(currentSubject.length + 1) : deck.name;
  document.getElementById('modal-rename-input').value = currentName;
  document.getElementById('modal-rename-desc').value = deck.description || ''; // ★ 追加：説明欄も一緒に編集する
  // ★ 追加：まだサーバー未登録（非公開・作成中のローカル下書き）のデッキだけ
  //   「公開予定」トグルを表示する。既にサーバー登録済み（filenameあり）の
  //   デッキは、公開予定を取り消したい場合は既存の「非公開に戻す」メニューを使う。
  const planRow = document.getElementById('modal-rename-plan-publish-row');
  // 編集画面から開いた場合は、編集画面のボタン類（保存/公開して保存）が
  // 開いた時点の登録状態で決まっているため、登録状態が変わる「公開予定」は出さない
  if (!deck.filename && !renamingFromEdit) {
    planRow.style.display = '';
    document.getElementById('modal-rename-plan-publish').checked = deck.planPublish !== false;
  } else {
    planRow.style.display = 'none';
  }
  // ★ 追加：漢字デッキのON/OFF（多肢選択デッキ・クイズ過去問では出さない）
  const kanjiRow = document.getElementById('modal-rename-kanji-row');
  const canKanji = !isQuizPlayDeck(deck);
  kanjiRow.style.display = canKanji ? '' : 'none';
  document.getElementById('modal-rename-kanji').checked = !!deck.kanjiMode;
  const sel = document.getElementById('modal-rename-subject');
  sel.innerHTML = '<option value="">読み込み中…</option>';
  openModal('modal-rename');
  try {
    // ★ cache: 'no-store' を追加
    const res  = await fetch(`${API_BASE}channels?guild_id=${GUILD_ID}`, { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok || !data.channels.length) throw new Error();
    sel.innerHTML = '<option value="">科目なし</option>' +
      data.channels.map(c =>
        `<option value="${esc(c.name)}"${c.name === currentSubject ? ' selected' : ''}>${esc(c.name)}</option>`
      ).join('');
  } catch(e) {
    // ★ 修正：currentSubject（deck.subject）はデッキ作成者が自由に設定できる文字列。
    //   未エスケープでinnerHTMLへ挿入するとXSSになるため esc() を通す。
    sel.innerHTML = `<option value="${esc(currentSubject)}">${esc(currentSubject) || '（取得失敗）'}</option>`;
  }
  setTimeout(() => document.getElementById('modal-rename-input').focus(), 150);
}
async function saveRename() {
  const subject = document.getElementById('modal-rename-subject').value;
  const input   = document.getElementById('modal-rename-input').value.trim();
  if (!input) return;
  if (await warnIfBugChars(input, 'modal-rename-input')) return;
  const description = document.getElementById('modal-rename-desc').value.trim(); // ★ 追加
  if (description && await warnIfBugChars(description, 'modal-rename-desc')) return;
  const deck = decks.find(d => d.id === renamingDeckId);
  const newName = subject ? `${subject} ${input}` : input;
  // ★ 追加：まだサーバー未登録のデッキのみ、公開予定トグルの変更を反映する
  const wasPlanPublish = deck.planPublish !== false;
  let planPublishChanged = false;
  if (!deck.filename && !renamingFromEdit) {
    const nowPlanPublish = document.getElementById('modal-rename-plan-publish').checked;
    if (nowPlanPublish !== wasPlanPublish) planPublishChanged = true;
    deck.planPublish = nowPlanPublish;
  }
  deck.subject = subject;
  deck.name    = newName;
  deck.description = description || null; // ★ 追加
  if (!isQuizPlayDeck(deck)) deck.kanjiMode = document.getElementById('modal-rename-kanji').checked ? true : null; // ★ 漢字デッキのON/OFF
  saveDecks(decks);
  closeModal('modal-rename');
  renderDeckListUI();
  // 編集画面のヘッダーからの変更でも、すぐ新しい名前を表示する
  const editingThis = renamingFromEdit && currentDeckId === deck.id;
  if (currentDeckId === deck.id) {
    document.getElementById('edit-deck-title').textContent = deck.name;
    const dBox = document.getElementById('edit-deck-desc');
    if (dBox) { dBox.textContent = deck.description || ''; dBox.style.display = deck.description ? '' : 'none'; }
  }

  // ★ 追加：公開予定が「なし→あり」に変わった場合、この時点でサーバーへ登録し、
  //   他の人の一覧にも「作成中」として表示されるようにする。
  if (!deck.filename && planPublishChanged && deck.planPublish) {
    await announceNewDeckToServer(deck.id);
    renderDeckListUI();
  }

  // ★ 公開済みならサーバー側のファイルも更新する（通知はしない）
  //   ※ カード本体が未読み込みでも、renameだけならcardsが空でも
  //     サーバー側は既存ファイルの中身を維持したまま名前だけ変えたいところだが、
  //     save_cards は cards を丸ごと上書きする仕様なので、未読み込みのまま
  //     送るとカードが消えてしまう。そのため rename 前に必ず読み込んでおく。
  //   ★ 修正：cardsLoaded=true のキャッシュがあっても古い可能性があるため必ず
  //     最新化する。失敗時も loadDeckCardsWithRecovery が回復手段を提示するので、
  //     rename操作だけがずっとできなくなる、ということはない。
  if (deck.filename && editingThis) {
    // 編集画面から変更した場合：カードは編集画面を開いた時点で最新を読み込み済みで、
    // 以降の追加・編集はこの手元の deck.cards に積まれている。ここでサーバーから
    // 取り直すと、名前変更の通信中に追加したカードが上書きで消えるため、取り直さず、
    // 順番待ち（queueSyncDeckToServer）で現在の内容をそのまま同期する。
    await waitForPendingSync(deck.id);
    // 待っている間に decks が作り直されている場合があるため、最新の参照で同期する
    const ok = await queueSyncDeckToServer(decks.find(d => d.id === deck.id) || deck);
    if (!ok) showBanner('サーバーへの名前変更の反映に失敗しました', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
    return;
  }
  if (deck.filename) {
    // ★ 追加：この直後の強制リロードでローカルの変更（追加/削除など未同期分）が
    //   消えてしまわないよう、まず直前の同期処理が終わるのを待つ。
    await waitForPendingSync(deck.id);
    const loaded = await loadDeckCardsWithRecovery(deck.id);
    if (!loaded) {
      showBanner('名前の変更はローカルには反映されています（サーバーへの反映は未実施）', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
      return;
    }
    const ok = await queueSyncDeckToServer(deck);
    if (!ok) showBanner('サーバーへの名前変更の反映に失敗しました', '#fffbeb', '#92400e', Icons.html('warning', {size:15}));
  }
}

// ★ 追加：デッキごとに「直近のサーバー同期処理」を1本の待ち合わせ可能なPromiseとして
//   直列に繋いでおくための仕組み。
//   ─────────────────────────────────────────────
//   カードを次々に追加・削除する場面（例：10問作って「次へ」で連続作成）では、
//   1回1回の syncDeckToServer() 完了を待たずに次の操作へ進めるようにしたい
//   （待つとテンポが悪くなる）一方で、「作成済みリストから別の問題（例：6番）を
//   タップして編集する」ときは reloadCardBeforeEdit() が強制的にサーバーから
//   最新カードを取り直すため、直前の追加分の同期がまだ完了していないと
//   その追加分がサーバーに存在しないまま上書き取得されて消えてしまう。
//   これを防ぐため、同期を開始するときは必ず queueSyncDeckToServer() を通し、
//   強制リロードの直前で waitForPendingSync() を使ってその完了を待ち合わせる。
const deckSyncPromises = new Map(); // deckId -> 直近の同期処理のPromise
// ★ 追加：サーバーへ反映できていない（反映中、または失敗した）デッキのid。
//   fetchAndMergeDecks() がこのデッキのカードを「古いキャッシュ」と誤判定して
//   空に戻さないための目印。反映が成功した時点で外す。
const deckSyncDirty = new Set();
function queueSyncDeckToServer(deck) {
  deckSyncDirty.add(deck.id);
  const prev = deckSyncPromises.get(deck.id) || Promise.resolve();
  const next = prev.then(() => syncDeckToServer(deck)).catch(() => false)
    .then(ok => { if (ok && deckSyncPromises.get(deck.id) === next) deckSyncDirty.delete(deck.id); return ok; });
  deckSyncPromises.set(deck.id, next);
  return next;
}
async function waitForPendingSync(deckId) {
  const pending = deckSyncPromises.get(deckId);
  if (pending) { try { await pending; } catch(e) {} }
}

// ★ サーバー（bot.py MAX_CONTENT_LENGTH=32MB）の上限を超える本文は、送っても413で
//   弾かれ、しかも毎回デッキ全体を送るため以後ずっと同期できなくなる。送る前に判定して
//   原因（画像が多すぎる）を案内する。余裕を見て30MBを上限とする。
const DECK_BODY_MAX_BYTES = 30 * 1024 * 1024;
function deckBodyTooLarge(bodyStr) {
  return new Blob([bodyStr]).size > DECK_BODY_MAX_BYTES;
}
function warnDeckTooLarge(deckKey) {
  // 呼び出し側が false を受けて出す汎用の失敗バナーに上書きされないよう、少し遅らせて出す
  setTimeout(() => showBanner('このデッキは画像が多すぎて同期できません（約30MB超）。画像を減らすか、デッキを分けてください', '#fee2e2', '#991b1b', Icons.html('save', {size:15})), 150);
}

// ★ 公開済みデッキの内容をサーバーに反映する共通処理（通知なし）
async function syncDeckToServer(deck) {
  try {
    if (deck.filename && deck.cardsLoaded === false) return false; // 本体を外した状態では送らない（0枚上書き防止）
    const cards = serverPayloadCards(deck); // ★ choices/correct_indicesも含めて画像も同期する
    const session = getLoginSession();
    const _syncBody = JSON.stringify({
        name: deck.name,
        cards,
        filename: deck.filename,
        guild_id: GUILD_ID,
        session_token: session ? session.session_token : undefined,
        subject: deck.subject || null,
        description: deck.description || null, // ★ 追加：デッキの説明欄（任意）
        folder_id: deck.folderId || null, // ★ フォルダ所属（みんなで共有）
        publisher_id: session ? session.student_id : null,
        publisher_nickname: deck.published_by || (session ? session.nickname : '匿名'),
        silent: true, // ★ 通知しない
        incomplete: !!deck.incomplete, // ★ 未完成フラグを維持したままサーバーへ反映する
        kanji_mode: deck.kanjiMode || null, // ★ 漢字デッキかどうか
        choice_mode: deckChoiceModeForServer(deck), // ★ 多肢選択デッキかどうかを維持したまま反映する
    });
    if (deckBodyTooLarge(_syncBody)) { warnDeckTooLarge(deck.id || deck.filename || deck.name); return false; }
    const res = await fetch(`${API_BASE}save_cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: _syncBody,
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '不明なエラー');
    deck.count = cards.length; // ★ サーバーへ実際に送った枚数（書きかけの並び替えカードは含めない）
    saveDecks(decks);
    return true;
  } catch (e) {
    console.warn('[cardmaker] syncDeckToServer failed:', e && e.message ? e.message : e); // 失敗理由の切り分け用
    return false;
  }
}

// ── 学習データ（わからないマーク／続きから／完了記録）の端末間共有 ──
//   ★ 以前はブラウザのlocalStorageだけに保存していたため、別の端末を
//     使うと見えなかった。ログイン（student_id）に紐付けてサーバー
//     （GitHub）側にも保存し、他の端末からも同じ状態を見られるようにする。
//   ・考え方は list_order.json / folders.json と同じ：
//     「サーバーが正、ローカルのキャッシュは届くまでの間だけ即座に
//     表示するために使う」。オフライン・通信失敗時もローカルキャッシュで
//     即座に読み書きでき、通信は裏側で試みるだけなので操作は止めない。
const STUDY_DATA_CACHE_KEY = `cardmaker_study_data_cache_v1_${GUILD_ID}`;
migrateGuildScopedLocalKey('cardmaker_study_data_cache_v1', STUDY_DATA_CACHE_KEY);
function loadStudyDataCache() {
  try {
    const d = JSON.parse(localStorage.getItem(STUDY_DATA_CACHE_KEY));
    if (d && typeof d === 'object') {
      return { unsure: d.unsure || {}, progress: d.progress || {}, completed: d.completed || {}, seen: d.seen || {}, hidden: d.hidden || {} };
    }
  } catch (e) {}
  return { unsure: {}, progress: {}, completed: {}, seen: {}, hidden: {} };
}
function saveStudyDataCache() {
  try { localStorage.setItem(STUDY_DATA_CACHE_KEY, JSON.stringify(studyDataCache)); } catch (e) {}
}
let studyDataCache = loadStudyDataCache();

// ★ 修正（バグ修正）：わからないマーク／続きから進捗／完了記録を「端末間で
//   正しく同期するためのキー」に変換する。
//   ─────────────────────────────────────────────
//   deck.id は fetchAndMergeDecks() が「この端末で初めてそのデッキを見たとき」
//   に genId() でその場限り採番するローカル専用のIDで、同じ公開済みデッキでも
//   端末（あるいは同じ端末でも別のブラウザ／別に「ホーム画面に追加」したPWA）
//   ごとに毎回バラバラの値になる。これをそのままサーバー同期のキーに使って
//   いたため、ある端末で付けた「わからない」マークが、そのデッキを別のIDで
//   認識している他の端末には決して同じキーとして現れず、「別端末で変更しても
//   反映されない」という不具合になっていた。
//   サーバー側で全端末共通なのは deck.filename（公開時にサーバーが発行し、
//   以降ずっと変わらない）なので、公開済みデッキは必ずこちらをキーに使う。
//   まだ公開していない（この端末だけのローカル下書き）デッキは他の端末には
//   そもそも存在しないので、これまで通りローカルIDで構わない
//   （'local:' を付けて deck.filename と衝突しないようにするだけ）。
function studyDataDeckKey(deck) {
  if (!deck) return null;
  return deck.filename || ('local:' + deck.id);
}

// デッキ/フォルダを進捗・完了記録のキーに変換する（サーバー側と共通の形式）。
// フォルダのidは元々サーバー発行の共通IDなのでそのまま使える。
function studyItemKey(isFolder, id) {
  if (isFolder) return 'folder:' + id;
  const deck = decks.find(d => d.id === id);
  return 'deck:' + (studyDataDeckKey(deck) ?? id); // 万一見つからない場合は従来通りIDをそのまま使う
}

// ★ サーバーから自分の学習データを取得し、キャッシュへ反映する
async function fetchAndMergeStudyData() {
  const session = getLoginSession();
  if (!session || !session.session_token) return false;
  // ★ 修正（不具合修正）：直前に押した「わからない」等がまだサーバーへ届いて
  //   いない状態でここに来ると、その変更を含まない古い内容で丸ごと上書き
  //   してしまう（pushStudyDataToServer側のコメント参照）。送信中のものが
  //   あれば、それらが片づく（成功・失敗を問わず一段落する）まで待ってから取得する。
  //   ★ 追加：ここでの待ち合わせは「取得を始める前」時点のものだけが対象。
  //   取得（fetch）が実際に通信している最中に新しい変更が始まった場合、
  //   その変更をサーバーが反映する前のレスポンスを受け取ってしまう可能性が
  //   まだ残るため、下（応答を受け取った直後）でもう一度確認する。
  if (_pendingStudyDataPushes.length) {
    await Promise.allSettled(_pendingStudyDataPushes);
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    // ★ session_tokenはURLクエリに載せない（ブラウザ履歴・アクセスログ・Refererに
    //   残るリスクがあるため）。Authorizationヘッダで送る。
    const qs = new URLSearchParams({ guild_id: GUILD_ID });
    const res = await fetch(`${API_BASE}get_study_data?${qs.toString()}`, {
      signal: controller.signal, cache: 'no-store',
      headers: { 'Authorization': 'Bearer ' + session.session_token },
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) return false;
    // ★ 追加：通信中に新しい変更が始まっていたら、この応答は「その変更を
    //   含まない古いスナップショット」かもしれないので、上書きせずに諦める
    //   （＝ローカルの変更を守る。次回のポーリングで改めて取得し直せば十分）。
    if (_pendingStudyDataPushes.length) return false;
    studyDataCache = {
      unsure:    data.data.unsure    || {},
      progress:  data.data.progress  || {},
      completed: data.data.completed || {},
      seen:      data.data.seen      || {},
      hidden:    data.data.hidden    || {},
    };
    saveStudyDataCache();
    return true;
  } catch (e) {
    return false; // 通信失敗時はローカルキャッシュのまま使い続ける
  }
}

// ★ 修正（不具合修正）：わからないマーク等を送信中（まだサーバーに届いたか
//   確定していない間）に、他端末の変更を拾うための定期同期（checkStudyDataUpdate、
//   15秒間隔）が割り込むと、サーバー側がまだ更新される前の古い内容で
//   studyDataCache を丸ごと上書きしてしまい、送ったはずの「わからない」が
//   消えて見える不具合があった。送信中のPromiseを覚えておき、
//   fetchAndMergeStudyData側でそれらの完了を待ってから取得することで、
//   この競合を防ぐ。
let _pendingStudyDataPushes = [];

// 学習データをサーバーへ送る共通処理（失敗しても操作自体は止めない）
// ★ 追加（不具合修正、2026/08/26）：わからないマークを付けてすぐ外す、
//   といった短時間の連続操作で、後から送ったはずのリクエストより先に
//   古いリクエストの処理が完了してしまうことがあった（fetch()はブラウザ・
//   ネットワークの都合で発行順どおりに完了するとは限らず、サーバー側も
//   Flaskのスレッドで並行に処理するため、先に届いたリクエストの処理が
//   遅れて後発のリクエストに追い越されうる）。追い越されると、新しい方の
//   状態（例：外した後）を、古い方の状態（例：付けた状態）が後から上書き
//   してしまい、「わかる率」が実態より下がっていくように見える不具合の
//   原因になっていた。同じ生徒のファイルへの保存はすべてこの関数を通る
//   ため、ここで直列化する（前回の送信が完了するまで次を送らない）ことで、
//   サーバー側への到達順を必ず発行順どおりに保つ。
let _studyDataPushChain = Promise.resolve();

async function pushStudyDataToServer(path, body) {
  const session = getLoginSession();
  if (!session || !session.session_token) return false;
  const waitForTurn = _studyDataPushChain.catch(() => {}); // 前回が失敗していても自分の番は来るようにする
  let myTurnDone;
  _studyDataPushChain = new Promise(resolve => { myTurnDone = resolve; });
  await waitForTurn;
  const promise = _pushStudyDataToServerImpl(path, body);
  _pendingStudyDataPushes.push(promise);
  try {
    return await promise;
  } finally {
    _pendingStudyDataPushes = _pendingStudyDataPushes.filter(p => p !== promise);
    myTurnDone();
  }
}
async function _pushStudyDataToServerImpl(path, body) {
  const session = getLoginSession();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token, ...body }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    return !!data.ok;
  } catch (e) {
    return false;
  }
}

// ── わからないマーク ──────────────────
//   ★ 修正：deckId（ローカル専用ID）ではなく studyDataDeckKey()（端末間で
//     共通の filename ベースのキー）で studyDataCache.unsure を引く・書き込む。
//     呼び出し側は deckId を渡すだけでよい（互換性のため引数は変えていない）。
function getUnsureSet(deckId) {
  const deck = decks.find(d => d.id === deckId);
  const key = studyDataDeckKey(deck) ?? deckId;
  const arr = studyDataCache.unsure[key];
  return new Set(Array.isArray(arr) ? arr : []);
}
function saveUnsureSet(deckId, set) {
  const deck = decks.find(d => d.id === deckId);
  const key = studyDataDeckKey(deck) ?? deckId;
  const arr = [...set];
  if (arr.length) studyDataCache.unsure[key] = arr;
  else delete studyDataCache.unsure[key];
  saveStudyDataCache();
  pushStudyDataToServer('save_unsure', { deck_id: key, unsure: arr });
}

// ── 自分だけ非表示にしたカード ──────────────────
//   本人専用の設定（他の人の表示には影響しない）。非表示にしたカードは
//   プレイ（すべて／わからないだけ／続きから）の出題から外れ、一覧では薄く表示される。
function getHiddenSet(deckId) {
  const deck = decks.find(d => d.id === deckId);
  const key = studyDataDeckKey(deck) ?? deckId;
  const arr = studyDataCache.hidden[key];
  return new Set(Array.isArray(arr) ? arr : []);
}
function saveHiddenSet(deckId, set) {
  const deck = decks.find(d => d.id === deckId);
  const key = studyDataDeckKey(deck) ?? deckId;
  const arr = [...set];
  if (arr.length) studyDataCache.hidden[key] = arr;
  else delete studyDataCache.hidden[key];
  saveStudyDataCache();
  pushStudyDataToServer('save_hidden', { deck_id: key, hidden: arr });
}
function isCardHidden(c) {
  return getHiddenSet(c.__deckId || studyDeckId).has(cardKey(c));
}

// ── みんなの「わかる率」用：実際に学習した（表示した）カードの記録 ──
//   ★「わからない」と違い、一度記録したカードキーは外れない（学習済みという事実は
//     消えないため）。公開デッキ（filenameあり）だけが対象（非公開デッキは
//     「他の人」がいないので集計の意味がない）。
function markCardSeen(deckId, card) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck || !deck.filename) return;
  const key = deck.filename;
  const already = studyDataCache.seen[key] || [];
  const cKey = cardKey(card);
  if (already.includes(cKey)) return; // 既に記録済みなら通信しない
  const arr = [...already, cKey];
  studyDataCache.seen[key] = arr;
  saveStudyDataCache();
  pushStudyDataToServer('save_seen', { deck_id: key, seen: arr });
}

// ★ カードごとの「わかる率」データ（loadUnderstandingBadge()で取得したキャッシュ）。
//   key: "<デッキのfilename>:<カードキー>" → [わからないが付いていない人数, 学習した人数]
//   未取得の間はnull。
let studyCardUnderstanding = null;

// ★ 追加：学習画面右上に「みんなのわかる率」を出す（自分だけでなく、その公開デッキを
//   学習した全員分のデータをまとめて取得しておく）。
//   フォルダをまとめてプレイしている場合は、対象フォルダ内の公開デッキ全部をまとめて取得する。
//   非公開デッキだけの場合は「他の人」がいないので出さない。
//   ★ 2026/09/04：以前はデッキ全体で合算した1つの数値を表示していたが、デッキ内の
//   複数カード分を足し算すると「実際の生徒数よりずっと大きい延べ数」になってしまい、
//   人数として誤解を招くとの指摘を受け、bot.py側もカードごとの内訳を返すように変更した。
//   このバッジも今表示中のカード1枚だけの「何人中何人がわかっているか」を示す
//   （更新は updateUnderstandingBadgeForCurrentCard() が担当。カードが切り替わるたびに
//   renderStudyCard() から呼ばれる）。
async function loadUnderstandingBadge() {
  studyCardUnderstanding = null;
  updateUnderstandingBadgeForCurrentCard(); // 取得できるまでは非表示にしておく
  const session = getLoginSession();
  if (!session || !session.session_token) return;
  const targetDecks = studyIsFolder
    ? folderPlayDecks.filter(d => d.filename)
    : decks.filter(d => d.id === studyDeckId && d.filename);
  const filenames = [...new Set(targetDecks.map(d => d.filename))];
  if (!filenames.length) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    // ★ session_tokenはURLクエリに載せない（get_study_dataと同じ理由）。Authorizationヘッダで送る。
    const qs = new URLSearchParams({ guild_id: GUILD_ID, filenames: filenames.join(',') });
    const res = await fetch(`${API_BASE}deck_understanding?${qs.toString()}`, {
      signal: controller.signal, cache: 'no-store',
      headers: { 'Authorization': 'Bearer ' + session.session_token },
    });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) return;
    studyCardUnderstanding = data.cards || {};
    updateUnderstandingBadgeForCurrentCard();
  } catch (e) {} // 通信失敗時は出さないだけ（学習自体は止めない）
}

// ★ 追加：カードが所属するデッキのfilenameを引く（study-understand-badgeなど、
//   カード単位でサーバー側データ（bot.py側のstudyDataDeckKeyと同じ形式）と
//   突き合わせる処理で使う）。
function studyCardDeckFilename(card) {
  const deckId = studyIsFolder ? card.__deckId : studyDeckId;
  const deck = decks.find(d => d.id === deckId);
  return deck ? deck.filename : null;
}

// ★ 追加：今表示中の1枚のカードについて「わかる率」バッジを最新化する。
//   loadUnderstandingBadge()の取得完了時と、renderStudyCard()でカードが
//   切り替わるたびに呼ぶ。
function updateUnderstandingBadgeForCurrentCard() {
  const badge = document.getElementById('study-understand-badge');
  if (!badge) return;
  badge.style.display = 'none';
  badge.onclick = null;
  if (!studyCardUnderstanding) return; // まだ取得できていない
  const c = studyCards[studyIdx];
  if (!c) return;
  const filename = studyCardDeckFilename(c);
  if (!filename) return;
  const stat = studyCardUnderstanding[`${filename}:${cardKey(c)}`];
  // ★ まだ誰も（自分も含め）このカードを学習していなければ、0%という誤解を招く表示はしない
  if (!stat) return;
  const [understood, studied] = stat;
  const pct = Math.round((understood / studied) * 100);
  badge.innerHTML = `${Icons.cmHtml('globe', {size:13})} わかる率 ${pct}%`;
  badge.title = `このカードを学習した人のうち「わからない」が付いていない人数（${understood}/${studied}人）`;
  // ★ タップすると「何人中何人」かをダイアログで表示する
  //   （titleのホバー表示はスマホでは見られないため、タップでも確認できるようにする）
  badge.onclick = () => showCmAlert({
    title: 'このカードのわかる率',
    desc: `このカードを学習した人のうち、今「わからない」が付いていない人数です。\n\n${understood} / ${studied} 人`,
  });
  badge.style.display = '';
}

// ★ 追加（2026/11/29）：CardMakerのプレイ時間は、勉強タイマー(StudyLog)とは完全に別のカウントで測る。
//   ・プレイ開始で card_play_start（サーバーが、動いている勉強タイマーを一時停止して別カウントを開始）。
//   ・プレイ終了（完走／画面を離れる）で card_play_end（サーバーが即座に勉強ログへ保存し、止めていた勉強タイマーを再開）。
//   ・プレイ中は30秒ごとに生存通知（heartbeat）を送る。閉じられて通知が途絶えたら、サーバーが数分以内に自動で確定・保存する。
//   ・画面が隠れたら一時停止、戻ったら再開。時間はサーバー時計だけで数える（ここから所要時間は送らない）。
//   ・完全にベストエフォート：失敗してもプレイ自体は止めない。
let cardSess = null; // {id, p, ended}
let cardBeatTimer = null;
function cardPlayPost(ep, extra, keepalive) {
  const session = getLoginSession();
  if (!session || !session.session_token || !GUILD_ID) return Promise.resolve(null);
  return fetch(`${API_BASE}${ep}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: !!keepalive,
    body: JSON.stringify(Object.assign({ guild_id: GUILD_ID, session_token: session.session_token }, extra || {})),
    signal: keepalive ? undefined : AbortSignal.timeout(8000),
  }).then(r => r.json()).catch(() => null);
}
let lastCardArgs = { title: '', subject: null };
let cardSuperseded = false; // 別端末・別画面の操作で置き換えられて止まった（bfcache復帰でも奪い返さない）
function startCardPlay(title, subject) {
  lastCardArgs = { title, subject };
  cardSuperseded = false;
  endCardPlay(); // 前のプレイが残っていれば先に確定する
  const s = { id: null, ended: false, title, subject };
  cardSess = s;
  s.p = (async () => {
    const r = await cardPlayPost('card_play_start', { title: title || '', subject: subject || null });
    if (r && r.ok) s.id = r.session_id;
    if (s.ended && s.id) cardPlayPost('card_play_end', { session_id: s.id }); // 開始の応答待ち中に終わった分
  })();
  if (cardBeatTimer) clearInterval(cardBeatTimer);
  cardBeatTimer = setInterval(() => {
    if (!cardSess || cardSess.ended || !cardSess.id || document.visibilityState !== 'visible') return;
    const sidSent = cardSess.id;
    cardPlayPost('card_play_heartbeat', { session_id: sidSent }).then(r => restartCardPlayIfLost(r, sidSent));
  }, 30000);
}
// サーバー側で確定済み（別画面での勉強タイマー操作・長時間の中断など）で記録が途切れたら、学習画面にいる限り新しく始め直す
function restartCardPlayIfLost(r, sid) {
  const s = cardSess;
  if (!r || r.ok !== false || !s || s.ended || s.id !== sid) return; // 古いセッションIDへの応答は無視する
  // 画面が隠れている間にサーバーが確定した(no_session)ときだけ始め直す。別端末・別画面の操作で置き換えられた(superseded)ときは、奪い合いにならないよう何もしない
  if (r.error === 'no_session' && studyScreenActive()) startCardPlay(s.title, s.subject);
  else if (r.error === 'superseded') { s.ended = true; cardSess = null; cardSuperseded = true; if (cardBeatTimer) { clearInterval(cardBeatTimer); cardBeatTimer = null; } }
}
function studyScreenActive() {
  return !!document.getElementById('screen-study')?.classList.contains('active');
}
function endCardPlay(keepalive) {
  const s = cardSess;
  if (!s || s.ended) return;
  s.ended = true; cardSess = null;
  if (cardBeatTimer) { clearInterval(cardBeatTimer); cardBeatTimer = null; }
  if (s.id) cardPlayPost('card_play_end', { session_id: s.id }, keepalive);
}
document.addEventListener('visibilitychange', () => {
  const s = cardSess;
  if (!s || s.ended || !s.id) return;
  const hidden = document.visibilityState === 'hidden';
  cardPlayPost(hidden ? 'card_play_pause' : 'card_play_resume', { session_id: s.id }, true).then(r => { if (!hidden) restartCardPlayIfLost(r, s.id); });
});
// iOS等では閉じる操作でvisibilitychangeしか届かないことがあるが、pagehideが来たら確実に終了を送る（来なくてもサーバーが通知途絶で自動確定する）
window.addEventListener('pagehide', () => endCardPlay(true));

// ── 旧方式（勉強タイマーを自動開始していた版）の後始末（この版のみ。次の版で削除） ──
//   更新前に自動開始された計測の目印(cm_pending_timer_memo)が残っている端末で、一度だけ従来の終了処理を走らせて片付ける。
let autoStartInFlight = null;
let autoPausedByHide = false;
async function finishLegacyAutoTimer() {
  try {
    if (autoStartInFlight) { try { await autoStartInFlight; } catch (e) {} } // 開始処理の完了を待つ
    const raw = localStorage.getItem('cm_pending_timer_memo');
    if (!raw) return;
    const pending = JSON.parse(raw);
    if (!pending || !pending.memo) { localStorage.removeItem('cm_pending_timer_memo'); return; }
    // 古い目印（24時間超）は、別の計測を誤って止めないよう破棄する
    if (pending.ts && Date.now() - pending.ts > 24 * 3600 * 1000) { localStorage.removeItem('cm_pending_timer_memo'); return; }

    const session = getLoginSession();
    if (!session || !session.session_token || !GUILD_ID) return;

    const qs = new URLSearchParams({ guild_id: GUILD_ID });
    const stateRes = await fetch(`${API_BASE}timer_state?${qs.toString()}`, {
      cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: { 'Authorization': 'Bearer ' + session.session_token },
    });
    const state = await stateRes.json();
    // ★ 画面が隠れた(スリープ等)ときに自動で一時停止した分は、そのまま確定処理に進める
    // ★ 目印に控えた計測ID（timer_id）が今のタイマーと違えば、このプレイが始めたものではない
    //   （別端末・別画面で止めて始め直された計測など）。触らず、目印だけ消す（隠れたときの一時停止も計測IDで照合してから送るので、他の計測を止めてはいない）。
    if (state.ok && pending.timer_id != null && state.timer_id != null && pending.timer_id !== state.timer_id) {
      localStorage.removeItem('cm_pending_timer_memo');
      autoPausedByHide = false;
      return;
    }
    const pausedByHide = autoPausedByHide && state.ok && state.state === 'paused';
    autoPausedByHide = false;
    if (!state.ok || (state.state !== 'running' && !pausedByHide)) {
      // 既に本人が別の画面（StudyLog等）で止めている等、このプレイ発の予約は
      // もう役目を終えているので消す。
      localStorage.removeItem('cm_pending_timer_memo');
      return;
    }

    // ★ 一時停止中の既存タイマーに合流していた場合（base_sec>0）は、自動保存も停止もしない。
    //   合流前の手動計測を消さないよう、一時停止に戻すだけにして、保存はStudyLog側の手動に任せる。
    if ((pending.base_sec || 0) > 0) {
      if (!pausedByHide) {
        if (pending.timer_id == null) return; // 計測IDが無い古い形式は触らない
        const pr = await (await fetch(`${API_BASE}timer_pause`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token, timer_id: pending.timer_id }),
          signal: AbortSignal.timeout(5000),
        })).json();
        if (!pr.ok) return; // 失敗時は目印を残す（次回の終了処理で再試行）
      }
      localStorage.removeItem('cm_pending_timer_memo');
      return;
    }

    const paused = pausedByHide ? state : await (await fetch(`${API_BASE}timer_pause`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token }),
      signal: AbortSignal.timeout(5000),
    })).json();
    if (!paused.ok) return; // 失敗時は何もしない（サーバー側はrunningのまま残る＝データは失われない）

    const mins = Math.floor(Math.max(0, (paused.accumulated_sec || 0) - (pending.base_sec || 0)) / 60);
    if (mins < 1) {
      // 1分未満は記録の価値が無い（StudyLog側の既存ルールと同じ）ので破棄する
      await fetch(`${API_BASE}timer_stop`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token }),
        signal: AbortSignal.timeout(5000),
      });
      localStorage.removeItem('cm_pending_timer_memo');
      return;
    }

    if (!pending.subject) return; // 科目不明のため自動保存できない。休憩中のまま残す。

    const saveRes = await fetch(`${API_BASE}add_study_log`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guild_id: GUILD_ID, session_token: session.session_token,
        date: new Date().toISOString().slice(0, 10),
        subject: pending.subject, minutes: mins, memo: pending.memo,
        student_id: session.id, nickname: session.nickname, method: 'timer',
      }),
      signal: AbortSignal.timeout(8000),
    });
    const saved = await saveRes.json();
    if (saved.ok) {
      await fetch(`${API_BASE}timer_stop`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token }),
        signal: AbortSignal.timeout(5000),
      });
      localStorage.removeItem('cm_pending_timer_memo');
    }
    // 保存に失敗した場合は何もしない：サーバー側は一時停止のまま残るので、
    // 後でStudyLog側から手動保存／破棄できる（データは失われない）。
  } catch (e) {} // ベストエフォート：失敗してもプレイの終了自体は止めない
}


setTimeout(() => { try { if (localStorage.getItem('cm_pending_timer_memo')) finishLegacyAutoTimer(); } catch (e) {} }, 3000);

// ★ 学習の続きから再開するための進捗保存・読込・削除
//   ・デッキ / フォルダそれぞれ独立したキーで保存する
//   ・保存するのは「そのときのカードの並び順（キー配列）」「今何問目か」
//     「'all'/'unsure' のどちらのモードだったか」「反転モードだったか」
//     「シャッフル済みだったか」
//   ・カードの内容自体は保存しない（常に最新の decks から引き直すため、
//     編集や画像追加をしても続きから再開したときにズレない）
function saveStudyProgress() {
  const id = studyIsFolder ? studyFolderId : studyDeckId;
  if (!id || !studyCards.length) return;
  const data = {
    order: studyCards.map(c => cardKey(c)),
    idx: studyIdx,
    mode: studyMode,
    reverse: studyReverse,
    autoGrade: studyAutoGrade, // ★ 追加：自動採点モードだったかどうかを保存し、再開時に復元する
    handwriting: studyHandwriting, // ★ 手書きモードだったかどうか
    fourChoice: studyFourChoice, // ★ 追加：「4択にする」設定だったかどうかを保存し、再開時に復元する
    orderAsNormal: studyOrderAsNormal, // ★ 英語の並び替えを通常カードで出していたか（再開時に復元。モーダルの状態は信用できない）
    shuffled: studyShuffled, // ★ 追加：シャッフル済みの並びかどうかを保存し、再開時に区別できるようにする
    // ★ 追加：クイズ過去問・多肢選択デッキをプレイ中なら、ここまでの各問題の正誤も
    //   保存しておく（続きから再開したときにスコアを正しく引き継ぐため）。
    //   ★ 変更：選択式・並び替えカードはどのデッキでも採点するので、記録があれば常に保存する。
    quizAnswers: studyQuizAnswers.size ? [...studyQuizAnswers.entries()] : undefined,
    updatedAt: Date.now(),
  };
  const key = studyItemKey(studyIsFolder, id);
  studyDataCache.progress[key] = data;
  saveStudyDataCache();
  pushStudyDataToServer('save_study_progress', { key, data });
}
function loadStudyProgress(isFolder, id) {
  const data = studyDataCache.progress[studyItemKey(isFolder, id)];
  if (!data || !Array.isArray(data.order) || !data.order.length) return null;
  if (typeof data.idx !== 'number' || data.idx >= data.order.length) return null;
  return data;
}
function clearStudyProgress(isFolder, id) {
  const key = studyItemKey(isFolder, id);
  if (key in studyDataCache.progress) {
    delete studyDataCache.progress[key];
    saveStudyDataCache();
    pushStudyDataToServer('save_study_progress', { key, data: null });
  }
}

// ★ 学習を最後まで終えた（完了した）記録の保存・読込
//   ・「プレイ中（続きから）」とは別のキーで、完了した日時と問題数だけを保存する
function saveCompletionRecord(isFolder, id, total) {
  if (!id || !total) return;
  const data = { total, completedAt: Date.now() };
  const key = studyItemKey(isFolder, id);
  studyDataCache.completed[key] = data;
  saveStudyDataCache();
  pushStudyDataToServer('save_completion', { key, data });
}
function loadCompletionRecord(isFolder, id) {
  const data = studyDataCache.completed[studyItemKey(isFolder, id)];
  if (!data || typeof data.completedAt !== 'number' || !data.total) return null;
  return data;
}

let studyDeckId = null;
let studyShuffled = false;   // ★ 追加：現在シャッフル済みの並びで学習中かどうか（続きから再開時の表示・保存用）
let studyIsFolder = false;   // ★ 追加：フォルダ単位のプレイ中かどうか
let studyFolderId = null;    // ★ 追加：プレイ中のフォルダid
let studyBaseTitle = '';     // ★ 追加：学習画面タイトルの元テキスト（デッキ名/フォルダ名、アイコン・逆順/シャッフル表示は含まない）

// ★ 追加：study-titleを安全に描画する共通処理。studyBaseTitle（デッキ名/
//   フォルダ名＝ユーザー入力）は必ずescで、アイコンはこのファイル内の
//   固定HTMLとして組み立てる（絵文字を末尾に付け足すregex文字列操作を
//   やめ、常にここから再描画する方式にした）。
function renderStudyTitle() {
  const prefixIcon = studyIsFolder ? Icons.cmHtml('folder', {size:16}) + ' ' : '';
  const suffixIcons =
    (studyReverse  ? ' ' + Icons.html('refresh', {size:14})  : '') +
    (studyShuffled ? ' ' + Icons.html('shuffle', {size:14}) : '');
  document.getElementById('study-title').innerHTML = prefixIcon + esc(studyBaseTitle) + suffixIcons;
}
let folderPlayDecks = [];    // ★ 追加：フォルダプレイの対象デッキ一覧
let loadingFolderIds = new Set(); // ★ 追加：カード読み込み中のフォルダid

// ★ フォルダ配下の全デッキ（サブフォルダ含む）を1つの学習セッションとしてプレイする
// ★ テスト対策ページから渡された「複数デッキまとめてプレイ」用の仮想フォルダ（id → {name, filenames}）
const virtualPlays = new Map();
function virtualPlayName(id) { const v = virtualPlays.get(id); return v ? v.name : null; }
async function openFolderPlayMode(folderId) {
  const virt = virtualPlays.get(folderId);
  const folder = virt ? { name: virt.name, description: null } : folders.find(f => f.id === folderId);
  const targetDecks = (virt ? decks.filter(d => d.filename && virt.filenames.includes(d.filename)) : collectDecksInFolder(folderId))
    .filter(d => (d.filename ? (d.count ?? d.cards.length) : d.cards.length) > 0);
  if (!targetDecks.length) {
    if (virt) showCmAlert({ title: 'プレイできるデッキがありません', desc: '範囲のデッキが見つからないか、カードが0枚です（削除・非公開になった可能性があります）。' });
    return;
  }

  loadingFolderIds.add(folderId);
  renderDeckListUI();

  // ★ プレイ開始時は毎回サーバーの最新カードを取りに行く（force=true）。
  //   キャッシュ済みでも取り直すことで、他の人が直した修正がすぐプレイ画面に反映される。
  // ★ 修正：直前の編集でのサーバー同期がまだ終わっていない状態で強制リロードすると、
  //   同期前の古い内容（最悪カード0枚）で上書きされてしまうため、各デッキの保留中の
  //   同期を先に待ってから読み込み直す。
  await Promise.all(targetDecks.map(d => waitForPendingSync(d.id)));
  // ★ 修正：1回失敗しただけで行き止まりのアラートを出して終わらせず、
  //   失敗したデッキだけを対象に「もう一度試す」を選べるようにする
  //   （タイムアウトを含む一時的な通信エラーでフォルダのプレイを諦めなくて済むように）。
  let pending = targetDecks;
  while (pending.length) {
    const results = await Promise.all(pending.map(d => ensureDeckCardsLoaded(d.id, true)));
    pending = pending.filter((d, i) => !results[i].ok);
    if (!pending.length) break;
    const retry = await showCmConfirm({
      title: '読み込みに失敗しました',
      desc: `${pending.length}件のデッキが読み込めませんでした。通信環境を確認してもう一度お試しください。`,
      okLabel: 'もう一度試す', cancelLabel: 'やめる',
    });
    if (!retry) { loadingFolderIds.delete(folderId); renderDeckListUI(); return; }
  }

  loadingFolderIds.delete(folderId);
  renderDeckListUI();

  folderPlayDecks = targetDecks;
  studyIsFolder = true;
  studyFolderId = folderId;
  studyDeckId = null;

  document.getElementById('reverse-mode-checkbox').checked = false;
  document.getElementById('auto-grade-checkbox').checked = false; // ★ 追加：モーダルを開くたびに未チェックへリセット
  document.getElementById('four-choice-checkbox').checked = false; // ★ 追加：「4択にする」も未チェックへリセット
  document.getElementById('handwriting-checkbox').checked = false; // ★ 手書きも未チェックへリセット（漢字デッキは下で自動ON）
  onReverseModeToggleChange(); // ★ 追加：反転OFFなので自動採点・4択にするトグルを表示状態にする
  onAutoGradeToggleChange(); // ★ 追加：自動採点OFFなので「4択にする」も未チェックのまま揃えておく
  setIconText(document.getElementById('play-mode-deck-name'), folder ? Icons.cmHtml('folder', {size:15}) : '', folder ? folder.name : 'フォルダ');
  setPlayModeDesc(folder ? folder.description : null); // ★ 追加：フォルダの説明があれば表示する

  const allCount = folderPlayDecks.reduce((s, d) => { const h = getHiddenSet(d.id); return s + d.cards.filter(c => !h.has(cardKey(c))).length; }, 0);
  document.getElementById('play-mode-all-sub').textContent = `${allCount} 問`;
  syncOrderModeRow(folderPlayDecks.flatMap(d => d.cards));

  const unsureCount = folderPlayDecks.reduce((s, d) => {
    const unsure = getUnsureSet(d.id); const hid = getHiddenSet(d.id);
    return s + d.cards.filter(c => unsure.has(cardKey(c)) && !hid.has(cardKey(c))).length;
  }, 0);
  const unsureItem = document.getElementById('play-mode-unsure-item');
  if (unsureCount > 0) {
    document.getElementById('play-mode-unsure-sub').textContent = `${unsureCount} 問`;
    unsureItem.style.display = '';
  } else {
    unsureItem.style.display = 'none';
  }

  // ★ 続きから再開できる場合は「続きから」の項目を表示する
  const savedF = loadStudyProgress(true, folderId);
  const resumeItemF = document.getElementById('play-mode-resume-item');
  if (savedF) {
    document.getElementById('play-mode-resume-sub').textContent = `${savedF.idx + 1} / ${savedF.order.length} 問から`;
    resumeItemF.style.display = '';
  } else {
    resumeItemF.style.display = 'none';
  }

  // ★「みんなでクイズを始める」は単一デッキが前提の機能なので、フォルダのプレイでは出さない
  //   （複数デッキ・フォルダごとまとめてクイズにしたい場合はQuiz.html側の「デッキを選ぶ」を使う）。
  document.getElementById('play-mode-quiz-item').style.display = 'none';

  openModal('modal-play-mode');
}
// ★ プレイ開始のたびに、必ずサーバーから最新のカードを取り直す（force=true）。
//   ─────────────────────────────────────────────
//   以前は cardsLoaded=true（一度読み込み済み）のデッキはキャッシュのまま
//   プレイ画面を開いていたため、他の人が先に修正していても気づけず、
//   「同じ間違いをまた編集してしまう」「もう直っていたのに気づかない」
//   といったすれ違いが起きやすかった。プレイのたびに読み込み直すことで、
//   誰かが編集した直後でも次にプレイした人にはほぼ即座に反映される。
// ============================================================
//  ★ 2026/08/27：以前は一人用選択式クイズが専用の画面（screen-quiz-play）を
//    持っていたが、「プレイ中の画面もほかのカードでのプレイ画面（screen-study）と
//    ほぼ同じにしてほしい（編集ボタンだけ消して、それ以外は同じ画面）」という
//    要望を受け、通常のフラッシュカード学習画面（screen-study）へ統合した
//    （openPlayMode/startStudyMode/renderStudyCard、下記参照）。
//    ★ 続けて「過去問のランキング消してほしい」との要望で、統合直後に追加した
//    スコア送信・ランキング取得（旧Cardmaker-quizplay.js）も撤去した。デッキ
//    完走後は素点（study-done-sub）だけを見せ、他の人との順位比較はしない。
//    このチャンク自体が不要になったため、Cardmaker-quizplay.jsファイル自体と
//    loadChunksInBackground()での読み込み登録も削除済み。

// ★ 「クイズ過去問」フォルダの中のデッキ、または多肢選択デッキ（choiceMode有り）かどうか。
//   これらはプレイモード選択自体はふつうのデッキと同じ（続きから/すべて/わからないだけ/
//   みんなでクイズ/一覧で見る）だが、反転モード・自動採点（4択にする含む）は意味を持たない
//   ため出さない（openPlayMode/startStudyMode両方から参照する）。
//   ★ 変更：カードの種別がカードごとに混在しうるようになったため、「通常カードが1枚も無い
//   （選択式・並び替えだけの）デッキ」も同じ扱いにする（反転・自動採点は通常カードにしか効かないため）。
function isQuizPlayDeck(deck) {
  if (!deck) return false;
  if (isDeckInFolderScope(deck.id, QUIZ_ARCHIVE_FOLDER_ID) || deck.choiceMode) return true;
  const counts = deckCardTypeCounts(deck);
  return !!(counts && counts.normal === 0 && (counts.choice + counts.order) > 0);
}

// ★ 追加：デッキ内のカード種別ごとの枚数 { normal, choice, order }。
//   カード本体を読み込み済みならそこから数え、未読み込みならサーバーの索引（list_cards の card_types）を使う。
//   どちらも無ければ null（＝不明。呼び出し側は従来の choiceMode 判定にフォールバックする）。
function deckCardTypeCounts(deck) {
  if (!deck) return null;
  if (deck.cardsLoaded || !deck.filename) {
    if (!Array.isArray(deck.cards) || !deck.cards.length) return null;
    const counts = { normal: 0, choice: 0, order: 0 };
    deck.cards.forEach(c => { counts[cardType(c)]++; });
    return counts;
  }
  const ct = deck.cardTypes;
  if (ct && typeof ct === 'object') {
    return { normal: Number(ct.normal) || 0, choice: Number(ct.choice) || 0, order: Number(ct.order) || 0 };
  }
  return null;
}

async function openPlayMode(deckId) {
  const deck = decks.find(d => d.id === deckId);
  if (!deck) return;
  studyIsFolder = false;
  studyDeckId = deckId;

  // ★ 修正：直前にカードを追加/削除した際のサーバー同期（queueSyncDeckToServer）が
  //   まだ完了していない状態で強制リロードすると、その同期前の古い（最悪カード0枚の）
  //   内容をサーバーから取得して上書きしてしまい、「中身があるのに0問で完了」に
  //   なってしまう不具合があった。force reloadの前に必ず保留中の同期を待つ。
  await waitForPendingSync(deckId);
  // ★ 修正：1回失敗しただけで行き止まりのアラートを出して終わらせず、
  //   loadDeckCardsWithRecovery と同様に「もう一度試す」を選べるようにする
  //   （タイムアウトを含む一時的な通信エラーでプレイを諦めなくて済むように）。
  let result = await ensureDeckCardsLoaded(deckId, true);
  while (!result.ok) {
    const retry = await showCmConfirm({
      title: '読み込みに失敗しました',
      desc: '通信環境を確認してもう一度お試しください。',
      okLabel: 'もう一度試す', cancelLabel: 'やめる',
    });
    if (!retry) return;
    result = await ensureDeckCardsLoaded(deckId, true);
  }

  document.getElementById('reverse-mode-checkbox').checked = false; // ★ プレイモード選択のたびに未チェックへリセット
  document.getElementById('auto-grade-checkbox').checked = false; // ★ 追加：自動採点トグルも未チェックへリセット
  document.getElementById('four-choice-checkbox').checked = false; // ★ 追加：「4択にする」も未チェックへリセット
  document.getElementById('handwriting-checkbox').checked = false; // ★ 手書きも未チェックへリセット（漢字デッキは下で自動ON）
  // ★ 追加：クイズ過去問・多肢選択デッキは反転モード・自動採点系のトグル自体を出さない
  const isQuizDeck = isQuizPlayDeck(deck);
  document.getElementById('reverse-toggle-row').style.display = isQuizDeck ? 'none' : '';
  if (isQuizDeck) {
    document.getElementById('auto-grade-toggle-row').style.display = 'none';
    document.getElementById('four-choice-toggle-row').style.display = 'none';
  } else {
    onReverseModeToggleChange(); // ★ 追加：反転OFFなので自動採点・4択にするトグルを表示状態にする
    onAutoGradeToggleChange(); // ★ 追加：自動採点OFFなので「4択にする」も未チェックのまま揃えておく
  }
  if (isQuizDeck) document.getElementById('handwriting-toggle-row').style.display = 'none';
  // ★ 漢字デッキは、最初から「手書きで答える」（＋自動採点）をONにしておく
  if (!isQuizDeck && deck.kanjiMode) {
    document.getElementById('handwriting-checkbox').checked = true;
    onHandwritingToggleChange();
  }
  document.getElementById('play-mode-deck-name').textContent = deck.name;
  setPlayModeDesc(deck.description); // ★ 追加：デッキの説明があれば表示する
  document.getElementById('play-mode-all-sub').textContent = `${deck.cards.filter(c => !getHiddenSet(deckId).has(cardKey(c))).length} 問`;
  syncOrderModeRow(deck.cards);
  const unsure = getUnsureSet(deckId);
  const hidSet = getHiddenSet(deckId);
  const unsureCount = deck.cards.filter(c => unsure.has(cardKey(c)) && !hidSet.has(cardKey(c))).length;
  const unsureItem = document.getElementById('play-mode-unsure-item');
  if (unsureCount > 0) {
    document.getElementById('play-mode-unsure-sub').textContent = `${unsureCount} 問`;
    unsureItem.style.display = '';
  } else {
    unsureItem.style.display = 'none';
  }

  // ★ 続きから再開できる場合は「続きから」の項目を表示する
  const savedD = loadStudyProgress(false, deckId);
  const resumeItemD = document.getElementById('play-mode-resume-item');
  if (savedD) {
    document.getElementById('play-mode-resume-sub').textContent = `${savedD.idx + 1} / ${savedD.order.length} 問から`;
    resumeItemD.style.display = '';
  } else {
    resumeItemD.style.display = 'none';
  }

  // ★「みんなでクイズを始める」：公開済み（filenameあり）のデッキだけ表示する
  //   （Quiz.jsはサーバーのget_card_setでデッキを取得するため、非公開のローカル限定
  //   デッキは対象外）。
  document.getElementById('play-mode-quiz-item').style.display = deck.filename ? '' : 'none';

  // ★ 反転トグルを必ず見せるため、わからないカードの有無に関わらずモーダルを開く
  openModal('modal-play-mode');
}

// ★ 追加：反転モードのON/OFFに応じて自動採点トグルの表示を切り替える。
//   反転モード（問題と解答を逆にする）中は自動採点の対象がずれてしまうため、
//   反転ONの間はトグル自体を隠し、内部的にもOFFへ強制的に戻しておく。
// ★ 削除：onNewDeckModeToggle（「多肢選択」と「漢字」の排他）は、多肢選択トグルの廃止に伴い不要になった

// ★ 追加：「手書きで答える」をONにしたら自動採点もONにし、「4択にする」はOFFにする
function onHandwritingToggleChange() {
  if (!document.getElementById('handwriting-checkbox').checked) return;
  const autoGrade = document.getElementById('auto-grade-checkbox');
  if (!autoGrade.checked) autoGrade.checked = true;
  document.getElementById('four-choice-checkbox').checked = false;
}

function onReverseModeToggleChange() {
  const reversed = document.getElementById('reverse-mode-checkbox').checked;
  document.getElementById('auto-grade-toggle-row').style.display = reversed ? 'none' : '';
  document.getElementById('four-choice-toggle-row').style.display = reversed ? 'none' : ''; // ★ 4択にするも反転モード中は他と同様に隠す
  document.getElementById('handwriting-toggle-row').style.display = reversed ? 'none' : ''; // ★ 手書きも同様
  if (reversed) {
    document.getElementById('auto-grade-checkbox').checked = false;
    document.getElementById('four-choice-checkbox').checked = false; // ★ 4択も強制OFF
    document.getElementById('handwriting-checkbox').checked = false; // ★ 手書きも強制OFF
  }
}

// ★ 自動採点をOFFにしたら「4択にする」も連動してOFFにする（4択は自動採点が前提のため、
//   チェックだけ残ると見た目と実際の挙動（studyFourChoiceの判定）がズレてしまう）。
function onAutoGradeToggleChange() {
  const on = document.getElementById('auto-grade-checkbox').checked;
  if (!on) {
    document.getElementById('four-choice-checkbox').checked = false;
    document.getElementById('handwriting-checkbox').checked = false;
  }
}

// ★ 追加：「4択にする」を折りたたまず常に表示するようにしたのに伴い、ONにした瞬間に
//   自動採点も自動でONにする（4択は自動採点必須の機能のため、先に自動採点を
//   ONにしてもらう手順を挟まなくても直接ONにできるようにする）。
function onFourChoiceToggleChange() {
  if (!document.getElementById('four-choice-checkbox').checked) return;
  const autoGrade = document.getElementById('auto-grade-checkbox');
  if (!autoGrade.checked) { autoGrade.checked = true; onAutoGradeToggleChange(); }
  document.getElementById('handwriting-checkbox').checked = false; // ★ 手書きとは同時に使えない
}

// ★ 変更：カードの種別（通常／選択式／並び替え）はカードごとに混在しうるので、
//   選択式でないカードを絞り込むのはやめた（通常・並び替えカードはそれぞれの方法で出題する）。
//   旧形式（correct_index単数）の選択式カードだけ correct_indices を配列で補ったコピーを返し、
//   それ以外のカードは元のオブジェクトのまま返す（編集時の参照を極力変えないため）。
function normalizeQuizPlayableCards(cards) {
  return cards.map(c => {
    if (cardType(c) !== 'choice' || Array.isArray(c.correct_indices)) return c;
    return { ...c, correct_indices: typeof c.correct_index === 'number' ? [c.correct_index] : [] };
  });
}

async function startStudyMode(mode, skipSettingsCheck) {
  const progressId = studyIsFolder ? studyFolderId : studyDeckId;
  // ★ 追加：クイズ過去問・多肢選択デッキ（フォルダプレイは対象外）は、反転/自動採点系の
  //   チェックボックスを読まず、下のstudyIsQuizDeck分岐で通常の学習画面をクイズモードで使う。
  const quizDeck = !studyIsFolder ? decks.find(d => d.id === studyDeckId) : null;
  studyIsQuizDeck = isQuizPlayDeck(quizDeck);
  const orderRow = document.getElementById('order-mode-row');
  studyOrderAsNormal = !!orderRow && orderRow.style.display !== 'none' && !document.getElementById('order-mode-checkbox').checked;

  if (!studyIsQuizDeck) {
    studyReverse = document.getElementById('reverse-mode-checkbox').checked;
    // ★ 追加：自動採点は反転モードでない場合のみ有効にする（反転中はトグル自体を隠しているが念のため二重に保険）
    studyAutoGrade = !studyReverse && document.getElementById('auto-grade-checkbox').checked;
    studyFourChoice = studyAutoGrade && document.getElementById('four-choice-checkbox').checked;
    studyHandwriting = studyAutoGrade && !studyFourChoice && document.getElementById('handwriting-checkbox').checked;
  } else {
    studyReverse = false;
    studyAutoGrade = false;
    studyFourChoice = false;
    studyHandwriting = false;
  }

  // ★ 追加：「すべてのカード」「わからないカードだけ」を選んだ場合、
  //   既に「続きから」の再開データが残っていると、この後の処理で
  //   問答無用でそのデータが破棄されてしまう（clearStudyProgress）。
  //   気づかないうちに再開位置が消えてしまわないよう、事前に確認する。
  if (mode !== 'resume') {
    const existing = loadStudyProgress(studyIsFolder, progressId);
    if (existing) {
      const proceed = await showCmConfirm({
        title: '「続きから」のデータが消えます',
        desc: '保存されている再開位置は破棄され、最初からのプレイになります。\nこのまま始めますか？',
        okLabel: 'このまま始める', cancelLabel: 'キャンセル', okStyle: 'danger',
      });
      if (!proceed) return;
    }
  }

  // ★ 追加：「続きから」は保存時の設定（反転・自動採点・4択・手書き）をそのまま復元するため、
  //   モーダルで今選んだ設定（例：4択にするをONにした）と食い違うと、選んだ設定が無視されて
  //   通常プレイの続きになってしまう。食い違うときは、どちらで再開するか確認する。
  let resumeWithCurrentSettings = false;
  //   モーダルは開くたびに全部OFFへリセットされるので、何もONにしていない（＝通常プレイ）なら
  //   「設定を選んでいない」とみなして確認せず前回の設定で再開する。ホームの「続きから」
  //   （モーダルを経由しない）も同様に確認しない。
  const anySettingOn = studyReverse || studyAutoGrade || studyFourChoice || studyHandwriting;
  if (mode === 'resume' && !studyIsQuizDeck && anySettingOn && !skipSettingsCheck) {
    const savedForCheck = loadStudyProgress(studyIsFolder, progressId);
    if (savedForCheck) {
      const describe = (rev, auto, four, hand) => rev ? '反転モード'
        : four ? '自動採点＋4択' : hand ? '自動採点＋手書き' : auto ? '自動採点' : '通常プレイ';
      const savedAuto = !savedForCheck.reverse && !!savedForCheck.autoGrade;
      const savedFour = savedAuto && !!savedForCheck.fourChoice;
      const savedHand = savedAuto && !savedFour && !!savedForCheck.handwriting;
      const savedLabel = describe(!!savedForCheck.reverse, savedAuto, savedFour, savedHand);
      const curLabel = describe(studyReverse, studyAutoGrade, studyFourChoice, studyHandwriting);
      if (savedLabel !== curLabel) {
        resumeWithCurrentSettings = await showCmConfirm({
          title: '前回と設定が違います',
          desc: `前回は「${savedLabel}」でプレイしていました。\n今選んでいる「${curLabel}」に切り替えて続きから始めますか？`,
          okLabel: `「${curLabel}」で続ける`, cancelLabel: `前回の「${savedLabel}」で続ける`,
        });
      }
    }
  }

  closeModal('modal-play-mode');

  // ★ 手書きパッド（別ファイル）は、使う時にだけ読み込む（続きから再開の場合は復元後に下で読む）
  if (studyHandwriting) await loadChunkWithFeedback('handwriting', '/Cardmaker-handwriting.js');

  if (mode === 'resume') {
    // ★ 保存された進捗（カードキーの並び順・位置・モード・反転設定・シャッフル済みか）を復元する。
    //   カード本体は常に最新の decks / folderPlayDecks から引き直すので、
    //   編集や画像追加が続きから再開に影響しない。
    const saved = loadStudyProgress(studyIsFolder, progressId);
    if (!saved) return; // 万が一データが消えていた場合は何もしない
    // ★ 追加：確認で「今の設定で続ける」を選んだ場合は、冒頭でモーダルから読んだ設定をそのまま使う
    if (!resumeWithCurrentSettings) {
    studyReverse = studyIsQuizDeck ? false : saved.reverse;
    studyAutoGrade = studyIsQuizDeck ? false : (!saved.reverse && !!saved.autoGrade); // ★ 追加：保存されていた自動採点設定を復元
    studyFourChoice = studyIsQuizDeck ? false : (studyAutoGrade && !!saved.fourChoice); // ★ 追加：保存されていた「4択にする」設定を復元
    studyHandwriting = studyIsQuizDeck ? false : (studyAutoGrade && !studyFourChoice && !!saved.handwriting); // ★ 手書きモードも復元
    }
    if (studyHandwriting) await loadChunkWithFeedback('handwriting', '/Cardmaker-handwriting.js');
    studyOrderAsNormal = !studyIsQuizDeck && !!saved.orderAsNormal; // ★ モーダルのDOMではなく保存値を使う
    studyMode = saved.mode || 'all';
    studyShuffled = !!saved.shuffled; // ★ シャッフル済みだったかどうかを復元（タイトル表示用）
    // ★ 追加：クイズ過去問デッキは、保存されていた「これまでの各問題の正誤」も復元する
    //   （スコアは studyQuizAnswers から都度数え直す。saveStudyProgress側参照）。
    //   ★ 変更：選択式・並び替えカードはどのデッキでも記録するので、デッキの種類によらず復元する。
    studyQuizAnswers = new Map(Array.isArray(saved.quizAnswers) ? saved.quizAnswers : []);

    let pool;
    if (studyIsFolder) {
      pool = [];
      folderPlayDecks.forEach(d => d.cards.forEach(c => pool.push({ ...c, __deckId: d.id })));
      const folder = folders.find(f => f.id === studyFolderId);
      studyBaseTitle = virtualPlayName(studyFolderId) || (folder ? folder.name : 'フォルダ');
    } else {
      const deck = decks.find(d => d.id === studyDeckId);
      pool = deck ? [...deck.cards] : [];
      studyBaseTitle = deck ? deck.name : '';
    }
    pool = normalizeQuizPlayableCards(pool);
    const byKey = new Map(pool.map(c => [cardKey(c), c]));
    // ★ order は保存時点の並び順（シャッフル済みならその並び）をそのまま記録しているので、
    //   ここで単純にキーから引き直すだけで、シャッフルした状態のまま正しく再開できる。
    const orderedAll = saved.order.map(k => byKey.get(k)).filter(Boolean);
    studyCards = orderedAll.filter(c => !isCardHidden(c));
    if (!studyCards.length) {
      // カードが全部消えた、または全部自分で非表示にしている場合
      await showCmAlert({ title: '出題できるカードがありません', desc: 'すべてのカードが非表示になっているか、削除されています。一覧で見るから非表示を解除してください。' });
      return;
    }
    // 非表示で除外したぶん位置がずれないよう、再開位置は「元の位置以降で最初に残っているカード」に合わせる
    {
      const keep = new Set(studyCards.map(cardKey));
      let at = orderedAll.findIndex((c, i) => i >= saved.idx && keep.has(cardKey(c)));
      studyIdx = at >= 0 ? studyCards.findIndex(c => cardKey(c) === cardKey(orderedAll[at])) : studyCards.length - 1;
    }
    // ★ 追加：正誤の記録は「今も採点対象（選択式・並び替え）として残っているカード」の分だけにする
    //   （中断中にカードが消えた・通常カードへ種別が変わった場合に、スコアの母数とずれないように）。
    const gradedKeys = new Set(studyCards.filter(isGradedCard).map(cardKey));
    for (const k of [...studyQuizAnswers.keys()]) if (!gradedKeys.has(k)) studyQuizAnswers.delete(k);
  } else {
    studyMode = mode;
    studyShuffled = false; // ★ 「すべて」「わからないだけ」を選び直した場合はシャッフル状態をリセット
    studyQuizAnswers = new Map(); // ★ 追加：新しく始めた場合はクイズの正誤記録もリセット
    if (studyIsFolder) {
      // フォルダ内の全デッキのカードを、どのデッキ由来かのタグ付きでまとめる
      const merged = [];
      folderPlayDecks.forEach(d => {
        const unsure = mode === 'unsure' ? getUnsureSet(d.id) : null;
        const hiddenSet = getHiddenSet(d.id);
        d.cards.forEach(c => {
          if (hiddenSet.has(cardKey(c))) return; // 自分が非表示にしたカードは出題しない
          if (mode === 'unsure' && !unsure.has(cardKey(c))) return;
          merged.push({ ...c, __deckId: d.id }); // ★ 元のデッキidを保持
        });
      });
      studyCards = normalizeQuizPlayableCards(merged);
      const folder = folders.find(f => f.id === studyFolderId);
      studyBaseTitle = virtualPlayName(studyFolderId) || (folder ? folder.name : 'フォルダ');
    } else {
      const deck = decks.find(d => d.id === studyDeckId);
      const hiddenSet = getHiddenSet(studyDeckId);
      const sourceCards = normalizeQuizPlayableCards(deck.cards.filter(c => !hiddenSet.has(cardKey(c))));
      if (mode === 'unsure') {
        const unsure = getUnsureSet(studyDeckId);
        studyCards = sourceCards.filter(c => unsure.has(cardKey(c)));
      } else {
        studyCards = [...sourceCards];
      }
      studyBaseTitle = deck.name;
    }
    if (!studyCards.length) {
      await showCmAlert(mode === 'unsure'
        ? { title: 'わからないカードはありません', desc: '「わからない」マークが付いた問題がまだありません（非表示のカードは除きます）。' }
        : { title: '出題できるカードがありません', desc: '問題がまだ無いか、すべて非表示になっています。' });
      return;
    }
    studyIdx = 0;
    // ★ 「すべて」「わからないだけ」を新しく選び直した場合は、
    //   古い「続きから」データを破棄する（そのまま残すと内容と矛盾するため）
    clearStudyProgress(studyIsFolder, progressId);
  }

  // ★ 修正：サーバーの事前生成キャッシュ確認（高速なファイル読み込みのみ、数百ms程度）を
  //   待ってから描画する。学習開始が遅れるのはこの一瞬だけで、間に合えば最初のカードから
  //   AI強化済みの選択肢が出せる（キャッシュが無い/失敗してもここで待ちすぎない設計）。
  //   ★ クイズ過去問デッキは選択肢が既にカードに入っているためAI4択のセットアップ自体が不要。
  if (!studyIsQuizDeck) await setupFourChoiceIfNeeded();

  renderStudyTitle();
  document.getElementById('study-done-sub').textContent = `全 ${studyCards.length} 問完了！`;
  // ★ 追加：「クイズ過去問」デッキ（quizArchive）はデッキメニューの「編集」自体を
  //   隠している読み取り専用のデッキ（openDeckMenu参照）なので、この画面の「編集」
  //   ボタンも同様に隠す。ユーザーが自作した多肢選択デッキ（choiceMode。quizArchive
  //   ではない）はカード編集が引き続きできるため対象外（studyIsQuizDeckより狭い判定）。
  document.getElementById('study-edit-btn').style.display = (quizDeck && quizDeck.quizArchive) ? 'none' : '';
  showScreen('study');
  document.getElementById('study-done').style.display    = 'none';
  document.getElementById('study-content').style.display = 'flex';
  renderStudyCard();
  loadUnderstandingBadge(); // ★ 追加：みんなの「わかる率」を右上に読み込む（非同期・表示はブロックしない）
  // ★ 追加：勉強ログのタイマーが止まっていれば自動計測を始める（非同期・表示はブロックしない）。
  //   科目はプレイ中のデッキのもの（フォルダをまとめてプレイ中は科目が1つに定まらないため無し）を引き継ぐ。
  startCardPlay(studyIsFolder || quizDeck?.filename ? studyBaseTitle : '非公開デッキ',
    studyIsFolder ? null : (quizDeck?.filename ? quizDeck.subject : null));
}

// ============================================================
//  自動採点＋「4択にする」モード
//  ─────────────────────────────────────────
//  みんなでクイズ（bot.py側 _pick_distractors）と同じ考え方で、まず即座に
//  使える「綴りの類似度＋文字数の近さ」ベースの4択を組み立てて学習を始め、
//  その裏でローカルAI（Ollama）に数問ずつ問い合わせて、応答が返ってきた
//  カードから順に、より意味的に紛らわしい選択肢へ差し替えていく。
//  AIが使えない（未設定・失敗）場合も、最初に組み立てた4択のまま問題なく遊べる。
// ============================================================

// ★ 2文字（bigram）の一致度で文字列の類似度を測る（Python側のdifflib.SequenceMatcher
//   ほど厳密ではないが、「なんとなく綴りが近いものを優先する」という目的には十分）。
function _bigramSimilarity(a, b) {
  function bigrams(s) {
    const arr = [];
    for (let i = 0; i < s.length - 1; i++) arr.push(s.slice(i, i + 2));
    return arr;
  }
  const ba = bigrams(a), bb = bigrams(b);
  if (!ba.length || !bb.length) return a === b ? 1 : 0;
  const rest = [...bb];
  let common = 0;
  ba.forEach(bg => {
    const idx = rest.indexOf(bg);
    if (idx !== -1) { common++; rest.splice(idx, 1); }
  });
  return (2 * common) / (ba.length + bb.length);
}
function _distractorScore(correct, a) {
  const seqRatio = _bigramSimilarity(correct, a);
  const longer = Math.max(correct.length, a.length, 1);
  const lengthRatio = 1 - Math.abs(correct.length - a.length) / longer;
  return seqRatio * 0.7 + lengthRatio * 0.3;
}
function shuffleArrayInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
// ★ 追加（2026/08/26）：4択にできる条件（答えの異なりの数）を厳しくしたことで、
//   対象デッキの候補プール自体が元々大きくなった。AIに渡す候補数もそれに合わせて
//   広げる（※2026/11/28：デッキ内の解答数による下限は撤廃済み）。
//   ★ 修正（同日）：綴り類似度による事前絞り込み（bigram＋文字数）だけでは、
//   記述式（文章）の解答で「本当は紛らわしいのに順位が低くて漏れる」候補が
//   出やすいとの指摘を受け、16→40に拡大（AIが「デッキの中から広く探す」余地を増やす）。
const FOUR_CHOICE_AI_SHORTLIST_SIZE = 40;
// pool: correct以外の、このカードの元デッキの解答（重複除去済み）一覧
function buildChoiceEntry(correct, pool) {
  // ★ 修正（効率化）：sortの比較関数の中で_distractorScoreを毎回計算し直すと
  //   （比較のたびに2回、O(n log n)回呼ばれる）候補が多いデッキほど無駄が
  //   大きくなる。先に各候補のスコアを1回だけ計算してから並べ替える
  //   （decorate-sort-undecorate）。学習開始前に同期的に呼ばれる関数なので、
  //   ここが遅いとそのまま学習開始の体感速度に影響する。
  const scored = pool
    .map(a => ({ a, score: _distractorScore(correct, a) }))
    .sort((x, y) => y.score - x.score)
    .map(s => s.a);
  const shortlist = scored.slice(0, FOUR_CHOICE_AI_SHORTLIST_SIZE); // ★ AIへ渡す候補用に保持しておく（表示用の3件より広めに残す）
  const topPoolSize = Math.max(3, Math.min(scored.length, 6));
  const distractors = shuffleArrayInPlace(scored.slice(0, topPoolSize)).slice(0, 3);
  const choices = shuffleArrayInPlace([...distractors, correct]);
  return { choices, correctIndex: choices.indexOf(correct), shortlist };
}

async function setupFourChoiceIfNeeded() {
  studyChoicesMap = new Map();
  _fourChoiceAiRunToken++; // ★ 前回までのAI問い合わせ結果が紛れ込まないよう無効化する
  if (!studyFourChoice || !studyCards.length) return;

  // ★ デッキ単位で1問題プールにする（フォルダをまとめて再生している場合は、
  //   カードごとにその元デッキ内の解答だけをプールにする）。
  const poolByDeck = new Map();
  function poolFor(deckId) {
    if (poolByDeck.has(deckId)) return poolByDeck.get(deckId);
    const deck = decks.find(d => d.id === deckId);
    const seen = new Set();
    const pool = [];
    (deck ? deck.cards : []).forEach(cc => {
      if (cardType(cc) !== 'normal') return; // ★ 選択式・並び替えの解答は誤答プールに使わない（bot.py _cardmaker_deck_answer_pool と同じ）
      const a = (cc.answer || '').trim();
      if (a && !seen.has(a)) { seen.add(a); pool.push(a); }
    });
    poolByDeck.set(deckId, pool);
    return pool;
  }

  // ★ 修正（2026/08/26）：答えの異なりが「6件以上」でもまだ選別の余地が乏しく
  //   紛らわしくない誤答が混ざりやすかったため、「10件を超える（11件以上）」へ（※2026/11/28に下限ごと撤廃）
  //   さらに厳格化した。これにより対象デッキの候補プールが元々広くなり、
  //   AI（scheduleFourChoiceAiEnhancement）に渡す候補（shortlist）も自然と
  //   充実する＝AIがより自信を持って紛らわしい誤答を選べるようになる。
  studyCards.forEach(card => {
    if (cardType(card) !== 'normal') return; // ★ 「4択にする」は通常カードだけが対象（選択式・並び替えは自前のUIで答える）
    const correct = ((studyReverse ? card.question : card.answer) || '').trim();
    if (!correct) return;
    const deckId = card.__deckId || studyDeckId;
    const pool = poolFor(deckId).filter(a => a !== correct);
    if (pool.length < 3) {
      // ★ 変更（2026/11/28）：誤答はサーバー側のClaudeが作る方式になったため、解答の種類数による下限は撤廃。
      //   デッキ内の候補が3件未満の小さなデッキは、サーバーのキャッシュが取れたカードだけ4択にする
      //   （下の取得後、取れなかった needsServer のカードはここから外す）。
      studyChoicesMap.set(cardKey(card), { choices: [correct], correctIndex: 0, shortlist: [], needsServer: true });
      return;
    }
    studyChoicesMap.set(cardKey(card), buildChoiceEntry(correct, pool));
  });

  if (!studyChoicesMap.size) return;

  // ★ 追加（2026/08/26）：デッキ「公開」保存時にサーバー側でバックグラウンド
  //   事前生成された選択肢（four_choice_cache_<filename>.json）があれば、
  //   ここで取りに行って差し替える。ファイル読み込みだけなので高速（数百ms
  //   程度）で、間に合えば最初のカードから既にAI強化済みの選択肢を使える。
  //   取得できたカードはローカルのAI強化（scheduleFourChoiceAiEnhancement）の
  //   対象から外し、二重に問い合わせない。
  const serverCoveredKeys = await applyServerChoiceCaches();
  for (const [k, v] of [...studyChoicesMap]) if (v.needsServer && !serverCoveredKeys.has(k)) studyChoicesMap.delete(k);
  scheduleFourChoiceAiEnhancement(serverCoveredKeys);
}

// ★ 追加：サーバーが返した誤答候補が信頼できる形か検証する（キャッシュ生成後に
//   カードの解答が変わっていた等で、正解と重複する／件数が合わない場合に備える）。
function isValidServerDistractors(distractors, correct) {
  if (!Array.isArray(distractors) || distractors.length !== 3) return false;
  const seen = new Set([correct]);
  for (const d of distractors) {
    const t = String(d || '').trim();
    if (!t || seen.has(t)) return false;
    seen.add(t);
  }
  return true;
}

async function applyServerChoiceCaches() {
  const covered = new Set();
  const session = getLoginSession();
  if (!session || !session.session_token) return covered;

  // ★ 関係するデッキ（filenameを持つ＝公開済みのものだけ）を集める。
  //   下書き（filenameが無い）デッキはそもそもサーバー側に事前生成の対象にならない。
  const deckIds = new Set();
  studyCards.forEach(card => {
    if (studyChoicesMap.has(cardKey(card))) deckIds.add(card.__deckId || studyDeckId);
  });

  // ★ 修正（効率化、2026/08/26）：デッキごとに直列でawaitしていたため、
  //   フォルダ再生でデッキ数が多いと最悪「デッキ数×5秒」待つことになって
  //   いた（1デッキなら数百ms程度、という設計コメントと矛盾する動き方に
  //   なっていた）。全デッキぶんを並行して取得し、待ち時間を「一番遅い
  //   1件ぶん」に収める。
  const results = await Promise.all([...deckIds].map(async deckId => {
    const deck = decks.find(d => d.id === deckId);
    if (!deck || !deck.filename) return null;
    try {
      const res = await fetch(
        `${API_BASE}cardmaker_choice_cache?guild_id=${GUILD_ID}&filename=${encodeURIComponent(deck.filename)}`,
        { headers: { 'Authorization': 'Bearer ' + session.session_token }, signal: AbortSignal.timeout(5000) }
      );
      const data = await res.json();
      return { deckId, data };
    } catch (e) { return null; } // ★ このデッキ分だけ諦める（他のデッキ・ローカル生成には影響しない）
  }));

  for (const result of results) {
    if (!result) continue;
    const { deckId, data } = result;
    if (!data || !data.ok || !data.cards) continue;

    studyCards.forEach(card => {
      if ((card.__deckId || studyDeckId) !== deckId) return;
      const key = cardKey(card);
      const cur = studyChoicesMap.get(key);
      if (!cur) return;
      const correct = cur.choices[cur.correctIndex];
      const entry = data.cards[key];
      if (!entry || !isValidServerDistractors(entry.distractors, correct)) return;
      const choices = shuffleArrayInPlace([...entry.distractors, correct]);
      studyChoicesMap.set(key, { choices, correctIndex: choices.indexOf(correct), shortlist: cur.shortlist });
      covered.add(key);
    });
  }
  return covered;
}

// ★ 4択が組み上がったカードから順に、数問ずつローカルAIへ問い合わせて差し替える。
//   1回のリクエストに詰め込みすぎるとCPU動作のAIでは応答が遅くなるため、
//   「みんなでクイズ」側の教訓と同じく分割して送る（学習側は待たされないので
//   バッチ数はクイズ側より少なめでも実害は無い）。
// ★ 追加：解答文が「記述系」（単語1つではなく、説明文っぽい）かどうかの簡易判定。
//   綴り類似度＋文字数の近さだけの即席4択は、単語同士なら「なんとなく近い」で
//   それなりに機能するが、記述式の解答（文章）だと綴りが近くても意味は無関係、
//   ということが起きやすく、「消去法で一目で分かる誤答」が混ざりやすい。
//   AIによる強化の価値がより大きいこの手のカードを、問い合わせの先頭へ回す。
function isDescriptiveAnswerText(s) {
  if (!s) return false;
  if (s.length >= 20) return true; // ある程度長い解答は記述系とみなす
  if (/[。、．，,.!?！？]/.test(s)) return true; // 句読点を含む＝文章の可能性が高い
  if (/\s/.test(s.trim())) return true; // 単語区切りのスペースを含む＝説明文っぽい
  return false;
}

// skipKeys: applyServerChoiceCaches()が既にサーバーの事前生成結果で差し替え
//   済みのカードキー一覧（Set）。二重にAIへ問い合わせないよう除外する。
async function scheduleFourChoiceAiEnhancement(skipKeys) {
  // Folder choices can include answers from other decks in the same study session.
  if (!studyUsesOnlyPublicDecks()) return;
  const myToken = _fourChoiceAiRunToken;
  const session = getLoginSession();
  if (!session || !session.session_token) return;

  const entries = studyCards
    .map((card, idx) => ({ idx, key: cardKey(card) }))
    .filter(e => studyChoicesMap.has(e.key) && !(skipKeys && skipKeys.has(e.key)));
  // ★ 追加：記述系カードを問い合わせの先頭へ並べ替える（Array.sortは安定ソートなので、
  //   記述系同士・単語系同士それぞれの中では元の出題順を維持する）。
  entries.sort((a, b) => {
    const ea = studyChoicesMap.get(a.key), eb = studyChoicesMap.get(b.key);
    const pa = isDescriptiveAnswerText(ea.choices[ea.correctIndex]) ? 0 : 1;
    const pb = isDescriptiveAnswerText(eb.choices[eb.correctIndex]) ? 0 : 1;
    return pa - pb;
  });
  // ★ 修正（2026/08/26）：最初の1件だけバッチサイズ1で送り、一番乗りの改善結果が
  //   できるだけ早く届くようにする（1問だけの生成は3問まとめてより明らかに速い）。
  //   2回目以降は3問ずつに戻す（総リクエスト数と速度のバランス）。
  let start = 0, isFirstBatch = true;
  while (start < entries.length) {
    if (myToken !== _fourChoiceAiRunToken || !studyUsesOnlyPublicDecks()) return;
    const batchSize = isFirstBatch ? 1 : 3;
    const batch = entries.slice(start, start + batchSize);
    start += batchSize;
    isFirstBatch = false;
    const items = batch.map(e => {
      const card = studyCards[e.idx];
      const cur = studyChoicesMap.get(e.key);
      const correct = cur.choices[cur.correctIndex];
      const question = ((studyReverse ? card.answer : card.question) || '').trim();
      return { i: e.idx, question, correct, candidates: cur.shortlist };
    });

    let res;
    try {
      res = await fetch(`${API_BASE}cardmaker_ai_distractors`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token, items }),
        signal: AbortSignal.timeout(60000 * items.length + 40000), // ★ サーバーの待ち時間（max(90, 60×問数)秒）より長くする
      });
    } catch (e) { return; } // ★ 通信エラー等はここで静かに諦める（既存の4択のまま使える）
    if (myToken !== _fourChoiceAiRunToken) return;

    let data;
    try { data = await res.json(); } catch (e) { return; }
    // ★ 修正：res.json()もawaitを挟む（＝この間に学習がやり直された可能性がある）ため、
    //   ここでもう一度確認する。これが無いと、やり直し後の新しいstudyChoicesMapに
    //   古いセッションのAI応答を書き込んでしまうことがあった。
    if (myToken !== _fourChoiceAiRunToken) return;
    if (!data || !data.ok) return; // ai_unavailable/ai_failed 等。以降のバッチも見込みが薄いので打ち切る

    (data.questions || []).forEach(q => {
      const card = studyCards[q.i];
      if (!card) return;
      const key = cardKey(card);
      const cur = studyChoicesMap.get(key);
      if (!cur || !Array.isArray(q.distractors)) return;
      const correct = cur.choices[cur.correctIndex];
      const choices = shuffleArrayInPlace([...q.distractors, correct]);
      studyChoicesMap.set(key, { choices, correctIndex: choices.indexOf(correct), shortlist: cur.shortlist });
      // ★ 追加：今まさに表示中で、まだ回答していないカードがこのバッチに含まれていた
      //   場合は、次の描画を待たずにその場で選択肢を差し替える（「早めに」AI強化版を
      //   見せる）。既に回答済みのカードは触らない（正誤判定の結果が変わって見えると
      //   混乱するため）。
      if (q.i === studyIdx && !studyChoiceAnswered) {
        // ★ 修正：studyChoicesMapのエントリは{choices, correctIndex}（単数）だが、
        //   renderStudyChoicesは{choices, correctIndices}（配列）を受け取る形に
        //   統一されている（currentStudyChoiceEntry参照）ため、ここでも変換する。
        renderStudyChoices(currentStudyChoiceEntry(card));
      }
    });
  }
}

// ★ このカードの選択肢欄に何を出すか、1つの形（{choices, correctIndices}、
//   correctIndicesは配列＝複数正解にも対応）にまとめて返す。2つの別々の
//   選択肢の出所を吸収している：
//   ①studyIsQuizDeck（クイズ過去問・多肢選択デッキ）：カード自体が最初から
//     持っているchoices/correct_indices（旧形式のcorrect_index単数も配列化）。
//   ②studyFourChoice（通常デッキの「自動採点＋4択にする」）：AIで組み立てた
//     studyChoicesMapのエントリ（単一正解のみ、correctIndexを1件の配列にする）。
//   どちらでもなければnull（＝通常の解答入力欄にフォールバック）。
//   ★ 変更：①はデッキ単位（studyIsQuizDeck）ではなくカード単位で判定する。選択式カードは
//   どのデッキに入っていても自分の選択肢で出題し、並び替えカードは選択肢欄を使わない（null）。
function currentStudyChoiceEntry(card) {
  if (!card) return null;
  const t = cardType(card);
  if (t === 'order') return null;
  if (t === 'choice') {
    const correctIndices = Array.isArray(card.correct_indices) ? card.correct_indices
      : (typeof card.correct_index === 'number' ? [card.correct_index] : []);
    if (!correctIndices.length) return null;
    return { choices: card.choices, correctIndices };
  }
  if (!studyFourChoice) return null;
  const e = studyChoicesMap.get(cardKey(card));
  return e ? { choices: e.choices, correctIndices: [e.correctIndex], shortlist: e.shortlist || [], ai: true } : null; // ai:true＝AI生成の4択（報告ボタンの表示対象）
}

function renderStudyChoices(entry) {
  studyChoiceAnswered = false;
  studyQuizSelected = new Set();
  const isMulti = entry.correctIndices.length > 1;
  const el = document.getElementById('study-choices');
  el.innerHTML = entry.choices.map((c, i) => `
    <button type="button" class="qp-choice-btn" onclick="${isMulti ? `toggleStudyChoiceMulti(${i})` : `answerStudyChoice(${i})`}">
      <b>${CHOICE_LETTERS[i]}.</b> <span id="study-choice-text-${i}"></span>
    </button>`).join('');
  entry.choices.forEach((c, i) => setMathText(document.getElementById(`study-choice-text-${i}`), c));
  // ★ 複数正解モードだけ、選び終えてから確定するための送信ボタンを出す（みんなでクイズと同じ考え方）
  document.getElementById('study-choice-submit-wrap').style.display = isMulti ? '' : 'none';
  // ★ AI生成の4択（通常プレイ）だけ「選択肢を報告」ボタンを出す。
  //   画面に実際に描いた内容を控え、報告ではそれをそのまま送る（描画後にAI差し替えが届いても、見ていない選択肢を送らないため）。
  const card = studyCards[studyIdx];
  _renderedChoiceReport = (entry.ai && card && studyUsesOnlyPublicDecks()) ? { key: cardKey(card), card, entry: { choices: [...entry.choices], correctIndices: [...entry.correctIndices], shortlist: [...(entry.shortlist || [])] } } : null;
  document.getElementById('study-choice-report-wrap').style.display = _renderedChoiceReport ? '' : 'none';
  refreshChoiceReportBtn();
}

// ★ 追加：4択の選択肢を管理者（管理ログチャンネル）へ報告する
const _reportedChoiceKeys = new Set();
const _reportingChoiceKeys = new Set(); // 送信中（二重送信防止）
let _renderedChoiceReport = null;
function studyUsesOnlyPublicDecks() {
  return studyIsFolder
    ? folderPlayDecks.every(d => !!decks.find(deck => deck.id === d.id)?.filename)
    : !!decks.find(d => d.id === studyDeckId)?.filename;
}
function refreshChoiceReportBtn() {
  const btn = document.getElementById('study-choice-report-btn');
  const cur = _renderedChoiceReport;
  if (!btn || !cur) return;
  const done = _reportedChoiceKeys.has(cur.key);
  btn.disabled = done || _reportingChoiceKeys.has(cur.key);
  btn.textContent = done ? '報告済み' : 'この選択肢を報告';
}
async function reportStudyChoices() {
  const cur = _renderedChoiceReport;
  if (!cur || !studyUsesOnlyPublicDecks()) return;
  const { key, card, entry } = cur;
  if (_reportedChoiceKeys.has(key) || _reportingChoiceKeys.has(key)) return;
  const ok = await showCmConfirm({ title: 'この選択肢を報告しますか？', desc: 'デッキ名・問題番号・問題・答え・表示された選択肢・誤答プール全体が管理者に送られます。', okLabel: '報告する' });
  if (!ok || !studyUsesOnlyPublicDecks()) return;
  const session = getLoginSession();
  if (!session) return;
  // フォルダ学習ではカードに__deckIdが付いているので、それで所属デッキを特定する
  const deckId = card.__deckId || studyDeckId;
  const deck = decks.find(d => d.id === deckId);
  const number = deck ? (deck.cards || []).findIndex(c => cardKey(c) === key) + 1 : 0;
  _reportingChoiceKeys.add(key);
  refreshChoiceReportBtn();
  let sent = false;
  try {
    const res = await fetch(`${API_BASE}report_choices`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guild_id: GUILD_ID, session_token: session.session_token,
        deck_name: deck ? deck.name : '', card_number: number,
        question: (card.question || '').trim(),
        answer: entry.choices[entry.correctIndices[0]],
        choices: entry.choices,
        // ★ 管理者へ「表示した4択＋誤答プール全体」を送るため、サーバー保存のプールを引けるid・クライアントの候補も付ける
        deck_filename: deck ? (deck.filename || '') : '', card_id: card.id || '',
        pool: entry.shortlist || [],
      }),
    });
    const data = await res.json();
    sent = !!(data && data.ok);
  } catch (e) { sent = false; }
  _reportingChoiceKeys.delete(key);
  if (sent) _reportedChoiceKeys.add(key);
  refreshChoiceReportBtn(); // 今表示中のカードの状態で更新される（別カードに移っていても取り違えない）
  if (sent) showCmAlert({ title: '報告しました', desc: 'ありがとうございます。管理者が確認します。' });
  else showCmAlert({ title: '報告できませんでした', desc: '時間を置いてもう一度お試しください。それでも送れない場合は管理者に直接お伝えください。' });
}

// ★ 追加：複数正解モードで、選択肢のON/OFFを切り替える（まだ回答は確定しない）
function toggleStudyChoiceMulti(idx) {
  if (studyChoiceAnswered) return;
  const btn = document.querySelectorAll('#study-choices .qp-choice-btn')[idx];
  if (studyQuizSelected.has(idx)) {
    studyQuizSelected.delete(idx);
    btn.classList.remove('qp-selected');
  } else {
    studyQuizSelected.add(idx);
    btn.classList.add('qp-selected');
  }
}

// ★ 追加：複数正解モードの回答を確定する
function submitStudyChoiceMulti() {
  if (studyChoiceAnswered || studyQuizSelected.size === 0) return;
  const card = studyCards[studyIdx];
  const entry = card && currentStudyChoiceEntry(card);
  if (!entry) return;
  const correctSet = new Set(entry.correctIndices);
  // ★ 選んだ選択肢の集合が正解の集合と完全に一致していれば正解とする
  const isCorrect = correctSet.size === studyQuizSelected.size && [...correctSet].every(i => studyQuizSelected.has(i));
  finishStudyChoiceAnswer(card, entry, isCorrect, studyQuizSelected);
}

function answerStudyChoice(idx) {
  if (studyChoiceAnswered) return;
  const card = studyCards[studyIdx];
  const entry = card && currentStudyChoiceEntry(card);
  if (!entry) return;
  const isCorrect = entry.correctIndices.includes(idx);
  finishStudyChoiceAnswer(card, entry, isCorrect, new Set([idx]));
}

// ★ answerStudyChoice（単一正解）／submitStudyChoiceMulti（複数正解）共通の
//   採点後の見た目・記録処理。selectedSetは実際に選んだ選択肢のインデックス集合。
function finishStudyChoiceAnswer(card, entry, isCorrect, selectedSet) {
  studyChoiceAnswered = true;

  document.getElementById('study-answer-panel').classList.add('show'); { const _sb = document.querySelector('#screen-study .study-bottom'); if (_sb) _sb.scrollTop = 0; } // 解答が画面外に出ないよう先頭へ
  document.getElementById('study-reveal-bar').style.display = 'none';
  document.getElementById('study-nav').style.display = '';
  document.getElementById('study-choice-submit-wrap').style.display = 'none';

  const result = document.getElementById('study-grade-result');
  const mark = document.getElementById('grade-mark');
  const userAnswerEl = document.getElementById('grade-user-answer');
  result.style.display = 'flex';
  result.className = 'study-grade-result ' + (isCorrect ? 'correct' : 'incorrect');
  mark.innerHTML = isCorrect ? '○ 正解' : (Icons.html('close', {size:14}) + ' 不正解');
  // ★ 4択モードでは「あなたの解答：〇〇」は表示しない（選んだ選択肢自体が
  //   qp-wrong/qp-correctの色分けで既に示されているため冗長、というユーザーの指摘）。
  //   textContentは空にしておく（前のカードが自動採点の解答入力モードだった場合の
  //   古いテキストがこのコンテナごと再表示されて残ってしまうのを防ぐため）。
  userAnswerEl.textContent = '';

  const correctSet = new Set(entry.correctIndices);
  [...document.querySelectorAll('#study-choices .qp-choice-btn')].forEach((btn, i) => {
    btn.disabled = true;
    btn.classList.remove('qp-selected');
    if (correctSet.has(i)) btn.classList.add('qp-correct');
    else if (selectedSet.has(i)) btn.classList.add('qp-wrong');
    else btn.classList.add('qp-dim');
  });

  // ★ 追加：クイズ過去問・多肢選択デッキは、このカードの正誤を記録する
  //   （studyQuizAnswers。「← 前へ」で戻って答え直しても、最新の判定で
  //   上書きされるだけなので二重加点はしない。スコア表示はupdateStudyQuizScoreLabel参照）。
  //   ★ 変更：デッキ単位ではなく「選択式カードかどうか」で判定する（通常カードの「4択にする」は記録しない）。
  if (cardType(card) !== 'normal') {
    studyQuizAnswers.set(cardKey(card), isCorrect);
    saveStudyProgress(); // ★ スコアが変わった時点でも保存し直す（idx変更を待たず取りこぼさない）
  }
  autoMarkUnsureForCard(card, isCorrect);
  updateUnsureBtn();
}


// ============================================================
//  ★ 追加：並び替えカードの出題（一人プレイ）
//  ─────────────────────────────────────────────
//  #study-order-wrap の中に「解答欄（上）」と「語句の置き場（下）」を作る。
//  ・置き場のチップをタップすると解答欄の末尾に入り、解答欄のチップをタップすると置き場へ戻る。
//  ・list 形式は Pointer Events のドラッグにも対応（解答欄の中での並べ替え、置き場→解答欄の
//    好きな位置への挿入、解答欄→欄の外へ出して置き場へ戻す）。
//  ・chips 形式はダミー語句が混ざることがある（正しい項目数だけ選んで採点する）。
//  ・採点は「並べた語句の文字列の並び」が order_items と完全に一致したときだけ正解。
//    位置ごとに正誤を色分けし、不正解なら autoMarkUnsureForCard を呼ぶ。
//  ・語句は利用者の入力なので、innerHTML には入れず setMathText / textContent で描画する。
// ============================================================
let studyOrderState = null;      // { key, items, style, pieces:[{id,text}], placed:[id], answered }
let studyOrderSuppressClick = false; // ドラッグ直後に発生する click をタップとして扱わないためのフラグ

function clearStudyOrder() {
  studyOrderState = null;
  const wrap = document.getElementById('study-order-wrap');
  if (!wrap) return;
  wrap.style.display = 'none';
  wrap.replaceChildren();
}

function renderStudyOrder(card) {
  const wrap = document.getElementById('study-order-wrap');
  if (!wrap) return;
  const style = card.order_style === 'chips' ? 'chips' : 'list';
  const items = (Array.isArray(card.order_items) ? card.order_items : []).map(x => String(x));
  const distractors = style === 'chips' && Array.isArray(card.order_distractors) ? card.order_distractors.map(x => String(x)) : [];
  const pieces = [...items, ...distractors].map((text, i) => ({ id: i, text }));
  // シャッフル（項目が2つ以上あるのに偶然正しい並びのままになった場合は並べ直す）
  for (let tries = 0; tries < 5; tries++) {
    shuffleArrayInPlace(pieces);
    const asIs = pieces.slice(0, items.length).map(p => p.text);
    if (distractors.length || items.length < 2 || asIs.some((t, i) => t !== items[i])) break;
  }
  studyOrderState = { key: cardKey(card), items, style, pieces, placed: [], answered: false };
  wrap.style.display = '';
  drawStudyOrder();
}

function _studyOrderPiece(id) {
  return studyOrderState.pieces.find(p => p.id === id);
}

function drawStudyOrder(result) {
  const st = studyOrderState;
  const wrap = document.getElementById('study-order-wrap');
  if (!st || !wrap) return;
  wrap.replaceChildren();
  wrap.classList.toggle('is-list', st.style === 'list');
  wrap.classList.toggle('is-chips', st.style === 'chips');

  const hint = document.createElement('div');
  hint.className = 'study-order-hint';
  hint.textContent = st.answered ? '' : (st.style === 'list'
    ? '下の項目をタップ（またはドラッグ）して、正しい順に並べてください'
    : (st.pieces.length > st.items.length
      ? '語句を正しい順にタップしてください（使わない語句も混ざっています）'
      : '語句を正しい順にタップしてください'));
  if (hint.textContent) wrap.appendChild(hint);

  // ── 解答欄 ──
  const answer = document.createElement('div');
  answer.className = 'study-order-answer';
  answer.id = 'study-order-answer';
  if (!st.placed.length) {
    const ph = document.createElement('div');
    ph.className = 'study-order-placeholder';
    ph.textContent = st.style === 'list' ? 'ここに順番に並びます' : 'ここに語句が並びます';
    answer.appendChild(ph);
  }
  st.placed.forEach((id, pos) => {
    const btn = makeStudyOrderChip(_studyOrderPiece(id), 'answer', pos);
    if (result) btn.classList.add(result[pos] ? 'is-correct' : 'is-wrong');
    answer.appendChild(btn);
  });
  wrap.appendChild(answer);

  // ── 置き場（まだ使っていない語句） ──
  if (!st.answered) {
    const bank = document.createElement('div');
    bank.className = 'study-order-bank';
    bank.id = 'study-order-bank';
    st.pieces.filter(p => !st.placed.includes(p.id)).forEach(p => bank.appendChild(makeStudyOrderChip(p, 'bank')));
    wrap.appendChild(bank);

    const actions = document.createElement('div');
    actions.className = 'study-order-actions';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-ghost study-order-reset';
    resetBtn.textContent = 'やり直す';
    resetBtn.disabled = !st.placed.length;
    resetBtn.addEventListener('click', () => { if (!st.answered) { st.placed = []; drawStudyOrder(); } });
    const giveUpBtn = document.createElement('button');
    giveUpBtn.type = 'button';
    giveUpBtn.className = 'btn btn-ghost study-order-giveup';
    giveUpBtn.textContent = '答えを見る';
    giveUpBtn.addEventListener('click', () => gradeStudyOrder(true));
    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'btn btn-blue study-order-submit';
    submitBtn.id = 'study-order-submit';
    submitBtn.textContent = `採点する（${st.placed.length} / ${st.items.length}）`;
    submitBtn.disabled = st.placed.length !== st.items.length;
    submitBtn.addEventListener('click', () => gradeStudyOrder(false));
    actions.append(resetBtn, giveUpBtn, submitBtn);
    wrap.appendChild(actions);
  }
}

// 語句チップ1個を作る（where: 'answer' | 'bank'）
function makeStudyOrderChip(piece, where, pos) {
  const st = studyOrderState;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'study-order-chip' + (where === 'answer' ? ' in-answer' : '');
  btn.dataset.pieceId = String(piece.id);
  if (where === 'answer' && st.style === 'list') {
    const num = document.createElement('span');
    num.className = 'study-order-chip-num';
    num.textContent = String(pos + 1);
    btn.appendChild(num);
  }
  const label = document.createElement('span');
  label.className = 'study-order-chip-text';
  setMathText(label, piece.text);
  btn.appendChild(label);
  if (st.answered) { btn.disabled = true; return btn; }
  btn.addEventListener('click', () => {
    if (studyOrderSuppressClick) { studyOrderSuppressClick = false; return; }
    if (!studyOrderState || studyOrderState.answered) return;
    if (where === 'bank') {
      if (st.placed.length >= st.items.length) return; // 正しい項目数より多くは置けない
      st.placed.push(piece.id);
    } else {
      st.placed = st.placed.filter(id => id !== piece.id);
    }
    drawStudyOrder();
  });
  if (st.style === 'list') attachStudyOrderDrag(btn, piece.id, where);
  return btn;
}

// ★ list 形式のドラッグ（Pointer Events）。6px 以上動いたらドラッグとみなし、
//   指／カーソルに追従する半透明のコピーを出す。離した位置が解答欄の中なら、
//   その位置（各チップの中心より上か下か）に差し込む。解答欄の外なら置き場へ戻す。
function attachStudyOrderDrag(btn, pieceId, where) {
  btn.style.touchAction = 'none'; // ドラッグ中にページがスクロールしないように
  btn.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || !studyOrderState || studyOrderState.answered) return;
    const st = studyOrderState;
    const startX = ev.clientX, startY = ev.clientY;
    let ghost = null;
    const onMove = e => {
      if (!ghost) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return;
        const r = btn.getBoundingClientRect();
        ghost = btn.cloneNode(true);
        ghost.classList.add('study-order-ghost');
        ghost.style.width = r.width + 'px';
        document.body.appendChild(ghost);
        btn.classList.add('is-dragging');
      }
      ghost.style.left = (e.clientX - ghost.offsetWidth / 2) + 'px';
      ghost.style.top  = (e.clientY - ghost.offsetHeight / 2) + 'px';
      e.preventDefault();
    };
    const onUp = e => {
      btn.removeEventListener('pointermove', onMove);
      btn.removeEventListener('pointerup', onUp);
      btn.removeEventListener('pointercancel', onUp);
      if (!ghost) return; // 動いていなければ通常のタップ（click）に任せる
      ghost.remove();
      btn.classList.remove('is-dragging');
      studyOrderSuppressClick = true;
      setTimeout(() => { studyOrderSuppressClick = false; }, 0);
      if (e.type === 'pointercancel' || studyOrderState !== st || st.answered) { drawStudyOrder(); return; }
      const answerEl = document.getElementById('study-order-answer');
      const ar = answerEl && answerEl.getBoundingClientRect();
      const inside = ar && e.clientX >= ar.left && e.clientX <= ar.right && e.clientY >= ar.top && e.clientY <= ar.bottom;
      const rest = st.placed.filter(id => id !== pieceId);
      if (inside) {
        if (where === 'bank' && st.placed.length >= st.items.length) { drawStudyOrder(); return; }
        let insertAt = rest.length;
        const chips = [...answerEl.querySelectorAll('.study-order-chip')].filter(el => el.dataset.pieceId !== String(pieceId));
        for (let i = 0; i < chips.length; i++) {
          const cr = chips[i].getBoundingClientRect();
          if (e.clientY < cr.top + cr.height / 2) { insertAt = i; break; }
        }
        rest.splice(insertAt, 0, pieceId);
        st.placed = rest;
      } else if (where === 'answer') {
        st.placed = rest; // 解答欄の外へ出したら置き場へ戻す
      }
      drawStudyOrder();
    };
    try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  });
}

// 採点する（giveUp=true は「答えを見る」＝並べた途中のまま不正解として扱う）
function gradeStudyOrder(giveUp) {
  const st = studyOrderState;
  if (!st || st.answered) return;
  const card = studyCards[studyIdx];
  if (!card || cardKey(card) !== st.key) return;
  if (!giveUp && st.placed.length !== st.items.length) return;
  const texts = st.placed.map(id => _studyOrderPiece(id).text);
  const perPos = texts.map((t, i) => t === st.items[i]);
  const isCorrect = !giveUp && texts.length === st.items.length && perPos.every(Boolean);
  st.answered = true;
  drawStudyOrder(perPos);

  document.getElementById('study-answer-panel').classList.add('show'); { const _sb = document.querySelector('#screen-study .study-bottom'); if (_sb) _sb.scrollTop = 0; } // 解答が画面外に出ないよう先頭へ
  document.getElementById('study-reveal-bar').style.display = 'none';
  document.getElementById('study-nav').style.display = '';
  const result = document.getElementById('study-grade-result');
  result.style.display = 'flex';
  result.className = 'study-grade-result ' + (isCorrect ? 'correct' : 'incorrect');
  document.getElementById('grade-mark').innerHTML = isCorrect ? '○ 正解' : (Icons.html('close', {size:14}) + ' 不正解');
  // 解答欄の色分けで既に示しているので「あなたの解答」は出さない（4択と同じ方針）
  document.getElementById('grade-user-answer').textContent = '';

  studyQuizAnswers.set(cardKey(card), isCorrect);
  saveStudyProgress();
  autoMarkUnsureForCard(card, isCorrect);
  updateUnsureBtn();
}

// ★ 通常の自動採点（gradeCurrentAnswer）と4択（finishStudyChoiceAnswer）の両方から呼ぶ、
//   「間違えたら自動でわからないマークを付ける」共通処理。
function autoMarkUnsureForCard(card, isCorrect) {
  if (isCorrect) return;
  const key = cardKey(card);
  const deckId = card.__deckId || studyDeckId;
  const unsure = getUnsureSet(deckId);
  if (!unsure.has(key)) {
    unsure.add(key);
    saveUnsureSet(deckId, unsure);
  }
}

// ══════════ 「一覧で見る」機能は Cardmaker-listview.js に分離した ══════════
//   実体は別ファイルに移し、loadChunksInBackground() が背景で読み込む。
//   ここに残す openListView は、Cardmaker.html（プレイモード選択の
//   「一覧で見る」項目）から呼ばれる入口。チャンク読み込み完了後は
//   同名の本物の実装に上書きされる。
//   （setListViewFilter/toggleListViewReverse/editListViewCard などは、
//   一覧で見る画面が実際に開いた後にしか押せないボタンからしか呼ばれない
//   ため、openListView が読み込みを待つことで間接的に保護されている。
//   ただし検索結果からの直接ジャンプ（Cardmaker-search.js の
//   openSearchResult）だけは openListView を経由しないため、
//   そちら側でも別途チャンクの読み込みを待っている。）
async function openListView() {
  await loadChunkWithFeedback('listview', '/Cardmaker-listview.js');
  return openListView(); // ★ この時点では本物の実装に差し替わっている
}

// ★ 追加：プレイ中のカードが「元のデッキ順で何問目か」を、
//   青色の「問題」ラベル（.study-q-tag）の横に番号だけ表示する。
//   ─────────────────────────────────────────
//   シャッフルすると study-prog-label（例:「3 / 20」）は再生順の位置に
//   なってしまい、元の問題番号が分からなくなる。このバッジは常に
//   元のデッキ内でのカード順（deck.cards内でのインデックス）の番号だけを表示する。
//   バッジ要素はHTML側に無いので、初回はJSで動的に作って隣に挿入する。
function updateStudyOriginalNumberBadge(c) {
  let badge = document.getElementById('study-orig-num-badge');
  if (!badge) {
    const label = document.querySelector('.study-q-tag');
    if (!label) return; // 「問題」ラベルが見つからなければ何もしない
    badge = document.createElement('span');
    badge.id = 'study-orig-num-badge';
    badge.style.cssText = 'margin-left:4px;';
    label.appendChild(badge); // ★「問題」の文字のすぐ右（タグの中）に入れる
  }
  const deckId = c.__deckId || studyDeckId;
  const deck = decks.find(d => d.id === deckId);
  if (!deck) { badge.textContent = ''; return; }
  const origIdx = deck.cards.findIndex(x => cardKey(x) === cardKey(c));
  badge.textContent = origIdx !== -1 ? String(origIdx + 1) : '';
}

function renderStudyCard() {
  // ★ 下側(.study-bottom)は内部スクロールするので、前のカードのスクロール位置を持ち越さない
  const _sb = document.querySelector('#screen-study .study-bottom'); if (_sb) _sb.scrollTop = 0;
  const progressId = studyIsFolder ? studyFolderId : studyDeckId;
  if (studyIdx >= studyCards.length) {
    updateUnderstandingBadgeForCurrentCard(); // ★ 追加：完了画面には「今のカード」が無いので隠す
    endCardPlay(); // ★ 追加：最後まで完走したので、プレイ時間を確定して保存する
    document.getElementById('study-content').style.display = 'none';
    document.getElementById('study-done').style.display    = 'flex';
    document.getElementById('study-prog-fill').style.width  = '100%';
    document.getElementById('study-prog-label').textContent = `${studyCards.length} / ${studyCards.length}`;
    const doneBadge = document.getElementById('study-orig-num-badge');
    if (doneBadge) doneBadge.textContent = '';
    clearStudyProgress(studyIsFolder, progressId); // ★ 完了したら続きデータは不要になるので消す
    saveCompletionRecord(studyIsFolder, progressId, studyCards.length); // ★ 追加：完了したことを記録する
    renderInProgressUI(); // ★ 追加：ホームの「プレイ中」「プレイ済み」欄を最新状態に更新
    // ★ 追加：クイズ過去問・多肢選択デッキは、完了画面に素点を表示する
    //   （study-done-subを「全N問完了！」の代わりにスコア表示として流用する）。
    //   ★ 2026/08/27：他の人との順位比較（ランキング）は「消してほしい」との
    //   要望で撤去済み。自分の正解数だけを見せる。
    //   ★ 変更：母数は「採点するカード（選択式・並び替え）」の枚数。通常カードしか無ければ従来どおり。
    const gradedCount = studyCards.filter(isGradedCard).length;
    if (gradedCount) {
      const gradedKeys = new Set(studyCards.filter(isGradedCard).map(cardKey));
      const scoreCount = [...studyQuizAnswers.entries()].filter(([k, v]) => v && gradedKeys.has(k)).length;
      document.getElementById('study-done-sub').textContent = gradedCount === studyCards.length
        ? `${scoreCount} / ${gradedCount} 問正解！`
        : `全 ${studyCards.length} 問完了！（選択式・並び替え ${scoreCount} / ${gradedCount} 問正解）`;
    } else {
      document.getElementById('study-done-sub').textContent = `全 ${studyCards.length} 問完了！`;
    }
    return;
  }
  const c = studyCards[studyIdx];
  markCardSeen(studyIsFolder ? c.__deckId : studyDeckId, c); // ★ 追加：みんなの「わかる率」用に学習済み記録
  updateUnderstandingBadgeForCurrentCard(); // ★ 追加：カードが切り替わるたび、このカード1枚分の「わかる率」に更新する

  // ★ 反転モードなら「問題」欄に解答、「解答」欄に問題文を出す（解説はそのまま解答側に表示）
  //   ★ 変更：反転・自動採点・4択・手書きは「通常」カードにだけ効く（選択式・並び替えはカード自身の形式で出題）
  const cType = cardType(c);
  const rev = studyReverse && cType === 'normal';
  const qText = rev ? c.answer   : c.question;
  const qImgs = rev ? c.imgs_a   : c.imgs_q;
  const aText = rev ? c.question : c.answer;
  const aImgs = rev ? c.imgs_q   : c.imgs_a;

  setMathText(document.getElementById('study-q-text'), qText);
  renderImgList(document.getElementById('study-q-imgs'), qImgs);
  // ★ フォルダをまとめてプレイしている場合、この問題がどのカードデッキ由来かを表示する
  const deckTag = document.getElementById('study-deck-tag');
  if (studyIsFolder) {
    const srcDeck = decks.find(d => d.id === c.__deckId);
    if (srcDeck) {
      setIconText(deckTag, Icons.html('cardmaker', {size:14}), srcDeck.name);
      deckTag.style.display = '';
    } else {
      deckTag.style.display = 'none';
    }
  } else {
    deckTag.style.display = 'none';
  }
  document.getElementById('study-answer-panel').classList.remove('show');
  document.getElementById('study-reveal-bar').style.display = 'flex';
  document.getElementById('study-nav').style.display = 'none';

  // ★ 修正：解答入力欄は反転モードかどうかに関わらず常に表示する（自問自答の確認用）。
  //   反転モード中は studyAutoGrade が常に false になる（onReverseModeToggleChange /
  //   startStudyMode 側で強制）ため、ここで欄を表示していても自動採点（○×判定）は
  //   行われない。あくまで「入力欄を使って自分で書いてみる」ことだけができる。
  // ★ 追加：クイズ過去問・多肢選択デッキ、または自動採点＋4択モードで、かつこのカードが
  //   選択式にできる場合は、解答入力欄の代わりに選択肢欄を表示する（currentStudyChoiceEntry参照）。
  //   できない場合は通常の解答入力欄のままにする。
  const choiceEntry = currentStudyChoiceEntry(c);
  // ★ 項目が2つ未満の書きかけ並び替えカードは採点できない（常に正解になる）ので、通常カードとして答えを見せる
  const isOrder = isGradedOrderCard(c); // ★ 並び替えカードは専用の解答欄（renderStudyOrder）で答える
  const answerInputWrap = document.getElementById('study-answer-input-wrap');
  const answerInput = document.getElementById('study-answer-input');
  const choiceWrap = document.getElementById('study-choice-wrap');
  answerInputWrap.style.display = (choiceEntry || isOrder) ? 'none' : '';
  answerInput.value = '';
  // ★ 手書きモード：通常カードで選択式にならない場合だけ手書きパッドを出す（入力欄は認識結果の表示・修正用）
  if (typeof hwSetup === 'function') hwSetup(studyHandwriting && !choiceEntry && cType === 'normal');
  choiceWrap.style.display = choiceEntry ? '' : 'none';
  document.getElementById('reveal-answer-btn').style.display = (choiceEntry || isOrder) ? 'none' : '';
  if (isOrder) renderStudyOrder(c);
  else clearStudyOrder();
  if (choiceEntry) {
    renderStudyChoices(choiceEntry);
  } else {
    // ★ 追加（防御的修正）：4択にできないカードへ切り替わったとき、前のカードの
    //   選択肢ボタン（onclickが前のカードのインデックスに紐づいたまま）を
    //   DOMに残さない。現状choiceWrapはdisplay:noneで隠れるため実害は無いが、
    //   将来どこかがrenderStudyChoicesを経由せずこの欄を再表示する変更が
    //   入った場合に、古いカードの選択肢が誤って押せてしまう事故を防ぐ。
    document.getElementById('study-choices').innerHTML = '';
  }
  const gradeResult = document.getElementById('study-grade-result');
  gradeResult.style.display = 'none';
  gradeResult.className = 'study-grade-result';
  document.getElementById('reveal-answer-btn').textContent = (studyAutoGrade && cType === 'normal') ? '採点する' : '答えを見る';

  setMathText(document.getElementById('study-a-text'), aText);
  renderImgList(document.getElementById('study-a-imgs'), aImgs);
  renderStudyExplanation(c);
  const pct = studyCards.length > 1 ? (studyIdx/(studyCards.length-1))*100 : 100;
  document.getElementById('study-prog-fill').style.width  = pct + '%';
  document.getElementById('study-prog-label').textContent = `${studyIdx+1} / ${studyCards.length}`;
  updateStudyOriginalNumberBadge(c); // ★ 追加：シャッフル時も元の問題番号がわかるように表示
  // ★ 答えを見る前・見た後、両方の「前へ」ボタンの有効/無効を同期
  document.getElementById('study-prev').disabled     = studyIdx === 0;
  document.getElementById('study-prev-pre').disabled = studyIdx === 0;
  document.getElementById('study-next').innerHTML = studyIdx === studyCards.length-1 ? ('完了 ' + Icons.html('check', {size:14})) : '次へ →';
  updateUnsureBtn();
  { const _st = document.querySelector('#screen-study .study-top'); if (_st) _st.scrollTop = 0; } // 前のカードでスクロールしたまま次へ進んでも問題文の先頭から表示する
  refreshCardComments(); // ★ 追加（2026/11/29）：このカードのコメントを問題の下に表示する
  saveStudyProgress(); // ★ カードを表示するたびに現在位置を保存し、次回「続きから」を出せるようにする
}


// ============================================================
//  ★ 追加（2026/11/29）：カードへのコメント（Instagram風）
//  ─────────────────────────────────────────────
//  ・公開済みデッキ（deck.filenameあり）のカードだけが対象。ローカル下書きには出さない。
//  ・★ 表示は解答・解説を出した後だけ（解答前に見えるとカンニングになるため）。
//  ・読み込み：デッキ単位で /card_comments を一括取得してキャッシュ（60秒より古ければ
//    カードを切り替えたときに取り直す）。右下に最新4件を吹き出しで表示し、それ以上は
//    「ほかN件」を押すと全件（スクロール）。
//  ・投稿：解答・解説パネル（#study-answer-panel.show）が出ている間だけ入力欄を出す。
//    パネルを開く経路が複数（答えを見る／4択／並び替え）あるため、classの変化を
//    MutationObserverで見て切り替える。
//  ・表示名・本人確認はサーバーが決める（クライアント自己申告のnicknameは送らない）。
//    コメント本文は利用者入力なので、innerHTMLは使わずDOM API（textContent）で描画する。
// ============================================================
const CARD_COMMENT_VISIBLE = 4;
const cardCommentsGen = {}; // filename → 世代番号（取得中に投稿・削除があったら古い応答を捨てるため）
const cardCommentsCache = {}; // filename → { at:ms, map:{cardKey:[{id,nickname,text,mine}]} }
let cardCommentsExpanded = false;
let cardCommentsPosting = false;
let cardCommentsCtx = null; // 今表示中のカード { filename, key }

function cardCommentAvatarColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return 'hsl(' + (Math.abs(h) % 360) + ',55%,45%)';
}

function currentCardCommentCtx() {
  const c = studyCards[studyIdx];
  if (!c) return null;
  const deck = decks.find(d => d.id === (studyIsFolder ? c.__deckId : studyDeckId));
  if (!deck || !deck.filename) return null;
  return { filename: deck.filename, key: cardKey(c) };
}

async function loadCardComments(filename, force) {
  const hit = cardCommentsCache[filename];
  if (hit && !force && Date.now() - hit.at < 60000) return hit;
  const session = getLoginSession();
  if (!session || !session.session_token) return null;
  const gen = cardCommentsGen[filename] || 0;
  try {
    const res = await fetch(
      API_BASE + 'card_comments?guild_id=' + GUILD_ID + '&filename=' + encodeURIComponent(filename),
      { headers: { 'Authorization': 'Bearer ' + session.session_token }, cache: 'no-store', signal: AbortSignal.timeout(6000) }
    );
    const data = await res.json();
    if (!data || !data.ok) return hit || null;
    if ((cardCommentsGen[filename] || 0) !== gen) return cardCommentsCache[filename] || null; // 取得中に投稿・削除があった＝この応答は古い
    return (cardCommentsCache[filename] = { at: Date.now(), map: data.comments || {} });
  } catch (e) { return hit || null; } // 取れなくても学習は止めない
}

// カードが切り替わるたびに呼ぶ（renderStudyCard）
function refreshCardComments() {
  const wrap = document.getElementById('cm-comments');
  if (!wrap) return;
  cardCommentsExpanded = false;
  const ctx = currentCardCommentCtx();
  const prev = cardCommentsCtx;
  cardCommentsCtx = ctx;
  // 書きかけの文章を別のカードへ誤投稿しないよう、カードが変わったら入力欄を空にする
  if (!prev || !ctx || prev.filename !== ctx.filename || prev.key !== ctx.key) {
    const inp = document.getElementById('cm-comments-input'); if (inp) inp.value = '';
  }
  wrap.style.display = 'none';
  if (!ctx) return;
  const cached = cardCommentsCache[ctx.filename];
  renderCardComments((cached && cached.map[ctx.key]) || []);
  syncCardCommentComposer();
  loadCardComments(ctx.filename).then(entry => {
    // 取得を待つ間に別のカードへ移っていたら描画しない
    if (!entry || !cardCommentsCtx || cardCommentsCtx.filename !== ctx.filename || cardCommentsCtx.key !== ctx.key) return;
    renderCardComments(entry.map[ctx.key] || []);
  });
}

function renderCardComments(list) {
  const wrap = document.getElementById('cm-comments');
  const listEl = document.getElementById('cm-comments-list');
  const moreBtn = document.getElementById('cm-comments-more');
  listEl.textContent = '';
  const hidden = 0; // 全件を並べ、多い分は欄の中でスクロールさせる（解説の上に表示）
  const shown = list.slice(hidden);
  shown.forEach(cm => {
    const row = document.createElement('div');
    row.className = 'cm-comment';
    const av = document.createElement('div');
    av.className = 'cm-comment-av';
    av.style.background = cardCommentAvatarColor(cm.nickname);
    av.textContent = Array.from(cm.nickname).slice(0, 2).join('');
    const body = document.createElement('div');
    body.className = 'cm-comment-body';
    const nm = document.createElement('span');
    nm.className = 'cm-comment-name';
    nm.textContent = cm.nickname;
    body.appendChild(nm);
    body.appendChild(document.createTextNode(cm.text));
    row.appendChild(av);
    row.appendChild(body);
    if (cm.mine) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'cm-comment-del';
      del.setAttribute('aria-label', 'コメントを削除');
      del.textContent = '×';
      del.addEventListener('click', () => deleteCardComment(cm.id));
      row.appendChild(del);
    }
    listEl.appendChild(row);
  });
  listEl.classList.toggle('expanded', cardCommentsExpanded);
  if (hidden > 0) { moreBtn.textContent = 'ほか' + hidden + '件を見る'; moreBtn.style.display = ''; }
  else if (cardCommentsExpanded && list.length > CARD_COMMENT_VISIBLE) { moreBtn.textContent = '閉じる'; moreBtn.style.display = ''; }
  else moreBtn.style.display = 'none';
  // ★ カンニング防止：解答・解説を表示するまでは、コメントも見せない
  wrap.style.display = (cardCommentsCtx && isStudyAnswerShown() && list.length) ? '' : 'none';
  listEl.scrollTop = listEl.scrollHeight; // 新しいコメントが下なので、最新が見える位置から始める
}

function toggleCardCommentsAll() {
  cardCommentsExpanded = !cardCommentsExpanded;
  const ctx = cardCommentsCtx;
  const entry = ctx && cardCommentsCache[ctx.filename];
  renderCardComments((entry && entry.map[ctx.key]) || []);
}

function isStudyAnswerShown() {
  const p = document.getElementById('study-answer-panel');
  return !!(p && p.classList.contains('show'));
}

// 解答・解説が出ている間だけ投稿欄を出す（出ていない間は閲覧のみ）
function syncCardCommentComposer() {
  const composer = document.getElementById('cm-comments-composer');
  if (!composer) return;
  const canPost = !!cardCommentsCtx && isStudyAnswerShown();
  composer.style.display = canPost ? '' : 'none';
  if (!canPost && composer.contains(document.activeElement)) document.activeElement.blur(); // 隠れた入力欄にフォーカスを残さない
  document.getElementById('cm-comments').classList.toggle('pop', canPost);
  const _e = cardCommentsCtx && cardCommentsCache[cardCommentsCtx.filename];
  const _n = _e ? (_e.map[cardCommentsCtx.key] || []).length : 0;
  document.getElementById('cm-comments').style.display = (canPost && _n) ? '' : 'none';
  if (canPost && _n) { const _l = document.getElementById('cm-comments-list'); if (_l) _l.scrollTop = _l.scrollHeight; } // 表示した直後に最新が見える位置へ
}

function applyCardComments(ctx, list) {
  cardCommentsGen[ctx.filename] = (cardCommentsGen[ctx.filename] || 0) + 1;
  // 新規に作る場合は at:0（中身が不完全なので、次のカード切替で必ず取り直させる）
  const entry = cardCommentsCache[ctx.filename] || (cardCommentsCache[ctx.filename] = { at: 0, map: {} });
  entry.map[ctx.key] = list;
  if (cardCommentsCtx && cardCommentsCtx.filename === ctx.filename && cardCommentsCtx.key === ctx.key) {
    renderCardComments(list);
    syncCardCommentComposer();
  }
}

async function submitCardComment() {
  if (cardCommentsPosting) return;
  const ctx = cardCommentsCtx;
  const input = document.getElementById('cm-comments-input');
  const text = input.value.trim();
  if (!ctx || !text) return;
  const session = getLoginSession();
  if (!session || !session.session_token) return;
  cardCommentsPosting = true;
  const btn = document.getElementById('cm-comments-send');
  btn.disabled = true;
  try {
    const res = await fetch(API_BASE + 'add_card_comment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token, filename: ctx.filename, card_key: ctx.key, text }),
    });
    const data = await res.json();
    if (data.ok) {
      if (cardCommentsCtx && cardCommentsCtx.filename === ctx.filename && cardCommentsCtx.key === ctx.key) input.value = ''; // 投稿中に別カードへ移っていたら、そちらの書きかけは消さない
      cardCommentsExpanded = false;
      applyCardComments(ctx, data.comments || []);
    } else if (data.error === 'too_fast') {
      showCmAlert({ title: '連続投稿はできません', desc: '少し待ってからもう一度どうぞ。' });
    } else {
      showCmAlert({ title: 'コメントを送れませんでした', desc: '時間をおいてもう一度お試しください。' });
    }
  } catch (e) {
    showCmAlert({ title: 'コメントを送れませんでした', desc: '通信エラーです。' });
  } finally {
    cardCommentsPosting = false;
    btn.disabled = false;
  }
}

async function deleteCardComment(commentId) {
  const ctx = cardCommentsCtx;
  const session = getLoginSession();
  if (!ctx || !session || !session.session_token) return;
  try {
    const res = await fetch(API_BASE + 'delete_card_comment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: GUILD_ID, session_token: session.session_token, filename: ctx.filename, card_key: ctx.key, comment_id: commentId }),
    });
    const data = await res.json();
    if (data.ok) applyCardComments(ctx, data.comments || []);
  } catch (e) { /* 失敗しても学習は止めない */ }
}

// 解答パネルの表示/非表示に追従して投稿欄を切り替える
(function setupCardCommentObserver() {
  const panel = document.getElementById('study-answer-panel');
  if (!panel || typeof MutationObserver === 'undefined') return;
  new MutationObserver(syncCardCommentComposer).observe(panel, { attributes: true, attributeFilter: ['class'] });
})();

let revealWaiting = false; // 手書きの認識待ち中の二重押し防止
async function revealAnswer() {
  // ★ 手書きモードで認識が済んでいなければ、終わるまで「採点する」にスピナーを出して待つ
  if (studyHandwriting && typeof hwPending === 'function' && (hwPending() || (typeof hwRecognizeFailed === 'function' && hwRecognizeFailed()))) {
    if (revealWaiting) return;
    revealWaiting = true;
    const idx = studyIdx;
    const btn = document.getElementById('reveal-answer-btn');
    setBtnLoading(btn, true, '認識中…');
    try { await hwFlush(); } catch (e) {} finally { setBtnLoading(btn, false); revealWaiting = false; }
    if (idx !== studyIdx) return; // 待っている間に別のカードへ移っていたら採点しない
    // 認識に失敗して入力欄が空のままなら「未回答」で採点せず、手書きパッドを残してやり直し／直接入力を促す
    if (typeof hwRecognizeFailed === 'function' && hwRecognizeFailed()) return;
  }
  document.getElementById('study-answer-panel').classList.add('show'); { const _sb = document.querySelector('#screen-study .study-bottom'); if (_sb) _sb.scrollTop = 0; } // 解答が画面外に出ないよう先頭へ
  document.getElementById('study-reveal-bar').style.display = 'none';
  document.getElementById('study-nav').style.display = '';
  // ★ 追加：自動採点モードなら○×判定を行う（通常カードだけ。選択式・並び替えはそれぞれの採点処理がある）
  if (studyAutoGrade && cardType(studyCards[studyIdx]) === 'normal') gradeCurrentAnswer();
  // ★ 採点後は手書きパッドを畳む（大きい状態だと解答パネルと「次へ」が画面外に押し出されるため）
  if (studyHandwriting && typeof hwHide === 'function') hwHide();
  updateUnsureBtn();
}

// ★ 追加：自動採点まわりの処理
//   ─────────────────────────────────────────
//   入力欄の解答と正解テキストを正規化（前後の空白・全角スペースを除去し小文字化）して比較し、
//   一致していれば○正解、そうでなければ×不正解と判定する。
//   ×だった場合は自動で「わからない」にマークする（既にマーク済みなら何もしない）。
//   ○だった場合は既存の「わからない」マークを勝手に外したりはしない。
function normalizeAnswerText(s) {
  return (s || '').toLowerCase().replace(/[\s\u3000]/g, '');
}
function gradeCurrentAnswer() {
  const card = studyCards[studyIdx];
  if (!card) return;
  const inputEl = document.getElementById('study-answer-input');
  const input = inputEl ? inputEl.value : '';
  const correctText = studyReverse ? card.question : card.answer; // 自動採点は反転モードでは使わない想定だが念のため
  const normInput = normalizeAnswerText(input);
  const isCorrect = normInput !== '' && normInput === normalizeAnswerText(correctText);

  const result = document.getElementById('study-grade-result');
  const mark = document.getElementById('grade-mark');
  const userAnswerEl = document.getElementById('grade-user-answer');
  result.style.display = 'flex';
  result.className = 'study-grade-result ' + (isCorrect ? 'correct' : 'incorrect');
  mark.innerHTML = isCorrect ? '○ 正解' : (Icons.html('close', {size:14}) + ' 不正解');
  userAnswerEl.textContent = 'あなたの解答：' + (input.trim() ? input : '（未入力）');

  autoMarkUnsureForCard(card, isCorrect);
}

function updateUnsureBtn() {
  const card = studyCards[studyIdx]; if (!card) return;
  const key = cardKey(card);
  const deckId = card.__deckId || studyDeckId; // ★ フォルダプレイなら元デッキid
  const unsure = getUnsureSet(deckId);
  const btn = document.getElementById('unsure-btn');
  btn.textContent = 'わからない';
  btn.classList.toggle('marked', unsure.has(key));
}

function toggleUnsure() {
  const card = studyCards[studyIdx]; if (!card) return;
  const key = cardKey(card);
  const deckId = card.__deckId || studyDeckId; // ★
  const unsure = getUnsureSet(deckId);
  if (unsure.has(key)) unsure.delete(key); else unsure.add(key);
  saveUnsureSet(deckId, unsure);
  updateUnsureBtn();
}

// ★ 追加：カード編集モーダル（modal-card-edit）など、学習画面の上にモーダルが
//   開いている最中かどうかを判定する。モーダルは学習画面自体（.screen.active）を
//   切り替えずに上に重ねて表示されるため、モーダルが開いている間でも
//   document.querySelector('.screen.active')?.id は 'screen-study' のままになる。
//   ─────────────────────────────────────────────
//   （Android不具合の修正）問題ごとの編集画面（カード編集モーダル）を開いた状態で
//   左右のボタンを押すと、モーダルの裏にある学習画面のカードが進む／戻ってしまう
//   不具合があった。原因は、上記の理由でモーダルが開いていることを検知できておらず、
//   下の学習画面のカード送り（studyMove）がそのまま実行されてしまっていたため。
//   ここでカードを送る前に必ずモーダルが開いていないか確認するようにする。
function isStudyOverlayModalOpen() {
  return !!document.querySelector('[id^="modal-"].open');
}
// ★ 修正：editCurrentStudyCard は重複定義されていたため削除。
//   実体は上（reloadCardBeforeEdit の近く）で定義したものを使う。
function studyMove(dir) {
  if (isStudyOverlayModalOpen()) return; // ★ モーダルが開いている間は学習カードを進めない
  studyIdx += dir; renderStudyCard();
}

// ★ 追加：学習画面ヘッダーのシャッフルボタン用。進捗が戻るため、押す前に確認する。
//   （完了画面の「もう一度」は確認不要なので shuffleStudy() を直接呼ぶ）
async function confirmShuffleStudy() {
  const ok = await showCmConfirm({
    title: 'シャッフルしますか？',
    desc: 'カードの順番が入れ替わり、最初のカードから始まります。',
    okLabel: 'シャッフルする',
  });
  if (ok) shuffleStudy();
}

function shuffleStudy() {
  if (!cardSess && studyScreenActive()) startCardPlay(lastCardArgs.title, lastCardArgs.subject);
  for (let i=studyCards.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [studyCards[i],studyCards[j]]=[studyCards[j],studyCards[i]];
  }
  studyIdx = 0;
  // ★ 追加：クイズ過去問・多肢選択デッキは、シャッフル＝最初からやり直しとして
  //   これまでの正誤記録もリセットする（studyIdxを0に戻すのと同じ「やり直し」の意味）。
  //   ★ 変更：選択式・並び替えカードはどのデッキでも採点するので、常にリセットする。
  studyQuizAnswers = new Map();
  studyShuffled = true; // ★ 追加：シャッフル済み状態にする。以降の saveStudyProgress で保存され、
                        //   「続きから」で再開したときもこのシャッフル順のまま復元される。
  renderStudyTitle(); // ★ タイトルにシャッフル中を表示（studyShuffledは直前にtrueへ更新済み）
  document.getElementById('study-done').style.display    = 'none';
  document.getElementById('study-content').style.display = 'flex';
  renderStudyCard();
  saveStudyProgress(); // ★ 念のため即座に保存しておく（renderStudyCard内でも保存されるが二重に確実化）
}

document.addEventListener('keydown', e => {
  if (document.querySelector('.screen.active')?.id !== 'screen-study') return;
  // ★ 追加：カード編集モーダルなど、学習画面の上にモーダルが開いている間はショートカットを無効化する
  //   （モーダルは画面遷移扱いにならないため、上のチェックだけでは検知できない）
  if (isStudyOverlayModalOpen()) return;
  // ★ 追加：自動採点の解答入力欄にフォーカス中は、スペースキー等が入力できるようショートカットを無効化する
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key==='ArrowRight') studyMove(1);
  if (e.key==='ArrowLeft' && studyIdx>0) studyMove(-1);
  // ★ 追加：4択モード（クイズ過去問・多肢選択デッキ含む）で選択肢が表示されている
  //   カードは、スペースキーでの「答えを見る」（revealAnswer、テキスト入力前提の採点）
  //   を行わない。選択肢はボタンをクリックして答える（answerStudyChoice）ため。
  const curCard = studyCards[studyIdx];
  //   ★ 並び替えカードもチップのタップで答えるので同じ扱いにする。
  const inChoiceMode = !!(curCard && (currentStudyChoiceEntry(curCard) || isGradedOrderCard(curCard)));
  if (e.key===' ' && !inChoiceMode) { e.preventDefault(); revealAnswer(); }
});

// ── 画像 ─────────────────────────────
// アップロード時に長辺を IMG_MAX_DIMENSION にリサイズしJPEG圧縮する。
// GitHub Contents API（1ファイルあたり実用上1MB程度が上限）に収まりやすくするため。
const IMG_MAX_DIMENSION = 1280;
const IMG_JPEG_QUALITY  = 0.72;

// --- EXIFの回転情報を読み取る（スマホ写真が横倒しにならないようにするため） ---
function getExifOrientation(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xFFD8) return 1; // JPEGでない
  const length = view.byteLength;
  let offset = 2;
  while (offset + 4 <= length) {
    const marker = view.getUint16(offset, false);
    if (marker === 0xFFE1) {
      const segLength = view.getUint16(offset + 2, false);
      return readExifOrientation(view, offset + 4, segLength);
    } else if ((marker & 0xFF00) !== 0xFF00) {
      break;
    } else {
      offset += 2 + view.getUint16(offset + 2, false);
    }
  }
  return 1;
}
function readExifOrientation(view, start) {
  if (start + 10 > view.byteLength) return 1;
  if (view.getUint32(start, false) !== 0x45786966) return 1; // "Exif"
  const tiffOffset = start + 6;
  const little = view.getUint16(tiffOffset, false) === 0x4949;
  const firstIFDOffset = view.getUint32(tiffOffset + 4, little);
  const dirStart = tiffOffset + firstIFDOffset;
  if (dirStart + 2 > view.byteLength) return 1;
  const entries = view.getUint16(dirStart, little);
  for (let i = 0; i < entries; i++) {
    const entryOffset = dirStart + 2 + i * 12;
    if (entryOffset + 10 > view.byteLength) break;
    if (view.getUint16(entryOffset, little) === 0x0112) {
      return view.getUint16(entryOffset + 8, little);
    }
  }
  return 1;
}
// 1〜8のEXIF orientation値をcanvasの変形に変換する
function applyOrientationTransform(ctx, orientation, width, height) {
  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, width, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, width, height); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, height); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, height, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, height, width); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, width); break;
    default: break; // 1（回転なし）
  }
}
function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    // CSP の img-src が 'self' data: のみで blob: を許可していないため、
    // createObjectURL ではなく FileReader の data: URL で読み込む。
    const img = new Image();
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.onload  = () => {
      img.onload  = () => resolve(img);
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function compressImageFile(file) {
  let orientation = 1;
  if (file.type === 'image/jpeg') {
    try {
      const buf = await file.slice(0, 128 * 1024).arrayBuffer();
      orientation = getExifOrientation(buf);
    } catch(e) { orientation = 1; }
  }

  const img = await loadImageFromFile(file);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > IMG_MAX_DIMENSION || height > IMG_MAX_DIMENSION) {
    if (width >= height) { height = Math.round(height * IMG_MAX_DIMENSION / width); width = IMG_MAX_DIMENSION; }
    else { width = Math.round(width * IMG_MAX_DIMENSION / height); height = IMG_MAX_DIMENSION; }
  }

  const swapDims = orientation >= 5 && orientation <= 8; // 90°/270°回転の場合は縦横が入れ替わる
  const canvas = document.createElement('canvas');
  canvas.width  = swapDims ? height : width;
  canvas.height = swapDims ? width  : height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // 透過PNGがJPEG化で黒くならないよう白背景にする
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  applyOrientationTransform(ctx, orientation, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', IMG_JPEG_QUALITY);
}

let imgTarget = null;
const imgInput = document.getElementById('img-file-input');
// ★ 変更：デッキ編集画面の新規カード作成から呼ばれる場合
function addImage(t) { imgTarget=t; imgContext='editor'; imgInput.click(); }
// ★ 追加：カード編集モーダルから呼ばれる場合
function addModalImage(t) { imgTarget=t; imgContext='modal'; imgInput.click(); }

imgInput.addEventListener('change', async () => {
  const file = imgInput.files[0]; if (!file||!imgTarget) return;
  const target = imgTarget;
  const context = imgContext; // ★ 追加：どちらの画面から呼ばれたかを確定させておく
  imgInput.value = '';
  try {
    let dataUrl = await compressImageFile(file);
    // ★ 追加：追加前に切り抜き・印付けができるエディタを開く（キャンセルなら追加しない）。
    //   エディタのチャンクが読めない場合は、編集せずそのまま追加する。
    let editorReady = true;
    try { await loadChunkWithFeedback('imgedit', '/Cardmaker-imgedit.js'); } catch (e) { editorReady = false; }
    if (editorReady && window.cmEditImage) {
      const edited = await window.cmEditImage(dataUrl);
      if (!edited) return;
      dataUrl = edited;
    }
    if (context === 'modal') {
      editImgBuf[target].push(dataUrl);
      renderModalImgStrip(target);
    } else {
      imgBuf[target].push(dataUrl);
      renderImgStrip(target);
    }
  } catch(e) {
    await showCmAlert({ title: '画像の読み込みに失敗しました', desc: '別の画像で試してください。' });
  }
});
// ★ セキュリティ：renderImgList()と同じ理由（save_cardsはimgs_q/imgs_a/imgs_eの
//   中身を検証していないため、共有デッキ経由で他人が仕込んだ文字列が入りうる）で、
//   ここも`<img src="${b}">`のようなテンプレート文字列ではなく、削除ボタン込みで
//   DOM APIで組み立てる共通ヘルパーに統一する（imgBuf側はJS内で作った data: URL
//   しか入らないので実害は薄いが、editImgBuf側は既存カード＝他人の入力を
//   そのまま引き継ぐため、同じ描画関数を使い回すここでは常に安全な方だけ用意する）。
function renderImgThumbStrip(container, imgs, onRemove, onEdit) {
  container.innerHTML = '';
  imgs.forEach((b, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'img-thumb';
    const img = document.createElement('img');
    img.src = b;
    img.alt = '';
    img.addEventListener('click', () => openImgLightbox(img.src));
    const delBtn = document.createElement('button');
    delBtn.className = 'img-thumb-del';
    delBtn.innerHTML = Icons.html('close', {size:12}); // ★ Icons.jsの固定SVG（ユーザー入力を含まないため安全）
    delBtn.addEventListener('click', () => onRemove(i));
    wrap.appendChild(img);
    wrap.appendChild(delBtn);
    if (onEdit) {
      // 追加済みの画像も切り抜き・印付けで編集し直せる
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'img-thumb-del img-thumb-edit';
      editBtn.setAttribute('aria-label', '画像を編集');
      editBtn.innerHTML = Icons.html('edit', {size:11, color:'#fff'});
      editBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onEdit(i); });
      wrap.appendChild(editBtn);
    }
    container.appendChild(wrap);
  });
}
function renderImgStrip(k) {
  renderImgThumbStrip(document.getElementById('imgs-'+k), imgBuf[k], (i) => removeImg(k, i), (i) => editExistingImg(imgBuf[k], i, () => renderImgStrip(k)));
}
function removeImg(k,i) { imgBuf[k].splice(i,1); renderImgStrip(k); }

// ★ 追加：カード編集モーダル用の画像ストリップ描画・削除
function renderModalImgStrip(k) {
  renderImgThumbStrip(document.getElementById('modal-imgs-'+k), editImgBuf[k], (i) => removeModalImg(k, i), (i) => editExistingImg(editImgBuf[k], i, () => renderModalImgStrip(k)));
}
// 追加済みの画像をエディタで開き直し、確定したらその位置の画像を差し替える（キャンセルなら何もしない）
async function editExistingImg(arr, i, rerender) {
  try {
    await loadChunkWithFeedback('imgedit', '/Cardmaker-imgedit.js');
    if (!window.cmEditImage) throw new Error('editor');
    const src = arr[i];
    const edited = await window.cmEditImage(src);
    if (!edited) return;
    // エディタを開いている間に画像の削除などで番号がずれていても、元の画像を探して差し替える
    const idx = arr[i] === src ? i : arr.indexOf(src);
    if (idx < 0) return;
    arr[idx] = edited;
    rerender();
  } catch (e) {
    await showCmAlert({ title: '画像を編集できませんでした', desc: '画像が読み込めないか、編集機能を読み込めませんでした。' });
  }
}
function removeModalImg(k,i) { editImgBuf[k].splice(i,1); renderModalImgStrip(k); }


// ── モーダル ──────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function onOverlayClick(e,id) { if(e.target===document.getElementById(id)) closeModal(id); }

// ── 画像ライトボックス（タップで拡大表示） ──────
function openImgLightbox(src) {
  if (!src) return;
  lbReset();
  document.getElementById('img-lightbox-img').src = src;
  document.getElementById('img-lightbox').classList.add('open');
}
function closeImgLightbox() {
  document.getElementById('img-lightbox').classList.remove('open');
  document.getElementById('img-lightbox-img').src = '';
  lbReset();
}

// ★ ライトボックスの拡大縮小：指2本のピンチで拡大・縮小（指の位置を中心に）、拡大中は1本指でドラッグ移動、
//   ダブルタップで拡大/元に戻す。拡大していない状態でタップ（動かさず離す）すると閉じる。
//   マウス操作ではホイールでも拡大できる。
let lbScale = 1, lbX = 0, lbY = 0;
const lbPtrs = new Map();
let lbPinchStart = null, lbMoved = false, lbLastTap = 0, lbTapTimer = 0, lbCloseOnClick = false;
function lbClampPan() {
  const ov = document.getElementById('img-lightbox'), img = document.getElementById('img-lightbox-img');
  if (!ov || !img) return;
  const maxX = Math.max(0, (img.offsetWidth * lbScale - ov.clientWidth) / 2);
  const maxY = Math.max(0, (img.offsetHeight * lbScale - ov.clientHeight) / 2);
  lbX = Math.min(maxX, Math.max(-maxX, lbX));
  lbY = Math.min(maxY, Math.max(-maxY, lbY));
}
function lbApply() {
  const img = document.getElementById('img-lightbox-img');
  if (!img) return;
  if (lbScale <= 1) { lbScale = 1; lbX = 0; lbY = 0; img.style.transform = ''; img.style.willChange = ''; return; }
  lbClampPan();
  img.style.willChange = 'transform';
  img.style.transform = `translate(${lbX}px, ${lbY}px) scale(${lbScale})`;
}
function lbReset() {
  clearTimeout(lbTapTimer); lbTapTimer = 0; lbLastTap = 0;
  lbScale = 1; lbX = 0; lbY = 0; lbPtrs.clear(); lbPinchStart = null; lbMoved = false; lbApply();
}
// 指(fx,fy＝画面中心からの相対位置)を動かさないまま倍率を s1 にする
function lbZoomAt(s1, fx, fy) {
  s1 = Math.min(6, Math.max(1, s1));
  const r = s1 / lbScale;
  lbX = fx - (fx - lbX) * r; lbY = fy - (fy - lbY) * r;
  lbScale = s1;
  lbApply();
}
(function initLightboxZoom() {
  const ov = document.getElementById('img-lightbox');
  if (!ov) return;
  const center = () => { const r = ov.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const pts = () => [...lbPtrs.values()];
  const dist = () => { const [a, b] = pts(); return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = pts(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  ov.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.isPrimary && lbPtrs.size > 0) lbPtrs.clear(); // 取りこぼした古い指を掃除
    ov.setPointerCapture?.(e.pointerId);
    lbPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (lbPtrs.size === 1) { lbMoved = false; lbCloseOnClick = false; }
    if (lbPtrs.size === 2) { lbMoved = true; lbPinchStart = { d: dist() || 1, last: mid() }; }
  });
  ov.addEventListener('pointermove', e => {
    const p = lbPtrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (lbPtrs.size >= 2 && lbPinchStart) {
      const c = center(), m = mid(), d = dist();
      // 2本指の中点の移動ぶんだけ画像も動かし、倍率は指の距離の変化に合わせる
      lbX += m.x - lbPinchStart.last.x; lbY += m.y - lbPinchStart.last.y;
      lbZoomAt(lbScale * d / lbPinchStart.d, m.x - c.x, m.y - c.y);
      lbPinchStart = { d, last: m };
    } else if (lbPtrs.size === 1) {
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) lbMoved = true;
      if (lbScale > 1) { lbX += dx; lbY += dy; lbApply(); }
    }
  });
  const up = e => {
    const wasSingle = lbPtrs.size === 1 && lbPtrs.has(e.pointerId);
    lbPtrs.delete(e.pointerId);
    if (lbPtrs.size < 2) lbPinchStart = null;
    if (lbPtrs.size === 1) { const r = pts()[0]; r.sx = r.x; r.sy = r.y; }
    if (!wasSingle || e.type !== 'pointerup' || lbMoved) return;
    // 動かさずに離した＝タップ
    // ★ 拡大中でも、画像の外（黒い部分）をタップしたらすぐ閉じる
    const ir = document.getElementById('img-lightbox-img').getBoundingClientRect();
    if (e.clientX < ir.left || e.clientX > ir.right || e.clientY < ir.top || e.clientY > ir.bottom) {
      clearTimeout(lbTapTimer); lbTapTimer = 0; lbLastTap = 0;
      // ★ ここで消すと直後のclickが下の要素へ抜けるので、clickの側で閉じる
      lbCloseOnClick = true;
      return;
    }
    const now = Date.now();
    if (now - lbLastTap < 300) { // ダブルタップ：タップ位置を中心に拡大 ⇄ 元に戻す
      clearTimeout(lbTapTimer); lbTapTimer = 0; lbLastTap = 0;
      const c = center();
      if (lbScale > 1) lbZoomAt(1, 0, 0); else lbZoomAt(2.5, e.clientX - c.x, e.clientY - c.y);
    } else {
      lbLastTap = now;
      clearTimeout(lbTapTimer);
      lbTapTimer = setTimeout(() => { // ダブルタップにならなければ：拡大していなければ閉じる／拡大中は元に戻す
        lbTapTimer = 0; lbLastTap = 0;
        if (lbScale > 1) lbZoomAt(1, 0, 0); else closeImgLightbox();
      }, 300);
    }
  };
  ov.addEventListener('pointerup', up);
  ov.addEventListener('pointercancel', up);
  ov.addEventListener('click', e => { if (lbCloseOnClick && e.target === ov) { lbCloseOnClick = false; closeImgLightbox(); } });
  // ★ 右上の閉じるボタン（ピンチ・ドラッグ処理に奪われないよう、ポインタイベントはここで止める）
  const xb = document.getElementById('img-lightbox-close');
  if (xb) {
    ['pointerdown', 'pointerup'].forEach(t => xb.addEventListener(t, e => e.stopPropagation()));
    xb.addEventListener('click', e => { e.stopPropagation(); closeImgLightbox(); });
  }
  ov.addEventListener('lostpointercapture', e => { lbPtrs.delete(e.pointerId); if (lbPtrs.size < 2) lbPinchStart = null; });
  // iOSの古いバージョン・ホーム画面アプリでページ全体がピンチ拡大されるのを防ぐ保険
  ['gesturestart', 'gesturechange'].forEach(t => ov.addEventListener(t, e => e.preventDefault(), { passive: false }));
  ov.addEventListener('wheel', e => {
    e.preventDefault();
    const c = center();
    lbZoomAt(lbScale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - c.x, e.clientY - c.y);
  }, { passive: false });
})();

// ── ドロワー ──────────────────────────
// ★ 追加：ドロワーを開いた時点（＝まだどのページに行くか決める前）で、
//   他ページのJS/CSSをバックグラウンドで先読み（prefetch）しておく。
//   実際にメニューをタップしたときには既にブラウザキャッシュに入っている
//   ことが多く、体感の切り替え速度が上がる。一度実行したら再実行しない。
let _didPrefetchOtherPages = false;
function prefetchOtherPages() {
  if (_didPrefetchOtherPages) return;
  _didPrefetchOtherPages = true;
  [
    '/Plan.js',
    '/Timetable.js',
    '/StudyLog.js', '/StudyLog.css',
    '/Notice.js',
    '/ServiceInfo.js',
  ].forEach(href => {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href + (window.APP_VERSION ? '?v=' + encodeURIComponent(window.APP_VERSION) : '');   // 版付きURLでないと実際の読み込みと一致せず先読みが無駄になる
    document.head.appendChild(link);
  });
}

// ★ 追加：ドロワーのメニューをタップした瞬間に、読み込み中であることが
//   見た目にもすぐ伝わるよう、ページ遷移ローディングを即座に表示する
//   （実際のページ遷移はブラウザ標準の <a href> 遷移のまま。読み込みが
//   速いページならすぐ次のページに切り替わるので気づかない）。
document.querySelectorAll('.drawer-item[href]').forEach(a => {
  a.addEventListener('click', (e) => {
    // ★ 追加：今開いているページ自身の項目をタップした場合は、同じページへ
    //   わざわざ再遷移（リロード）せず、ドロワーを閉じるだけにする。
    if (a.classList.contains('active')) {
      e.preventDefault();
      closeDrawer();
      return;
    }
    const overlay = document.getElementById('page-nav-loading');
    if (overlay) overlay.classList.add('show');
  });
});

// ── バナー ────────────────────────────
// ★ iconHtml（Icons.html()/Icons.cmHtml()の戻り値）を渡すと、絵文字の
//   代わりに自作アイコンを先頭に添える。msg は常にこのファイル内の固定
//   文字列（呼び出し側にユーザー入力を渡す箇所は無い）なので、innerHTMLで
//   組み立てても安全。
function showBanner(msg, bg, color, iconHtml) {
  const banner = document.getElementById('save-ok-banner');
  banner.innerHTML = (iconHtml ? iconHtml + ' ' : '') + esc(msg);
  banner.style.background = bg;
  banner.style.color = color;
  banner.style.display = 'block';
  setTimeout(() => {
    banner.style.display = 'none';
    banner.style.background = '#dcfce7';
    banner.style.color = '#166534';
  }, 3500);
}

// ── チャンク（機能ごとに分割した追加JS）の読み込み ──────────
//   ★ 追加：Cardmaker.jsを丸ごと最初に読み込むと重いので、一覧表示に
//   最低限必要な部分（このファイル）だけをまず読み込み、検索など
//   すぐには使わない機能は別ファイルに分けて、初期表示が終わった後に
//   バックグラウンドで順番に読み込んでいく（使う/使わないにかかわらず、
//   1つ読み終わったら次、と順に読み進める）。
//   通常はユーザーがその機能を使う前に読み込みが終わっているはずだが、
//   万一間に合っていない状態でその機能が呼ばれても、loadChunk() が
//   読み込み完了まで待ってから続きを実行するので壊れない。
const _chunkPromises = {};
const _chunkDone = new Set(); // ★ 追加：既に読み込み完了したチャンク名（ローディング表示の要否判定用）
function loadChunk(name, src) {
  if (_chunkPromises[name]) return _chunkPromises[name];
  _chunkPromises[name] = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    // ★ キャッシュ対策：画面の版（Version.js が window.APP_VERSION に入れる）を付けて、版が変われば必ず取り直す
    s.src = src + (window.APP_VERSION ? '?v=' + encodeURIComponent(window.APP_VERSION) : '');
    s.onload = () => {
      _chunkDone.add(name); resolve();
      if (window.__verifyJs) window.__verifyJs();   // 後から読んだJSの版がHTMLと違えば自動リセット
    };
    s.onerror = () => {
      // ★ 失敗したPromiseをキャッシュしたままだと二度と読み直されないので破棄する
      delete _chunkPromises[name]; s.remove();
      reject(new Error('chunk load failed: ' + src));
    };
    document.head.appendChild(s);
  });
  return _chunkPromises[name];
}
// ★ 追加：まだ読み込み終わっていないチャンクを使おうとした場合だけ、
//   （通常は背景読み込みで既に終わっているので出番はまれ）ページ遷移
//   用と同じローディング表示を一時的に出しつつ待つ。タップしても
//   何も起きないように見える事故を防ぐための保険。
async function loadChunkWithFeedback(name, src) {
  if (_chunkDone.has(name)) return loadChunk(name, src);
  const overlay = document.getElementById('page-nav-loading');
  if (overlay) overlay.classList.add('show');
  try {
    await loadChunk(name, src);
  } finally {
    if (overlay) overlay.classList.remove('show');
  }
}
// ★ 一覧の初期表示が終わった後に呼ばれる（起動処理を参照）。
//   ここに載せたチャンクを順番に（1つ終わったら次を）読み込んでいく。
async function loadChunksInBackground() {
  const chunks = [
    ['search', '/Cardmaker-search.js'],
    ['listview', '/Cardmaker-listview.js'],
    ['csvimport', '/Cardmaker-csvimport.js'],
    ['cardreorder', '/Cardmaker-cardreorder.js'],
    ['handwriting', '/Cardmaker-handwriting.js'],
    ['imgedit', '/Cardmaker-imgedit.js'],
  ];
  for (const [name, src] of chunks) {
    try { await loadChunk(name, src); } catch (e) { console.warn('[cardmaker]', e); }
  }
}

// ── ユーティリティ ────────────────────
// ★ セキュリティ：&/</>だけでなく "/' もエスケープする（value="${esc(x)}"のような
//   属性値コンテキストでも安全に使えるようにするため。&quot;/&#39;はHTMLとして
//   描画されれば元の文字に戻るので、テキストとして使う箇所には影響しない）。
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
// ★ 追加：絵文字の代わりに自作アイコン（Icons.js）を使うため、これまで
//   .textContent = アイコン絵文字 + ユーザー入力（デッキ名・フォルダ名等）
//   としていた箇所をDOM APIで安全に組み立て直す共通ヘルパー。アイコン部分は
//   このファイル内の固定HTML（insertAdjacentHTMLで挿入）、テキスト部分は
//   textNodeとして追加するので、フォルダ名・デッキ名に何が入っていても
//   HTMLとしては解釈されない（保存型XSS対策、textContentの時と同じ安全性）。
function setIconText(el, iconHtml, text) {
  el.innerHTML = '';
  if (iconHtml) el.insertAdjacentHTML('beforeend', iconHtml);
  el.appendChild(document.createTextNode((iconHtml ? ' ' : '') + text));
}
// ★ 追加：プレイモード選択シートの説明欄（#play-mode-desc）を表示/非表示する共通ヘルパー。
//   textContentで入れるのでescは不要（デッキ名・フォルダ名と同じ安全性）。
function setPlayModeDesc(text) {
  const el = document.getElementById('play-mode-desc');
  if (text) { el.textContent = text; el.style.display = ''; }
  else { el.textContent = ''; el.style.display = 'none'; }
}
// ★ セキュリティ：問題・解答の画像は、直接APIを叩けば任意の文字列を
//   imgs_q/imgs_aへ入れられてしまう（save_cardsはこの中身を検証していない）。
//   `<img src="${s}">` のようにテンプレート文字列でHTMLを組み立てると、
//   sに " を含めるだけで属性の外へ抜けてXSSになるため、必ずDOMのsrc
//   プロパティへ代入する（この方法なら中身が何であってもHTMLとしては解釈されない）。
function renderImgList(container, imgs) {
  container.innerHTML = '';
  (imgs || []).forEach(s => {
    const img = document.createElement('img');
    img.src = s;
    img.alt = '';
    img.addEventListener('click', () => openImgLightbox(img.src));
    container.appendChild(img);
  });
}
function autoResize(el) { el.style.height='auto'; el.style.height=el.scrollHeight+'px'; }
function shake(id) {
  const el=document.getElementById(id); el.style.borderColor='#EF4444'; el.focus();
  setTimeout(()=>el.style.borderColor='',700);
}

// ★ 追加：ボタンにローディング状態（スピナー表示＋押せなくする）をトグルするユーティリティ。
//   ─────────────────────────────────────────
//   「作成」ボタンなどを押した際、サーバー通信が終わるまで見た目が何も
//   変わらず「本当に押せたのか」分かりにくいという問題を解消するために使う。
//   loading=true の間、ボタンの元の中身は data-orig-html に退避しておき、
//   loading=false に戻すときに復元する。
function setBtnLoading(btn, loading, loadingText) {
  if (!btn) return;
  if (loading) {
    if (btn.dataset.origHtml === undefined) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('btn-loading');
    btn.innerHTML = `<span class="btn-spinner"></span>${loadingText ? esc(loadingText) : ''}`;
  } else {
    btn.disabled = false;
    btn.classList.remove('btn-loading');
    if (btn.dataset.origHtml !== undefined) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}

// ============================================================
//  ★ 入力チェック：バグ・表示崩れ・不正な符号位置になりやすい文字を弾く
//  ─────────────────────────────────────────────
//  ・①②③ ㈱㈲㈹ ㍾㍽㎜㎡ などの「機種依存文字」は許可（見た目が出るため）。
//  ・弾くのは主に次の3種類：
//    1) 制御文字（RLO/LROなどの双方向制御・Unicodeタグ文字など）
//    2) 見た目に何も表示されないが実害の大きい文字
//       （ゼロ幅スペース／Word Joiner／BOMなど）
//    3) 壊れた符号位置（孤立サロゲート・非文字コードポイント）
//       → GitHub等でエラーになったり読み込めなくなったりする原因
// ============================================================

// 私用領域（PUA）・非文字コードポイント（Unicode仕様上「文字として未定義」の符号位置）
const BUG_CHAR_RANGES = [
  [0xE000, 0xF8FF],   // 私用領域（外字・gaiji。フォント依存で環境ごとに表示が変わる/崩れる）
  [0xFDD0, 0xFDEF],   // 非文字コードポイント（Unicodeで予約された「文字ではない」符号位置）
];
const BUG_CHAR_CODES = new Set([0xFFFE, 0xFFFF]); // 非文字コードポイント（BMP末尾）

// ── 非表示Unicode文字（見た目に出ない・不正な文字順を偽装できる文字） ──
// ・U+200D（ZWJ）と異体字セレクタ（VS1-16 / VS17-256）は、結合絵文字
//   （👨‍👩‍👧‍👦など）や日本語の異体字シーケンス（IVS）で正規に使われるため対象外とする。
const INVISIBLE_CHAR_RANGES = [
  [0x200B, 0x200C], // ゼロ幅スペース、ZWNJ（※200Dは含まない＝ZWJは許可）
  [0x2060, 0x2064], // Word Joiner、不可視の演算子記号など
  [0x2066, 0x2069], // 双方向テキストの分離文字（LRI/RLI/FSI/PDI）
  [0x202A, 0x202E], // 双方向テキストの埋め込み・上書き（LRE/RLE/PDF/LRO/RLO）
  [0xE0000, 0xE007F], // Unicodeタグ文字（見えないままテキストを埋め込める）
];
const INVISIBLE_CHAR_CODES = new Set([0x00AD, 0x180E, 0xFEFF]); // ソフトハイフン／モンゴル母音分離符／BOM

function isAllowedInvisible(cp) {
  if (cp === 0x200D) return true; // ZWJ（絵文字結合）
  if (cp >= 0xFE00 && cp <= 0xFE0F) return true; // VS1-16（異体字・絵文字表示指定）
  if (cp >= 0xE0100 && cp <= 0xE01EF) return true; // VS17-256（IVS用）
  return false;
}

// 文字列中の「バグ文字」だけを重複なく抽出して返す（無ければ空配列）
function findBugChars(str) {
  if (!str) return [];
  const found = [];
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    if (isAllowedInvisible(cp)) continue;
    const isCtrl   = cp < 0x20 && ch !== '\t' && ch !== '\n' && ch !== '\r';
    const isDel    = cp === 0x7F;
    const isLoneSg = cp >= 0xD800 && cp <= 0xDFFF; // 孤立サロゲート（壊れた絵文字等）
    const isRange  = BUG_CHAR_RANGES.some(([s, e]) => cp >= s && cp <= e) || BUG_CHAR_CODES.has(cp);
    const isInvis  = INVISIBLE_CHAR_RANGES.some(([s, e]) => cp >= s && cp <= e) || INVISIBLE_CHAR_CODES.has(cp);
    if ((isCtrl || isDel || isLoneSg || isRange || isInvis) && !found.includes(ch)) found.push(ch);
  }
  return found;
}

// 該当文字があれば自前アラートで警告して true（＝入力NG）を返す
async function warnIfBugChars(str, fieldId) {
  const bad = findBugChars(str);
  if (bad.length === 0) return false;
  await showCmAlert({
    title: '使用できない文字が含まれています',
    desc: '見た目に表示されない特殊な制御文字（ゼロ幅スペース・文字方向の制御文字など）や、\n'
        + '壊れた文字コード・未定義の符号位置は、他の端末や外部サービスで\n'
        + 'エラーや文字化けの原因になるため使用できません。\n\n'
        + `該当文字：${bad.join(' ')}\n\nお手数ですが該当箇所を削除・打ち直してください。`,
  });
  if (fieldId) shake(fieldId);
  return true;
}

// ============================================================
//  ★ 追加：理数モード（分数・ルートを「教科書と同じ普通の見た目」で入力・表示する）
//  ─────────────────────────────────────────────
//  ・入力欄（問題文・解答など）そのものには、常に「√(4)」「(3)/(4)」のような
//    読みやすい簡易記法だけを表示・保存する。\(\sqrt{4}\) のような生のLaTeX記法を
//    ユーザーの目に触れさせることは一切しない。
//  ・実際にきれいな見た目（分数の横線、根号が伸びるルートなど）で描画したい瞬間
//    （理数モードのプレビュー欄・プレイ画面）だけ、simpleMathToLatexで内部的に
//    LaTeXへ変換してからKaTeXに渡す。保存されるデータ自体は最後まで簡易記法のまま。
//  ・既に「\(\sqrt{...}\)」のような旧形式（生LaTeX）で保存済みの既存カードも、
//    simpleMathToLatexではパターンが一致しないためそのまま素通りし、
//    今まで通りKaTeXで正しく描画される（後方互換）。
//  ・上付き・下付き文字は保存・入力欄ではUnicode文字のまま。描画時だけ
//    simpleMathToLatex がKaTeXの上付き/下付きに変換し、高さを揃える。
//  ・下付きの英字（a b c x y z）はUnicodeに無い文字（b c y z）があるため、
//    簡易記法「_(b)」で保存し、描画時に simpleMathToLatex が KaTeX の下付きに変換する。
//  ・ベクトルは簡易記法「→(a)」「→(AB)」で保存し、描画時に KaTeX の
//    \overrightarrow（中身の幅に合わせて伸びる矢印）に変換する。
// ============================================================

// 文字列 s の位置 openIdx にある '(' に対応する ')' の位置を返す（ネスト対応）。見つからなければ -1。
function findMatchingParen(s, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// 位置 i から始まる下付き記法「_(英数字や+-)」にマッチすれば { inner, end } を返す。
// 「snake_case(x)」のような普通の文章を誤変換しないよう、中身は英数字・+・-のみに限る。
function matchSubscriptAt(s, i) {
  if (s[i] !== '_' || s[i+1] !== '(') return null;
  const close = s.indexOf(')', i + 2);
  if (close === -1) return null;
  const inner = s.slice(i + 2, close);
  if (!/^[A-Za-z0-9+\-]+$/.test(inner)) return null;
  return { inner, end: close + 1 };
}

// 位置 i から始まるベクトル記法「→(英数字)」にマッチすれば { inner, end } を返す。
// 「反応→(加熱)」のような普通の文章を誤変換しないよう、中身は英数字・'（プライム）と
// 下付き記法 _(1) だけに限る（→(a_(1)) のような添字付きベクトルは使える）。
function matchVectorAt(s, i) {
  if (s[i] !== '→' || s[i+1] !== '(') return null;
  const close = findMatchingParen(s, i + 1);
  if (close === -1) return null;
  const inner = s.slice(i + 2, close);
  if (!/^(?:[A-Za-z0-9']|_\([A-Za-z0-9+\-]+\))+$/.test(inner)) return null;
  return { inner, end: close + 1 };
}

// simpleMathToLatexの内部再帰用：\( \) を付けない「素の」LaTeXへの変換。
// √の中に分数がある等、ネストした数式の内側で使う（KaTeXの引数の中に\(\)を
// 再度差し込むと壊れるため、ネスト部分には区切り記号を付けない）。
// Unicodeの上付き・下付き文字（² ³ ⁴ ₁ など）は、フォントによって字ごとに高さがバラバラに
// なる（¹²³は別フォントから描画されるため）。描画時はKaTeXの上付き/下付きに揃えて高さを統一する。
const UNI_SUPSUB = {};
(function () {
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ⁽⁾', supA = '0123456789+-n()';
  const sub = '₀₁₂₃₄₅₆₇₈₉₊₋₍₎', subA = '0123456789+-()';
  for (let k = 0; k < sup.length; k++) UNI_SUPSUB[sup[k]] = ['^', supA[k]];
  for (let k = 0; k < sub.length; k++) UNI_SUPSUB[sub[k]] = ['_', subA[k]];
})();
// 位置 i から同じ種類（上付き/下付き）のUnicode文字が続く範囲を { latex, end } で返す。
function matchUniSupSubAt(s, i) {
  const f = UNI_SUPSUB[s[i]];
  if (!f) return null;
  let j = i, body = '';
  while (j < s.length && UNI_SUPSUB[s[j]] && UNI_SUPSUB[s[j]][0] === f[0]) { body += UNI_SUPSUB[s[j]][1]; j++; }
  return { latex: `{}${f[0]}{${body}}`, end: j };
}

function simpleMathToLatexRaw(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    if ((s[i] === '√' || s[i] === '∛') && s[i+1] === '(') {
      const isCube = s[i] === '∛';
      const closeIdx = findMatchingParen(s, i+1);
      if (closeIdx !== -1) {
        const inner = simpleMathToLatexRaw(s.slice(i+2, closeIdx));
        out += isCube ? `\\sqrt[3]{${inner}}` : `\\sqrt{${inner}}`;
        i = closeIdx + 1;
        continue;
      }
    }
    if (s[i] === '(') {
      const closeIdx = findMatchingParen(s, i);
      if (closeIdx !== -1 && s[closeIdx+1] === '/' && s[closeIdx+2] === '(') {
        const closeIdx2 = findMatchingParen(s, closeIdx+2);
        if (closeIdx2 !== -1) {
          const num = simpleMathToLatexRaw(s.slice(i+1, closeIdx));
          const den = simpleMathToLatexRaw(s.slice(closeIdx+3, closeIdx2));
          out += `\\frac{${num}}{${den}}`;
          i = closeIdx2 + 1;
          continue;
        }
      }
    }
    // ベクトル →(a)
    const vecM = matchVectorAt(s, i);
    if (vecM) { out += `\\overrightarrow{${simpleMathToLatexRaw(vecM.inner)}}`; i = vecM.end; continue; }
    // 下付き _(b)
    const subM = matchSubscriptAt(s, i);
    if (subM) { out += `_{${subM.inner}}`; i = subM.end; continue; }
    const uniM = matchUniSupSubAt(s, i);
    if (uniM) { out += uniM.latex; i = uniM.end; continue; }
    out += s[i];
    i++;
  }
  return out;
}

// 簡易記法（√(...) ・ ∛(...) ・ (分子)/(分母)）を、KaTeXが描画できるLaTeX記法へ変換する。
// 内側にネストした数式（√の中に分数がある等）も再帰的に変換する。
// 該当するパターンが無い部分（旧形式の生LaTeXや、普通の文章）はそのまま素通しする。
function simpleMathToLatex(raw) {
  if (raw == null) return '';
  const s = String(raw);
  let out = '';
  let i = 0;
  while (i < s.length) {
    // 旧形式の生LaTeX \( ... \) は中身を一切変換せずそのまま通す（入れ子の \( でKaTeXが壊れるのを防ぐ）
    if (s[i] === '\\' && s[i+1] === '(') {
      const endIdx = s.indexOf('\\)', i + 2);
      if (endIdx !== -1) { out += s.slice(i, endIdx + 2); i = endIdx + 2; continue; }
    }
    // √(...) ・ ∛(...)
    if ((s[i] === '√' || s[i] === '∛') && s[i+1] === '(') {
      const isCube = s[i] === '∛';
      const closeIdx = findMatchingParen(s, i+1);
      if (closeIdx !== -1) {
        const inner = simpleMathToLatexRaw(s.slice(i+2, closeIdx));
        out += isCube ? `\\(\\sqrt[3]{${inner}}\\)` : `\\(\\sqrt{${inner}}\\)`;
        i = closeIdx + 1;
        continue;
      }
    }
    // (分子)/(分母)
    if (s[i] === '(') {
      const closeIdx = findMatchingParen(s, i);
      if (closeIdx !== -1 && s[closeIdx+1] === '/' && s[closeIdx+2] === '(') {
        const closeIdx2 = findMatchingParen(s, closeIdx+2);
        if (closeIdx2 !== -1) {
          const num = simpleMathToLatexRaw(s.slice(i+1, closeIdx));
          const den = simpleMathToLatexRaw(s.slice(closeIdx+3, closeIdx2));
          out += `\\(\\frac{${num}}{${den}}\\)`;
          i = closeIdx2 + 1;
          continue;
        }
      }

    }
    // ベクトル →(a)
    const vecM = matchVectorAt(s, i);
    if (vecM) { out += `\\(\\overrightarrow{${simpleMathToLatexRaw(vecM.inner)}}\\)`; i = vecM.end; continue; }
    // 下付き _(b)
    const subM = matchSubscriptAt(s, i);
    if (subM) { out += `\\(_{${subM.inner}}\\)`; i = subM.end; continue; }
    const uniM = matchUniSupSubAt(s, i);
    if (uniM) { out += `\\(${uniM.latex}\\)`; i = uniM.end; continue; }
    out += s[i];
    i++;
  }
  return out;
}

// 生のテキスト（√(4)のような簡易記法、または旧形式の\(\frac{}{}\)なども含む）を、
// 指定要素に「普通の数式の見た目」で描画する。
// KaTeXが読み込めていない場合（オフライン等）は記法そのままの文章として表示する。
function setMathText(el, raw) {
  if (!el) return;
  // KaTeXが読み込めない場合は、変換後の生LaTeXではなく元の文字列をそのまま表示する
  el.textContent = window.renderMathInElement ? simpleMathToLatex(raw || '') : (raw || '');
  if (window.renderMathInElement) {
    try {
      renderMathInElement(el, {
        delimiters: [{ left: '\\(', right: '\\)', display: false }],
        throwOnError: false,
      });
    } catch (e) { /* 描画に失敗しても元のプレーンテキストのまま表示される */ }
  }
}

// 一覧などの1行プレビュー（改行・スタック表示ができない場所）用に、
// 記法をできるだけ読みやすいプレーンテキストへ変換する簡易版。
// ★ 新形式（√(4)など）は既にそのまま読みやすい形なので無変換で素通しし、
//   旧形式（\(\sqrt{4}\)など）だけをここで読みやすい形へ変換する。
const MATH_SUP_MAP = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','n':'ⁿ'};
const MATH_SUB_MAP = {'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋'};
function mathToPlainText(raw) {
  if (raw == null) return '';
  let s = String(raw);
  s = s.replace(/\\\(|\\\)/g, '');
  s = s.replace(/\\sqrt\[(.*?)\]\{([^{}]*)\}/g, (m, n, a) => `${n}√(${a})`);
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, (m, a) => `√(${a})`);
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (m, a, b) => `(${a})/(${b})`);
  }
  s = s.replace(/\^\{([^{}]*)\}/g, (m, a) => a.length === 1 && MATH_SUP_MAP[a] ? MATH_SUP_MAP[a] : `^${a}`);
  s = s.replace(/_\{([^{}]*)\}/g, (m, a) => a.length === 1 && MATH_SUB_MAP[a] ? MATH_SUB_MAP[a] : `_${a}`);
  return s;
}

// ★ 追加：検索の「多少の表記ゆれ」を許容するための正規化。
//   ・Unicode正規化(NFKC)で全角/半角の違いを吸収
//   ・カタカナ→ひらがなに変換して、ひらがな/カタカナの違いを無視
//   ・大文字/小文字を無視
//   ・空白（半角・全角）を無視
//   元々Cardmaker-search.js（単語検索）だけのローカル関数だったが、
//   「一覧で見る」画面内の検索（Cardmaker-listview.js）でも同じ正規化を
//   使いたいため、両チャンクから確実に参照できるコア（Cardmaker.js）側へ移した。
function normalizeForSearch(s) {
  if (!s) return '';
  let t = String(s).normalize('NFKC').toLowerCase();
  t = t.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)); // カタカナ→ひらがな
  t = t.replace(/[\s　]+/g, ''); // 半角・全角の空白を除去
  return t;
}

// 学習画面など「編集ではなく表示するだけ」の場所で使う簡易表示用ヘルパー。
// KaTeXでの本描画はせず、mathToPlainTextで変換した崩れない文字列をそのまま入れる。
function setSimpleMathText(el, raw) {
  if (!el) return;
  el.textContent = mathToPlainText(raw);
}

const MATH_PAD_HTML = (function(){
  const supKeys = ['⁰','¹','²','³','⁴','⁵','⁶','⁷','⁸','⁹','⁺','⁻','⁽','⁾','ⁿ'];
  // ★ 追加：下付きの文字 a b c x y z。Unicodeに下付きの無い b c y z は表示できないため、
  //   Unicodeには b c y z の下付き文字が無いため、分数・√と同じ簡易記法「_(b)」で挿入する
  //   （保存データは簡易記法のまま。プレイ画面などでは simpleMathToLatex が
  //   KaTeX の下付きに変換して描画する）。
  const subLetterKeys = ['a', 'b', 'c', 'x', 'y', 'z'].map(l => ({
    ch: `_(${l})`, label: `<span class="math-sub-letter">${l}</span>`,
  }));
  const subKeys = ['₀','₁','₂','₃','₄','₅','₆','₇','₈','₉','₊','₋','₍','₎'];
  const symKeys = ['±','∓','×','÷','≤','≥','≠','≈','∞','π','θ','°','∑','∫'];
  const keyBtn = c => `<button type="button" class="math-key" data-ch="${c}">${c}</button>`;
  const letterKeyBtn = k => `<button type="button" class="math-key" data-ch="${k.ch.replace(/"/g, '&quot;')}">${k.label}</button>`;
  return `
    <div class="math-pad-header">
      <span class="math-pad-title">${Icons.cmHtml('tally', {size:15})} 理数モード</span>
      <button type="button" class="math-pad-close" onclick="toggleMathPad(this.closest('.math-pad').id)" aria-label="閉じる">${Icons.html('close', {size:16})}</button>
    </div>
    <div class="math-pad-body">
      <div class="math-preview-label">プレビュー</div>
      <div class="math-preview"></div>
      <div class="math-row math-row-struct">
        <span class="math-row-label">分数・ルート・ベクトル（教科書と同じ見た目で表示されます）</span>
        <button type="button" class="math-key math-key-wide" data-action="frac">分数<span class="math-key-hint">(a)/(b)</span></button>
        <button type="button" class="math-key" data-action="sqrt">√</button>
        <button type="button" class="math-key" data-action="cbrt">∛</button>
        <button type="button" class="math-key math-key-wide" data-action="vec">ベクトル<span class="math-key-hint">→(a)</span></button>
      </div>
      <div class="math-row math-row-sup">
        <span class="math-row-label">上付き文字（乗数など）</span>
        ${supKeys.map(keyBtn).join('')}
      </div>
      <div class="math-row math-row-sub">
        <span class="math-row-label">下付き文字（添字など）</span>
        ${subKeys.map(keyBtn).join('')}
        ${subLetterKeys.map(letterKeyBtn).join('')}
      </div>
      <div class="math-row math-row-sym">
        <span class="math-row-label">記号</span>
        ${symKeys.map(keyBtn).join('')}
      </div>
      <div class="math-pad-tip">${Icons.html('hint', {size:16})} 分数・ルート・ベクトルは、数字や文字を選択してからボタンを押すとその部分が中に入ります。</div>
    </div>`;
})();

function initMathPads() {
  document.querySelectorAll('.math-pad').forEach(pad => {
    if (pad.dataset.built) return;
    pad.innerHTML = MATH_PAD_HTML;
    pad.dataset.built = '1';
    const target  = document.getElementById(pad.dataset.target);
    const preview = pad.querySelector('.math-preview');
    if (target && preview) {
      const update = () => setMathText(preview, target.value);
      target.addEventListener('input', update);
      pad._mathUpdate = update;
    }
    if (target) attachInlineSimplePreview(target);
  });
}

// ★ 追加：問題文・解答などの入力欄（ta-q / modal-edit-q など）そのものの直下に、
//   \(\sqrt{}\) のような生のLaTeX記法ではなく「√()」のような読みやすい簡易表示を
//   常時プレビューする。理数記号パレットをわざわざ開かなくても、入力欄を
//   見ただけでどんな数式になっているかがひと目でわかるようにするため。
//   （教科書と同じ本格的な見た目のプレビューは、既存の理数モードパレット内の
//   プレビューが担当するので、ここでは崩れない軽量なテキスト表示にとどめる）
function attachInlineSimplePreview(target) {
  if (!target || target.dataset.simplePreviewAttached) return;
  target.dataset.simplePreviewAttached = '1';
  const preview = document.createElement('div');
  preview.className = 'math-inline-simple-preview';
  preview.style.cssText = 'margin-top:4px;padding:2px 0;font-size:13px;color:var(--text-secondary,#888);white-space:pre-wrap;word-break:break-word;';
  target.insertAdjacentElement('afterend', preview);
  const update = () => {
    const plain = mathToPlainText(target.value);
    // 数式記法を含んでいない（＝普通の文章のまま）場合は、二重表示を避けるため何も出さない
    preview.textContent = plain === target.value ? '' : plain;
  };
  target.addEventListener('input', update);
  update();
}

// 単純な1文字挿入（選択範囲があればそこを置き換える＝ふつうの文字入力と同じ挙動）
function mathInsertChar(el, ch) {
  const start = el.selectionStart != null ? el.selectionStart : el.value.length;
  const end   = el.selectionEnd   != null ? el.selectionEnd   : el.value.length;
  el.value = el.value.slice(0, start) + ch + el.value.slice(end);
  const pos = start + ch.length;
  el.focus();
  el.setSelectionRange(pos, pos);
  autoResize(el);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

// 「囲み挿入」。選択範囲があればそれを openStr/closeStr で囲み、無ければ間にカーソルを置く。
// √・∛はこれ一本で、それぞれ \( \) ごと自己完結した数式として挿入される。
function mathInsertWrap(el, openStr, closeStr) {
  const start = el.selectionStart != null ? el.selectionStart : el.value.length;
  const end   = el.selectionEnd   != null ? el.selectionEnd   : el.value.length;
  const sel = el.value.slice(start, end);
  el.value = el.value.slice(0, start) + openStr + sel + closeStr + el.value.slice(end);
  const pos = sel ? (start + openStr.length + sel.length + closeStr.length) : (start + openStr.length);
  el.focus();
  el.setSelectionRange(pos, pos);
  autoResize(el);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

// 分数専用：選択範囲を分子にして (分子)/(分母) という読みやすい記法を作る。
// 選択があれば分母側にカーソルを、無ければ分子側にカーソルを置く。
function mathInsertFraction(el) {
  const start = el.selectionStart != null ? el.selectionStart : el.value.length;
  const end   = el.selectionEnd   != null ? el.selectionEnd   : el.value.length;
  const sel = el.value.slice(start, end);
  const prefix = '(';
  const middle = `${sel})/(`;
  const suffix = ')';
  el.value = el.value.slice(0, start) + prefix + middle + suffix + el.value.slice(end);
  const numPos = start + prefix.length;
  const denPos = start + prefix.length + middle.length;
  const pos = sel ? denPos : numPos;
  el.focus();
  el.setSelectionRange(pos, pos);
  autoResize(el);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

// パレットの表示・非表示を切り替える（ボタン側の onclick から呼ばれる）
// 開いたときは対応する切り替えボタン（data-btn で紐付け）もハイライトし、プレビューも更新する
function toggleMathPad(padId) {
  const pad = document.getElementById(padId);
  if (!pad) return;
  const opening = pad.style.display !== 'block';
  pad.style.display = opening ? 'block' : 'none';
  const btn = pad.dataset.btn ? document.getElementById(pad.dataset.btn) : null;
  if (btn) btn.classList.toggle('math-btn-active', opening);
  if (opening && pad._mathUpdate) pad._mathUpdate();
}

// ボタンタップは1か所に委任して処理（パレットは複数箇所に存在するため）
document.addEventListener('click', function(e) {
  const btn = e.target.closest('.math-key');
  if (!btn) return;
  const pad = btn.closest('.math-pad');
  if (!pad) return;
  const target = document.getElementById(pad.dataset.target);
  if (!target) return;
  switch (btn.dataset.action) {
    case 'frac': mathInsertFraction(target); break;
    case 'sqrt': mathInsertWrap(target, '√(', ')'); break;
    case 'cbrt': mathInsertWrap(target, '∛(', ')'); break;
    case 'vec':  mathInsertWrap(target, '→(', ')'); break;
    default:     mathInsertChar(target, btn.dataset.ch || '');
  }
});

initMathPads();

// ── 起動 ──────────────────────────────
// ★ 修正：以前は renderDeckList()（サーバーからの取得を待つ非同期処理）が
//   完了してから initPickModeFromUrl() を呼んでいたため、通信が遅い環境では
//   「?pick=quiz で開いたのに、選択モードに切り替わるまでの間だけ通常の
//   デッキ一覧（▶ プレイボタン付き）が表示され、その間にタップすると
//   普通のデッキプレイ画面が開いてしまう」不具合があった。
//   pickMode の判定・renderDeckListUI() 自体はローカルキャッシュの
//   decks/folders（763行目・260行目で既に読み込み済み）だけで完結できるため、
//   renderDeckList() を待たず先に呼び、最初の描画から選択モードにしておく。
initPickModeFromUrl();
renderDeckList().then(() => { jumpToDeckFromUrl(); startTestPrepPlayFromUrl(); });
// ★ テスト対策ページ（TestPrep.html）から ?tpplay=1 で来たら、範囲のデッキをまとめてプレイ画面へ
//   （渡し物は sessionStorage 'tpPlay' = {id, name, filenames}。サイト内の同一端末のみで使う）
function startTestPrepPlayFromUrl() {
  const p = new URLSearchParams(location.search);
  if (p.get('tpplay') !== '1') return;
  history.replaceState(null, '', location.pathname + location.hash);
  let v = null;
  try { v = JSON.parse(sessionStorage.getItem('tpPlay') || 'null'); sessionStorage.removeItem('tpPlay'); } catch (e) {}
  if (!v || !Array.isArray(v.filenames) || !v.filenames.length) return;
  const id = 'tp:' + String(v.id || '').slice(0, 80);
  virtualPlays.set(id, { name: String(v.name || 'テスト範囲').slice(0, 60), filenames: v.filenames.filter(f => typeof f === 'string') });
  openFolderPlayMode(id);
}
loadChunksInBackground(); // ★ 追加：初期表示をブロックせず、残りの機能チャンクを裏で順に読み込む
prefetchOtherPages(); // ★ 追加：メニューを開くのを待たず、初期表示後に自動で他ページを裏で先読み

// ===== Discord通知からのディープリンク対応 =====
// ★ 追加：通知メッセージのリンク（例: Cardmaker.html?deck=set_xxxx.json）から
//   開かれた場合、そのデッキがあるフォルダまで自動で移動し、該当デッキを
//   ハイライト表示して分かりやすくする。
//   ・renderDeckList() で最新のdecks/foldersを取得し終えた後に実行する
//     （まだ取得前だと該当デッキが見つからず何もできないため）。
//   ・一度処理したら history.replaceState で ?deck= をURLから消しておき、
//     その後リロードしたり通知を再度開いたりしても毎回飛ばないようにする。
// ★ 修正：以前は ?deck= を読んだ瞬間にURLから消していたため、その時点で一覧の取得が
//   間に合っていない／失敗していると、二度とそのデッキへ飛べなくなっていた。
//   ・飛び先は localStorage（15分だけ有効）にも控え、見つかって飛べるまで消さない。
//   ・ログイン画面を経由してURLの ?deck= が失われた場合も、控えから復元できる。
//   ・デッキ一覧を取得し直すたび（checkCardsUpdate）にも再挑戦する。
const DECK_LINK_KEY = 'cm_pending_deck_link';
const DECK_LINK_TTL = 15 * 60 * 1000;
function readPendingDeckLink() {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('deck');
  if (fromUrl) {
    try { localStorage.setItem(DECK_LINK_KEY, JSON.stringify({ f: fromUrl, t: Date.now() })); } catch (e) {}
    history.replaceState(null, '', location.pathname + location.hash);
    return fromUrl;
  }
  try {
    const v = JSON.parse(localStorage.getItem(DECK_LINK_KEY));
    if (v && v.f && Date.now() - v.t < DECK_LINK_TTL) return v.f;
    localStorage.removeItem(DECK_LINK_KEY);
  } catch (e) {}
  return null;
}
// ★ ログイン画面へ飛ばされる前に、?deck= を控えておく（Login側で失われても復元できるように）
(function stashDeckLinkEarly() {
  try {
    const f = new URLSearchParams(location.search).get('deck');
    if (f) localStorage.setItem(DECK_LINK_KEY, JSON.stringify({ f, t: Date.now() }));
  } catch (e) {}
})();

async function jumpToDeckFromUrl() {
  const targetFilename = readPendingDeckLink();
  if (!targetFilename) return;

  const deck = decks.find(d => d.filename === targetFilename);
  if (!deck) return; // まだ見つからない：控えは残すので、次の一覧取得時に再挑戦する
  // フォルダ内のデッキは、フォルダ一覧も読み込めてからでないと移動できない
  // （renderDeckListUI が未知のフォルダを「無くなった」とみなしてルートへ戻してしまうため）
  if (deck.folderId && !folders.some(f => f.id === deck.folderId)) return;
  // 一覧画面を見ている時だけ試す（編集中・プレイ中の画面は邪魔しない。控えは残す）
  if (document.querySelector('.screen.active')?.id !== 'screen-list') return;

  try { localStorage.removeItem(DECK_LINK_KEY); } catch (e) {}

  // デッキが入っているフォルダ（ルートなら null）まで画面を移動する
  // （openFolder() は並び替え直後のタップ除けで無視されることがあるため、直接切り替える）
  currentFolderId = deck.folderId || null;
  renderDeckListUI();

  // renderDeckListUI() によるDOM再構築を待ってから、該当デッキまでスクロール＆ハイライトする
  requestAnimationFrame(() => {
    const grid = document.getElementById('deck-grid');
    const el = grid && grid.querySelector(`[data-key="deck:${CSS.escape(targetFilename)}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.style.transition = 'box-shadow 0.3s ease, transform 0.3s ease';
    el.style.boxShadow = '0 0 0 3px #3b82f6, 0 4px 14px rgba(59,130,246,0.35)';
    el.style.transform = 'scale(1.02)';
    setTimeout(() => {
      el.style.boxShadow = '';
      el.style.transform = '';
    }, 2200);
  });
}

// ===== ★ リアルタイム更新（Server-Sent Events） =====
//   以前は list_cards / list_folders / list_order をそれぞれ10秒おきに
//   ポーリングしてハッシュ比較していたが、サーバーが実際に常時稼働している
//   ので、変更があった瞬間にpushしてもらい即座に再取得する方式に変える。
//   ・サーバー側は「何かが変わった」とだけ知らせてくる（中身は含まない）ので、
//     受け取ったら3つとも念のためチェックし直す（変わっていない分は
//     ハッシュ比較でそのままスキップされるので無駄にはならない）。
//   ・接続が切れていた場合に備え、10秒間隔のフォールバックポーリングも残す
//     （EventSourceは自動再接続するが、万一に備えた保険）。
function startRealtimeUpdates() {
  // ★ SSE接続・保険のポーリング・非表示中の停止は Common.js の startLiveUpdates() に
  //   まとめた（SSEがつながっている間のポーリングは60秒に1回、切れている間は10秒に1回。
  //   タブが見えていない間は取得しない）。見える状態に戻った時の取り直しは、下の
  //   forceRefreshOnReturn() が全データをまとめて行うので、ここでは重ねて行わない。
  startLiveUpdates(function () {
    return Promise.all([checkCardsUpdate(), checkFoldersUpdate(), checkOrderUpdate()]);
  }, { refreshOnVisible: false });
  // （以前はここで EventSource を直接作り、3つのチェックそれぞれが
  //   10秒ごとの setInterval を持っていた。取得の中身＝各チェック関数は変えていない。
  //   3つをまとめて1回の実行として扱うので、合図が連続しても同じ取得が
  //   何本も並行して走らない）
}
startRealtimeUpdates();

// ===== JSON変更監視（公開デッキ list_cards のみ） =====
let lastCardsHash = null;

// SHA-256 ハッシュ計算

// 公開デッキJSONの変更チェック
// ★ 変更点：location.reload() をやめ、画面を邪魔しない更新に変更。
//   ・一覧画面を見ている時だけ、その場で表示を更新
//   ・編集中／プレイ中の画面はそのままにして、リロードもしない
//     （データはバックグラウンドで decks / localStorage に反映されるので、
//       次に一覧へ戻った時には最新の状態になっている）
//   ・list_cards は軽量メタ情報のみなので、このポーリング自体も軽くなった。
async function checkCardsUpdate() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    // ★ cache: 'no-store' を追加：これが無いと、ハッシュ比較のための取得自体が
    //   キャッシュされたレスポンスを見てしまい、更新検知が機能しないことがあるため。
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}list_cards?guild_id=${GUILD_ID}`, {
      signal: controller.signal, cache: 'no-store',
      headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
    });
    clearTimeout(timer);
    const txt = await res.text();
    const hash = await digestMessage(txt);

    // 初回は保存だけ（ただし一覧の取得がまだ一度も成功していないなら、そのまま取り直す）
    if (lastCardsHash === null && decksSynced) {
      lastCardsHash = hash;
      return;
    }

    // ハッシュが変わっておらず、取得済みなら何もしない
    if (decksSynced && hash === lastCardsHash) return;

    // データをバックグラウンドでマージ（プレイ中・編集中の画面はそのまま）
    // ★ ハッシュは取り込みが成功してから更新する（失敗したら次回また取り直す）
    await fetchAndMergeDecks();
    lastCardsHash = hash;

    // 一覧画面を見ている時だけ、その場で再描画する
    const activeScreen = document.querySelector('.screen.active')?.id;
    if (activeScreen === 'screen-list') {
      renderDeckListUI();
    }
  } catch(e) {}
}

// ★ 通常はSSEで即時反映される。接続が切れた場合の保険のポーリングは
//   startLiveUpdates()（上の startRealtimeUpdates 参照）がまとめて行う。
// ★ 通知リンクの飛び先がまだ見つかっていなければ再挑戦（控えが無ければ何もしない軽い処理）
setInterval(jumpToDeckFromUrl, 3000);

// ===== ページ復帰時の強制リフレッシュ（Chromeのbfcache / バックグラウンド対策） =====
//   ・ドロワーで他のページに移動して「戻る」で復帰したとき、Chromeなどは
//     ページをスクリプト再実行せずそのまま凍結復元することがある（bfcache）。
//     この場合、setIntervalによるポーリングは次のタイミングまで動かないため、
//     他の人が更新した内容がすぐには反映されない。
//   ・スマホでアプリを切り替えて長時間バックグラウンドに置いた場合も、
//     復帰直後はまだ古いデータのままになりがち。
//   → ページが「再び見える状態になった瞬間」に、10秒待たず即座に
//     最新データを取りに行くことで解消する。
let isForceRefreshing = false;
async function forceRefreshOnReturn() {
  if (isForceRefreshing) return;
  isForceRefreshing = true;
  try {
    await Promise.allSettled([fetchAndMergeDecks(), fetchAndMergeFolders(), fetchAndMergeOrder(), fetchAndMergeStudyData()]);
    if (document.querySelector('.screen.active')?.id === 'screen-list') {
      renderDeckListUI();
    }
    preloadUnsureBadges();
  } finally {
    isForceRefreshing = false;
  }
}

// bfcacheから復元された場合（persisted === true）に発火
window.addEventListener('pageshow', (e) => {
  if (e.persisted) forceRefreshOnReturn();
  if (e.persisted && !cardSess && !cardSuperseded && studyScreenActive() && document.getElementById('study-done').style.display !== 'flex') startCardPlay(lastCardArgs.title, lastCardArgs.subject); // pagehideで閉じたプレイを再開
  // ★ 追加：ページ遷移ローディングの表示が残ったまま（＝他ページに移動しかけた
  //   状態のまま）bfcacheに入っていた場合、「戻る」で復元したときに画面が
  //   ローディングで覆われたまま固まって見えてしまうのを防ぐ。
  const overlay = document.getElementById('page-nav-loading');
  if (overlay) overlay.classList.remove('show');
});

// タブ／アプリがバックグラウンドから表示状態に戻った瞬間に発火
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') forceRefreshOnReturn();
});
// ===== JSON変更監視（共有フォルダ folders.json） =====
let lastFoldersHash = null;

async function checkFoldersUpdate() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    // ★ cache: 'no-store' を追加（list_cards側と同様の理由）
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}list_folders?guild_id=${GUILD_ID}`, {
      signal: controller.signal, cache: 'no-store',
      headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
    });
    clearTimeout(timer);
    const txt = await res.text();
    const hash = await digestMessage(txt);

    if (lastFoldersHash === null && foldersSynced) { lastFoldersHash = hash; return; }
    if (foldersSynced && hash === lastFoldersHash) return;

    await fetchAndMergeFolders();
    lastFoldersHash = hash; // 取り込みに成功してから更新（失敗したら次回また取り直す）

    const activeScreen = document.querySelector('.screen.active')?.id;
    if (activeScreen === 'screen-list') {
      renderDeckListUI();
    }
  } catch(e) {}
}

// ★ 通常はSSEで即時反映される。接続が切れた場合の保険のポーリングは
//   startLiveUpdates()（startRealtimeUpdates 参照）がまとめて行う。

// ===== JSON変更監視（共有の並び順 list_order.json） =====
let lastOrderHash = null;

async function checkOrderUpdate() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const session = getLoginSession();
    const res = await fetch(`${API_BASE}list_order?guild_id=${GUILD_ID}`, {
      signal: controller.signal, cache: 'no-store',
      headers: session?.session_token ? { 'Authorization': 'Bearer ' + session.session_token } : {},
    });
    clearTimeout(timer);
    const txt = await res.text();
    const hash = await digestMessage(txt);

    if (lastOrderHash === null && orderSynced) { lastOrderHash = hash; return; }
    if (orderSynced && hash === lastOrderHash) return;

    if (await fetchAndMergeOrder()) lastOrderHash = hash; // 実際に取り込めたときだけ更新

    const activeScreen = document.querySelector('.screen.active')?.id;
    if (activeScreen === 'screen-list') {
      renderDeckListUI();
    }
  } catch(e) {}
}

// ★ 通常はSSEで即時反映される。接続が切れた場合の保険のポーリングは
//   startLiveUpdates()（startRealtimeUpdates 参照）がまとめて行う。

// ===== わからないマーク／続きから／完了記録（study_data）の他端末での変更を反映 =====
//   ★ list_order等と違って全ユーザー共通の1ファイルではなく生徒ごとのデータなので、
//     ハッシュ比較はせず、一覧画面を見ているときだけ一定間隔で取得し直す
//     （他端末でわからないマークを付けた／続きから再開した直後にも反映されるように）。
async function checkStudyDataUpdate() {
  const activeScreen = document.querySelector('.screen.active')?.id;
  if (document.hidden || activeScreen !== 'screen-list') return; // 一覧画面を「見ている」ときだけでよい
  try {
    const changed = await fetchAndMergeStudyData();
    if (changed && document.querySelector('.screen.active')?.id === 'screen-list') {
      renderDeckListUI();
    }
  } catch (e) {}
}

// 15秒ごとにチェック
setInterval(checkStudyDataUpdate, 15000);

// ★ ここまでエラーなく実行できた＝JSが生きている合図として、<body>先頭の
//   「読み込み中…」代替表示（js-fail-fallback、Icons.js参照）を消す。
hideLoadingFallback();

// ★ 画面の向きを変えたときに、見えている高さへ合わせ直す（position:fixed の body が
//   向き変更前の高さのまま残り、学習画面の「次へ」等が画面外に出て押せなくなるのを防ぐ）
(function syncAppHeight() {
  let raf = 0;
  const apply = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const h = window.innerHeight;
      if (h > 0) document.documentElement.style.setProperty('--app-h', h + 'px');
    });
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => { apply(); setTimeout(apply, 300); });
})();

if (privateVaultForm) void loadPrivateDecks();
