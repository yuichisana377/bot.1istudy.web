/*@ver*/(window.__jsVer=window.__jsVer||{})["WarningCheck.js"]="7ec524044a";/*@end*/// ============================================================
//  WarningCheck.js — 個人宛の警告を、本人に1回だけアプリ内で表示する
//  ─────────────────────────────
//  サーバー側（bot.py /pending_warnings・/ack_warning）に、本人宛の未確認の警告が
//  あれば、どのページを開いても1回だけモーダルで表示する。「確認しました」を押すと
//  サーバー側に既読が記録され、別のブラウザ・端末でも二度と出ない。
//  ★ 全ページ共通スクリプト：各ページのJSと同じグローバル名を const で再宣言すると
//    ページ全体のスクリプトが止まるため、IIFEの中で WC_ プレフィックスの名前だけを使う
//    （PendingDeleteCheck.js と同じ方針）。
//  ★ 警告文は本文を textContent で表示する（innerHTML禁止）。
// ============================================================
(function () {
  const WC_API = "/api/";

  function wcSession() {
    try { return JSON.parse(localStorage.getItem('sl_session')); } catch (e) { return null; }
  }
  function wcGuild() {
    try { const g = JSON.parse(localStorage.getItem('current_guild')); return g && g.guild_id ? String(g.guild_id) : null; } catch (e) { return null; }
  }

  async function wcCheck() {
    const s = wcSession(); const gid = wcGuild();
    if (!s || !s.session_token || !gid) return;
    try {
      const res = await fetch(WC_API + 'pending_warnings?guild_id=' + encodeURIComponent(gid), {
        cache: 'no-store', headers: { 'Authorization': 'Bearer ' + s.session_token },
      });
      const data = await res.json();
      if (!data.ok || !data.warnings || !data.warnings.length) return;
      wcQueue = data.warnings.slice();
      wcNext();
    } catch (e) { /* 静かに諦める（次にページを開いたときにまた確認する） */ }
  }

  let wcQueue = [];
  function wcNext() { if (wcQueue.length) wcRender(wcQueue.shift()); }

  function wcRender(w) {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    const card = document.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:14px;max-width:420px;width:100%;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.25);font-family:inherit;';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:17px;font-weight:700;margin-bottom:10px;color:#991b1b;';
    title.textContent = '運営からの警告';
    const body = document.createElement('div');
    body.style.cssText = 'white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.7;color:#1a1a18;margin-bottom:16px;';
    body.textContent = w.text || '';
    const err = document.createElement('div');
    err.style.cssText = 'display:none;background:#fee2e2;color:#991b1b;border-radius:6px;padding:9px 12px;font-size:12.5px;margin-bottom:10px;';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '確認しました';
    btn.style.cssText = 'width:100%;background:#1a1a18;color:#fff;border:none;border-radius:8px;padding:12px;font-size:14.5px;font-weight:600;cursor:pointer;';
    btn.addEventListener('click', async function () {
      btn.disabled = true; err.style.display = 'none';
      try {
        const s = wcSession();
        const res = await fetch(WC_API + 'ack_warning', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (s && s.session_token) },
          body: JSON.stringify({ guild_id: wcGuild(), id: w.id }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'failed');
        if (overlay.parentNode) document.body.removeChild(overlay);
        wcNext();
      } catch (e) {
        err.textContent = '送信に失敗しました。もう一度お試しください。';
        err.style.display = '';
        btn.disabled = false;
      }
    });
    card.appendChild(title); card.appendChild(body); card.appendChild(err); card.appendChild(btn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wcCheck);
  else wcCheck();
})();
