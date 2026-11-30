/*@ver*/(window.__jsVer=window.__jsVer||{})["Admin.js"]="8ff6b858fb";/*@end*/// 管理者専用ページ（他ページとは完全に分離。読み取り専用）
(function () {
  const $ = (id) => document.getElementById(id);
  const sess = (() => { try { return JSON.parse(localStorage.getItem('sl_session')); } catch (e) { return null; } })();
  const guild = (() => { try { return String(JSON.parse(localStorage.getItem('current_guild')).guild_id); } catch (e) { return null; } })();
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  if (!sess || !sess.session_token || !guild) { $('list').textContent = 'ログインが必要です（通常のログイン後に開き直してください）'; return; }
  async function api(path, params) {
    const u = '/api/' + path + '?' + new URLSearchParams(Object.assign({ guild_id: guild }, params || {}));
    const r = await fetch(u, { cache: 'no-store', headers: { Authorization: 'Bearer ' + sess.session_token } });
    return r.json();
  }
  function tree(v, key) {
    if (v !== null && typeof v === 'object') {
      const arr = Array.isArray(v), keys = Object.keys(v);
      const d = el('details');
      const sm = el('summary');
      if (key != null) sm.appendChild(el('span', 'k', key + ': '));
      sm.appendChild(document.createTextNode(arr ? '[' + keys.length + ']' : '{' + keys.length + '}'));
      d.appendChild(sm);
      if (keys.length <= 3 && key == null) d.open = true;
      keys.slice(0, 500).forEach((k) => d.appendChild(tree(v[k], k)));
      if (keys.length > 500) d.appendChild(el('div', null, '…ほか' + (keys.length - 500) + '件'));
      return d;
    }
    const row = el('div'); row.style.marginLeft = '14px';
    if (key != null) row.appendChild(el('span', 'k', key + ': '));
    row.appendChild(el('span', typeof v === 'string' ? 's' : 'n', typeof v === 'string' ? JSON.stringify(v) : String(v)));
    return row;
  }
  function show(res, box) {
    box.textContent = '';
    if (!res.ok) { box.textContent = 'エラー: ' + res.error; return; }
    if (res.kind === 'json') {
      const b = el('div');
      b.appendChild(tree(res.data));
      const raw = el('details'); raw.appendChild(el('summary', null, '生JSON'));
      raw.appendChild(el('pre', null, JSON.stringify(res.data, null, 2)));
      box.appendChild(b); box.appendChild(raw);
    } else if (res.kind === 'diff') {
      if (!res.lines.length) box.textContent = '差分なし';
      res.lines.forEach((l) => { const d = el('pre', l[0] === '+' && !l.startsWith('+++') ? 'ad' : l[0] === '-' && !l.startsWith('---') ? 'de' : '', l); box.appendChild(d); });
    } else box.appendChild(el('pre', null, res.text));
  }
  let files = [];
  function renderList() {
    const q = $('q').value.toLowerCase(), box = $('list'); box.textContent = '';
    files.filter((f) => f.path.toLowerCase().includes(q)).slice(0, 400).forEach((f) => {
      const b = el('button', 'f', f.path + ' (' + Math.ceil(f.size / 1024) + 'KB)');
      b.onclick = () => open(f, b);
      box.appendChild(b);
    });
  }
  async function open(f, btn) {
    document.querySelectorAll('.f.on').forEach((x) => x.classList.remove('on')); btn.classList.add('on');
    const m = $('main'); m.textContent = '';
    m.appendChild(el('h3', null, f.path + '（更新 ' + new Date(f.mtime * 1000).toLocaleString('ja-JP') + '）'));
    const view = el('div'); const hist = el('div');
    m.appendChild(view); m.appendChild(el('h4', null, '履歴（日次バックアップ）')); m.appendChild(hist);
    show(await api('admin_file', { path: f.path }), view);
    const h = await api('admin_file_history', { path: f.path });
    if (!h.ok) { hist.textContent = h.error; return; }
    if (h.no_repo) hist.textContent = 'バックアップ用クローンがまだありません（次の0:00以降に表示されます）';
    else if (!h.commits.length) hist.textContent = '履歴なし';
    h.commits.forEach((c) => {
      const row = el('div', null, new Date(c.time).toLocaleString('ja-JP') + ' ');
      [['その時点', 'view'], ['直前との差分', 'parent'], ['現在との差分', 'current']].forEach(([t, mode]) => {
        const b = el('button', 'b', t);
        b.onclick = async () => { view.textContent = '読み込み中…'; show(await api('admin_file_rev', { path: f.path, rev: c.rev, mode }), view); view.scrollIntoView(); };
        row.appendChild(b);
      });
      hist.appendChild(row);
    });
  }
  $('q').oninput = renderList;
  api('admin_files').then((r) => {
    if (!r.ok) { $('list').textContent = r.error === 'not_admin' ? '権限がありません' : 'エラー: ' + r.error; return; }
    files = r.files; renderList();
  }).catch(() => { $('list').textContent = '読み込みに失敗しました'; });
})();
