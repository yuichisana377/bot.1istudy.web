/*@ver*/(window.__jsVer=window.__jsVer||{})["Admin.js"]="867a9b4db6";/*@end*/
(function () {
  const $ = (id) => document.getElementById(id);
  const sess = (() => { try { return JSON.parse(localStorage.getItem('sl_session')); } catch (e) { return null; } })();
  const guild = (() => { try { return JSON.parse(localStorage.getItem('current_guild'))?.guild_id; } catch (e) { return null; } })();
  const el = (tag, className, content) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (content != null) e.textContent = content;
    return e;
  };
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (d) => {
    const t = new Date(d);
    if (isNaN(t)) return String(d);
    return t.getFullYear() + '/' + pad(t.getMonth() + 1) + '/' + pad(t.getDate()) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes());
  };
  const fmtSize = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  // ---- 表示名 ----
  const KEY = {
    id: 'ID', name: '名前', title: 'タイトル', nickname: 'ニックネーム', student_id: '学籍番号', user_id: 'ユーザーID',
    subject: '科目', question: '問題', answer: '解答', explanation: '解説', cards: 'カード', choices: '選択肢',
    correct_indices: '正解の番号', correct_index: '正解の番号', type: '種類', choice_mode: '選択式デッキ', kanji_mode: '漢字モード',
    incomplete: '作成中', folder_id: 'フォルダ', description: '説明', published_by: '公開者', publisher_id: '公開者ID',
    publisher_nickname: '公開者名', created_by_id: '作成者ID', created_by_nickname: '作成者', created_at: '作成日時',
    updated_at: '更新日時', time: '日時', date: '日付', content: '内容', text: '本文', message: 'メッセージ', note: 'メモ',
    count: '件数', filename: 'ファイル名', category: 'カテゴリ', summary: '概要', detail: '詳細', level: '重要度', actor: '操作者',
    points: 'ポイント', score: 'スコア', minutes: '分', duration: '所要時間', seconds: '秒', start: '開始', end: '終了',
    done: '完了', completed: '完了済み', unsure: 'わからない', seen: '見たカード', progress: '進捗', status: '状態',
    reason: '理由', token: 'トークン', owner: '所有者', uploader: '投稿者', uploader_id: '投稿者ID', guild_id: 'サーバーID',
    discord_id: 'Discord ID', imgs_q: '問題の画像', imgs_a: '解答の画像', imgs_e: '解説の画像', period: '時限', day: '曜日',
    homework: '宿題', deadline: '期限', priority: '優先度', color: '色', order: '順序', items: '項目', members: 'メンバー',
    players: '参加者', host: 'ホスト', room: 'ルーム', code: 'コード', expires_at: '有効期限', revoked: '取り消し済み',
    warnings: '警告', kind: '種別', source: '出どころ', comment: 'コメント', comments: 'コメント', body: '本文', label: 'ラベル',
    pinned: '固定', public: '公開', published: '公開済み', mode: 'モード', total: '合計', correct: '正解数', wrong: '不正解数'
  };
  const label = (k) => (/^\d+$/.test(k) ? null : KEY[k] || KEY[String(k).toLowerCase()] || null);
  const FIRST = ['name', 'title', 'nickname', 'question', 'subject', 'student_id', 'id', 'time', 'date', 'summary'];

  const G = '\\d{15,20}';
  const RULES = [
    [new RegExp('^plans_' + G + '\\.json$'), '予定', '予定・時間割'],
    [/^plans\.json$/, '予定（旧形式）', '予定・時間割'],
    [new RegExp('^timetable_' + G), '時間割', '予定・時間割'],
    [new RegExp('^terms_' + G), '学期の基本時間割', '予定・時間割'],
    [new RegExp('^test_prep_' + G), 'テスト対策', '予定・時間割'],
    [new RegExp('^study_logs_' + G), '勉強ログ（全員分）', '学習'],
    [new RegExp('^study_data_' + G + '_(\\w+?)_[0-9a-f]{6,}\\.json$'), (m) => '学習データ（学籍番号 ' + m[1] + '）', '学習'],
    [new RegExp('^study_timers_' + G), '勉強タイマー', '学習'],
    [new RegExp('^points_' + G), 'ポイント', '学習'],
    [new RegExp('^completed_tasks_' + G), '課題の達成状況', '学習'],
    [new RegExp('^logs_' + G), '記録ログ', '学習'],
    [new RegExp('^users_' + G), 'ユーザー一覧', 'ユーザー・連携'],
    [new RegExp('^discord_login_links_' + G), 'Discordログイン連携', 'ユーザー・連携'],
    [new RegExp('^discord_links_' + G), 'Discord通知連携', 'ユーザー・連携'],
    [new RegExp('^user_warnings_' + G), 'ユーザー警告', 'ユーザー・連携'],
    [/^violation_records/, '違反記録', 'ユーザー・連携'],
    [new RegExp('^cards_index_' + G), 'デッキ索引', 'カード・デッキ'],
    [new RegExp('^folders_' + G), 'フォルダ', 'カード・デッキ'],
    [new RegExp('^list_order_' + G), '並び順', 'カード・デッキ'],
    [new RegExp('^card_sessions_' + G), 'カードのプレイ記録', 'カード・デッキ'],
    [new RegExp('^deck_shares_' + G), 'デッキ共有リンク', 'カード・デッキ'],
    [/^in_progress_decks/, 'プレイ中のデッキ', 'カード・デッキ'],
    [new RegExp('^quiz_played_' + G), 'クイズ履歴', 'カード・デッキ'],
    [new RegExp('^pending_delete_requests_' + G), '削除依頼（承認待ち）', 'カード・デッキ'],
    [new RegExp('^notices_meta_' + G), 'お知らせ情報', 'お知らせ'],
    [new RegExp('^problem_reports_' + G), '問題報告', 'お知らせ'],
    [new RegExp('^system_log_' + G), '運用ログ', 'ログ・設定'],
    [new RegExp('^config_' + G), 'サーバー設定', 'ログ・設定'],
    [/^claude_budget/, 'AI利用上限', 'ログ・設定']
  ];
  const AUX = [
    [/^card_comments_set_/, 'カードのコメント', 'デッキの付属データ'],
    [/^four_choice_cache_set_/, '4択AIキャッシュ', 'デッキの付属データ'],
    [/^quiz_leaderboard_set_/, 'クイズ順位', 'デッキの付属データ']
  ];
  const GROUPS = ['予定・時間割', '学習', 'ユーザー・連携', 'カード・デッキ', 'お知らせ', 'ログ・設定', 'デッキ本体', 'デッキの付属データ', 'その他'];
  const setDate = (s) => { const m = s.match(/_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})_/); return m ? m[1] + '/' + m[2] + '/' + m[3] + ' ' + m[4] + ':' + m[5] : ''; };
  function describe(f) {
    const p = f.path, base = p.split('/').pop();
    if (p.startsWith('notices/')) return { label: base.replace(/\.[^.]+$/, ''), group: 'お知らせ', sub: 'お知らせ本文', path: p };
    if (p.startsWith('words/')) return { label: 'デッキ ' + (setDate(base) || base), group: 'デッキ本体', sub: base, path: p };
    for (const [re, l, g] of RULES.concat(AUX)) {
      const m = base.match(re);
      if (m) {
        let lab = typeof l === 'function' ? l(m) : l, sub = base;
        if (g === 'デッキの付属データ') lab += ' ' + (setDate(base) || '');
        return { label: lab.trim(), group: g, sub, path: p };
      }
    }
    return { label: base.replace(/\.json$/, ''), group: 'その他', sub: base, path: p };
  }

  // ---- 値の表示 ----
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isPrim = (v) => v === null || typeof v !== 'object';
  function looksTime(v, key) {
    if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v);
    if (typeof v === 'number' && /(time|_at|date|mtime|created|updated|expire)/i.test(key || '')) return (v > 1e9 && v < 4e9) || (v > 1e12 && v < 4e12);
    return false;
  }
  function primNode(v, key) {
    if (v === null || v === undefined) return el('span', 'none', '—');
    if (typeof v === 'boolean') return el('span', 'tag ' + (v ? 'yes' : 'no'), v ? 'はい' : 'いいえ');
    if (typeof v === 'number') {
      if (looksTime(v, key)) return el('span', 'time', fmtDate(v < 1e11 ? v * 1000 : v));
      return el('span', 'num', String(v));
    }
    const s = String(v);
    if (s === '') return el('span', 'none', '（空）');
    if (looksTime(s, key)) return el('span', 'time', fmtDate(s));
    if (s.length > 160) {
      const wrap = el('span', 'longtext', s.slice(0, 160) + '…');
      const b = el('button', 'more', '全文を表示');
      b.type = 'button';
      b.onclick = () => { wrap.textContent = s; b.remove(); };
      const o = el('span'); o.append(wrap, ' ', b); return o;
    }
    return el('span', 'longtext', s);
  }
  function summaryPill(v, rowTitle, key, rowObj) {
    const n = Array.isArray(v) ? v.length : Object.keys(v).length;
    if (Array.isArray(v) && v.every(isPrim)) {
      const w = el('span');
      v.slice(0, 6).forEach((x) => w.append(el('span', 'tag', x === null ? '—' : String(x).slice(0, 30))));
      if (v.length > 6) w.append(el('span', 'meta', '他' + (v.length - 6)));
      if (!v.length) return el('span', 'none', 'なし');
      return w;
    }
    const b = el('button', 'more', (Array.isArray(v) ? n + '件' : n + '項目') + ' ▸');
    b.type = 'button';
    b.onclick = () => openDialog((label(key) || key) + (rowTitle ? ' — ' + rowTitle : ''), v);
    return b;
  }
  function keyCell(k) {
    const l = label(k), f = document.createDocumentFragment();
    f.append(l || k);
    if (l && l !== k) f.append(el('small', null, k));
    return f;
  }
  function kvList(obj) {
    const dl = el('dl', 'kv');
    for (const k of orderKeys(Object.keys(obj))) {
      const dt = el('dt'); dt.append(keyCell(k));
      const dd = el('dd');
      dd.append(valueNode(obj[k], k, 1));
      dl.append(dt, dd);
    }
    if (!dl.children.length) return el('span', 'none', '（項目なし）');
    return dl;
  }
  function orderKeys(keys) {
    return keys.slice().sort((a, b) => {
      const ia = FIRST.indexOf(a), ib = FIRST.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }
  function rowTitleOf(o) {
    if (!isObj(o)) return '';
    for (const k of FIRST) if (typeof o[k] === 'string' && o[k]) return o[k].slice(0, 40);
    return '';
  }
  function valueNode(v, key, depth) {
    if (isPrim(v)) return primNode(v, key);
    if (Array.isArray(v)) {
      if (!v.length) return el('span', 'none', 'なし');
      if (v.every(isPrim)) return summaryPill(v);
      if (v.every(isObj) && depth <= 1) return table(v.map((r, i) => [String(i + 1), r]), '#');
      return summaryPill(v, '', key);
    }
    const vals = Object.values(v);
    if (!vals.length) return el('span', 'none', '（空）');
    if (depth >= 2) return summaryPill(v, '', key);
    return kvList(v);
  }

  // ---- 表 ----
  function table(entries, keyHeader) {
    const wrap = el('div');
    const cols = new Map();
    entries.slice(0, 300).forEach(([, r]) => { if (isObj(r)) for (const k of Object.keys(r)) cols.set(k, (cols.get(k) || 0) + 1); });
    let keys = orderKeys([...cols.keys()]);
    const prim = keys.filter((k) => entries.slice(0, 50).some(([, r]) => isObj(r) && isPrim(r[k])));
    const rest = keys.filter((k) => !prim.includes(k));
    keys = prim.slice(0, 9).concat(rest.slice(0, 3));
    const bar = el('div', 'tablebar');
    const count = el('span', 'meta');
    let search = null;
    if (entries.length > 8) {
      search = el('input'); search.type = 'search'; search.placeholder = 'この表の中を検索'; search.setAttribute('aria-label', '表の中を検索');
      bar.append(search);
    }
    bar.append(count);
    const tw = el('div', 'tablewrap'), tb = el('table'), thead = el('thead'), htr = el('tr'), tbody = el('tbody');
    const h0 = el('th', null, keyHeader); htr.append(h0);
    keys.forEach((k) => { const th = el('th'); th.append(keyCell(k)); th.firstChild && (th.title = k); htr.append(th); });
    htr.append(el('th', null, ''));
    thead.append(htr); tb.append(thead, tbody); tw.append(tb);
    const blobs = entries.map(([k, r]) => (k + ' ' + JSON.stringify(r)).toLowerCase());
    let shown = 0, matches = entries.map((_, i) => i);
    const PAGE = 100;
    const more = el('button', 'action', 'さらに表示');
    more.type = 'button'; more.style.marginTop = '8px';
    function rowEl(i) {
      const [k, r] = entries[i];
      const tr = el('tr');
      tr.append(el('td', 'idx', k));
      keys.forEach((c) => {
        const td = el('td');
        const v = isObj(r) ? r[c] : undefined;
        td.append(v === undefined ? el('span', 'none', '—') : isPrim(v) ? primNode(v, c) : summaryPill(v, rowTitleOf(r), c));
        tr.append(td);
      });
      const td = el('td'), b = el('button', 'more', '詳細');
      b.type = 'button';
      b.onclick = () => openDialog((rowTitleOf(r) || k), r);
      td.append(b); tr.append(td);
      return tr;
    }
    function fill(reset) {
      if (reset) { tbody.replaceChildren(); shown = 0; }
      matches.slice(shown, shown + PAGE).forEach((i) => tbody.append(rowEl(i)));
      shown = Math.min(matches.length, shown + PAGE);
      count.textContent = matches.length + ' 件' + (matches.length !== entries.length ? '（全 ' + entries.length + ' 件中）' : '');
      more.hidden = shown >= matches.length;
    }
    more.onclick = () => fill(false);
    if (search) search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      matches = entries.map((_, i) => i).filter((i) => !q || blobs[i].includes(q));
      fill(true);
    };
    fill(true);
    wrap.append(bar, tw, more);
    return wrap;
  }
  function friendly(data) {
    const root = el('div');
    if (Array.isArray(data)) {
      if (data.every(isObj)) root.append(table(data.map((r, i) => [String(i + 1), r]), '#'));
      else root.append(valueNode(data, null, 0));
      return root;
    }
    if (!isObj(data)) { root.append(primNode(data)); return root; }
    const entries = Object.entries(data);
    const prims = entries.filter(([, v]) => isPrim(v) || (Array.isArray(v) && v.every(isPrim)));
    const rest = entries.filter(([k]) => !prims.some(([p]) => p === k));
    // 全部がオブジェクト（IDをキーにした辞書）なら1つの表にする
    if (rest.length > 1 && rest.length === entries.length && rest.every(([, v]) => isObj(v))) {
      root.append(table(rest, 'キー'));
      return root;
    }
    if (prims.length) root.append(kvList(Object.fromEntries(prims)));
    for (const [k, v] of rest) {
      const b = el('div', 'block');
      const h = el('h4'); h.append(label(k) || k); if (label(k)) h.append(el('small', null, k));
      h.append(el('span', 'meta', Array.isArray(v) ? v.length + '件' : Object.keys(v).length + '項目'));
      b.append(h);
      if (Array.isArray(v) && v.length && v.every(isObj)) b.append(table(v.map((r, i) => [String(i + 1), r]), '#'));
      else if (isObj(v) && Object.values(v).length > 1 && Object.values(v).every(isObj)) b.append(table(Object.entries(v), 'キー'));
      else if (isObj(v)) b.append(kvList(v));
      else b.append(valueNode(v, k, 1));
      root.append(b);
    }
    return root;
  }
  function tree(value, key) {
    if (value !== null && typeof value === 'object') {
      const keys = Object.keys(value), d = el('details'), s = el('summary');
      if (key != null) s.append(el('span', 'k', key + ': '));
      s.append(Array.isArray(value) ? '[' + keys.length + ']' : '{' + keys.length + '}');
      d.append(s); d.open = key == null;
      keys.slice(0, 500).forEach((c) => d.append(tree(value[c], c)));
      if (keys.length > 500) d.append(el('div', 'tree-row', 'ほか ' + (keys.length - 500) + ' 件'));
      return d;
    }
    const row = el('div', 'tree-row');
    if (key != null) row.append(el('span', 'k', key + ': '));
    row.append(el('span', typeof value === 'string' ? 's' : 'nn', typeof value === 'string' ? JSON.stringify(value) : String(value)));
    return row;
  }

  // ---- 差分 ----
  function diffView(lines) {
    const box = el('div');
    let add = 0, del = 0;
    const rows = [];
    let a = 0, b = 0;
    for (const line of lines) {
      if (line.startsWith('---') || line.startsWith('+++')) continue;
      if (line.startsWith('@@')) {
        const m = line.match(/-(\d+)(?:,\d+)? \+(\d+)/);
        if (m) { a = +m[1]; b = +m[2]; }
        rows.push({ t: 'hk', text: '… ' + a + '行目付近' });
        continue;
      }
      const sign = line[0], text = line.slice(1);
      if (sign === '+') { rows.push({ t: 'ad', b: b++, text, sign: '+' }); add++; }
      else if (sign === '-') { rows.push({ t: 'de', a: a++, text, sign: '−' }); del++; }
      else rows.push({ t: '', a: a++, b: b++, text, sign: '' });
    }
    const sum = el('div', 'diffsum');
    sum.append(el('span', 'a', '+' + add + ' 行追加'), el('span', 'd', '−' + del + ' 行削除'));
    box.append(sum);
    const wrap = el('div', 'diff');
    for (const r of rows) {
      const row = el('div', 'dl ' + r.t);
      if (r.t === 'hk') { row.append(el('span'), el('span'), el('span'), el('span', null, r.text)); }
      else {
        row.append(el('span', 'ln', r.a != null ? r.a : ''), el('span', 'ln', r.b != null ? r.b : ''), el('span', 'sg', r.sign));
        const c = el('span');
        const m = r.text.match(/^(\s*)"([^"]+)":\s?(.*)$/);
        if (m && label(m[2])) {
          c.append(m[1], el('span', 'dk', label(m[2])), el('span', 'raw-k', m[2]), ': ' + m[3]);
        } else c.textContent = r.text;
        row.append(c);
      }
      wrap.append(row);
    }
    box.append(wrap);
    return box;
  }

  // ---- ダイアログ ----
  function openDialog(title, value) {
    $('dlg-title').textContent = title || '詳細';
    const b = $('dlg-body'); b.replaceChildren();
    b.append(isObj(value) ? kvList(value) : Array.isArray(value) && value.every(isObj) ? table(value.map((r, i) => [String(i + 1), r]), '#') : valueNode(value, null, 0));
    $('dlg').showModal();
  }
  $('dlg-close').onclick = () => $('dlg').close();
  $('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });

  // ---- 状態 ----
  let files = [], selected = null, viewRequest = 0, historyRequest = 0, current = null, tab = 'friendly';
  let activeGroup = '', collapsed = new Set(['デッキ本体', 'デッキの付属データ']);

  async function api(path, params) {
    const query = new URLSearchParams({ guild_id: guild, ...params });
    const response = await fetch('/api/' + path + '?' + query, { cache: 'no-store', headers: { Authorization: 'Bearer ' + sess.session_token } });
    return response.json();
  }
  function status(id, message) { const e = $(id); e.hidden = !message; e.textContent = message || ''; }
  function toast(msg) { const t = el('div', 'toast', msg); document.body.append(t); setTimeout(() => t.remove(), 1600); }

  function renderChips() {
    const counts = {};
    files.forEach((f) => { counts[f.d.group] = (counts[f.d.group] || 0) + 1; });
    const mk = (name, n) => {
      const b = el('button', 'chip'); b.type = 'button';
      b.setAttribute('aria-pressed', String(activeGroup === name));
      b.append(name || 'すべて', el('span', 'n', n));
      b.onclick = () => { activeGroup = name; renderChips(); renderList(); };
      return b;
    };
    $('chips').replaceChildren(mk('', files.length), ...GROUPS.filter((g) => counts[g]).map((g) => mk(g, counts[g])));
  }
  function renderList() {
    const q = $('q').value.trim().toLowerCase();
    const matches = files.filter((f) => (!activeGroup || f.d.group === activeGroup) && (!q || (f.d.label + ' ' + f.path).toLowerCase().includes(q)));
    const list = $('list'); list.replaceChildren();
    let shown = 0;
    for (const g of GROUPS) {
      const items = matches.filter((f) => f.d.group === g);
      if (!items.length) continue;
      const open = q || activeGroup ? true : !collapsed.has(g);
      const h = el('button', 'group-h'); h.type = 'button';
      h.setAttribute('aria-expanded', String(open));
      h.append(el('span', 'caret', '▾'), g, el('span', 'n', items.length));
      h.onclick = () => { collapsed.has(g) ? collapsed.delete(g) : collapsed.add(g); renderList(); };
      list.append(h);
      if (!open) continue;
      items.slice(0, 300).forEach((f) => {
        const b = el('button', 'file'); b.type = 'button';
        if (f === selected) b.setAttribute('aria-current', 'true');
        b.append(el('span', 'file-label', f.d.label), el('span', 'size', fmtSize(f.size)), el('span', 'file-sub', f.d.sub));
        b.onclick = () => openFile(f, b);
        list.append(b); shown++;
      });
    }
    status('list-status', matches.length ? matches.length + ' 件のファイル' : '一致するファイルがありません。');
  }

  async function loadView(file, revision, mode, button) {
    const request = ++viewRequest;
    $('current').hidden = !revision;
    $('view-mode').textContent = revision ? fmtDate(revision.time) + ' · ' + (button ? button.textContent : '') : '現在の内容';
    $('history').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button?.setAttribute('aria-pressed', 'true');
    $('view').hidden = true; $('view').replaceChildren();
    $('tabs').hidden = true; $('copy').hidden = true;
    status('view-status', 'ファイルを読み込み中…');
    try {
      const result = revision ? await api('admin_file_rev', { path: file.path, rev: revision.rev, mode }) : await api('admin_file', { path: file.path });
      if (request !== viewRequest) return;
      if (!result.ok) {
        const msg = { too_large: 'ファイルが大きすぎて表示できません（3MB超）。', invalid_path: '対象外のファイルです。', git_failed: '履歴の取得に失敗しました。' }[result.error];
        status('view-status', msg || 'ファイルを表示できませんでした。' + (result.error ? ' (' + result.error + ')' : ''));
        return;
      }
      current = result;
      status('view-status', '');
      paint();
    } catch (error) {
      if (request === viewRequest) status('view-status', '読み込みに失敗しました。もう一度選び直してください。');
    }
  }
  function paint() {
    const box = $('view'), r = current;
    box.replaceChildren();
    $('tabs').hidden = r.kind !== 'json';
    $('copy').hidden = r.kind === 'diff';
    [...$('tabs').children].forEach((t) => t.setAttribute('aria-selected', String(t.dataset.t === tab)));
    if (r.kind === 'json') {
      if (tab === 'tree') { const t = el('div', 'tree'); t.append(tree(r.data)); box.append(t); }
      else if (tab === 'raw') box.append(el('pre', 'raw', JSON.stringify(r.data, null, 2)));
      else box.append(friendly(r.data));
      const hasMask = JSON.stringify(r.data).includes('"***"');
      if (hasMask) { const n = el('p', 'meta', '※ パスワード・トークン等の秘密情報は「***」に伏せて表示しています。'); n.style.marginTop = '10px'; box.append(n); }
    } else if (r.kind === 'diff') {
      if (!r.lines.length) box.append(el('p', 'meta', '差分はありません（内容が同じです）。'));
      else box.append(diffView(r.lines));
    } else box.append(el('div', 'text-view', r.text || '（空のファイルです）'));
    box.hidden = false;
  }
  $('tabs').onclick = (e) => { const t = e.target.closest('.tab'); if (t && current) { tab = t.dataset.t; paint(); } };
  $('copy').onclick = async () => {
    if (!current) return;
    const text = current.kind === 'json' ? JSON.stringify(current.data, null, 2) : current.text;
    try { await navigator.clipboard.writeText(text); toast('コピーしました'); } catch (e) { toast('コピーできませんでした'); }
  };

  async function loadHistory(file) {
    const request = ++historyRequest, history = $('history');
    history.replaceChildren(); status('history-status', '履歴を読み込み中…');
    try {
      const result = await api('admin_file_history', { path: file.path });
      if (request !== historyRequest) return;
      if (!result.ok) { status('history-status', '履歴を表示できませんでした。' + (result.error ? ' (' + result.error + ')' : '')); return; }
      if (result.no_repo) { status('history-status', '初回の日次バックアップが完了すると、履歴が表示されます。'); return; }
      status('history-status', result.commits.length ? '毎日0:00のバックアップごとの内容です（最新30件）。' : 'このファイルのバックアップ履歴はありません。');
      for (const revision of result.commits) {
        const row = el('div', 'history-row');
        const time = el('time', null, fmtDate(revision.time)); time.dateTime = revision.time; time.style.fontWeight = '600';
        const actions = el('div', 'history-actions');
        for (const [lab, mode] of [['当時の内容', 'view'], ['直前との差分', 'parent'], ['現在との差分', 'current']]) {
          const button = el('button', 'action', lab); button.type = 'button';
          button.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-label', time.textContent + 'の' + lab);
          button.onclick = () => { loadView(file, revision, mode, button); $('view-title').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
          actions.append(button);
        }
        row.append(time, actions); history.append(row);
      }
    } catch (error) {
      if (request === historyRequest) status('history-status', '履歴の読み込みに失敗しました。ファイルを選び直してください。');
    }
  }

  function openFile(f, button) {
    selected = f;
    $('list').querySelector('[aria-current]')?.removeAttribute('aria-current');
    button?.setAttribute('aria-current', 'true');
    $('empty').hidden = true; $('file').hidden = false;
    $('file-title').textContent = f.d.label;
    $('file-path').textContent = f.path;
    const facts = $('file-facts'); facts.replaceChildren(
      el('span', 'fact', f.d.group), el('span', 'fact', fmtSize(f.size)), el('span', 'fact', '更新 ' + fmtDate(f.mtime * 1000)));
    tab = 'friendly';
    loadView(f); loadHistory(f);
    if (matchMedia('(max-width:800px)').matches) $('file').scrollIntoView({ behavior: 'smooth' });
    $('file-title').focus({ preventScroll: true });
  }

  function listError(title, description) {
    status('list-status', title);
    $('empty-title').textContent = title; $('empty-description').textContent = description;
  }
  async function init() {
    if (!sess?.session_token || !guild) { listError('ログインが必要です', '通常のログインを済ませてから、このページを開き直してください。'); return; }
    try {
      const result = await api('admin_files');
      if (!result.ok) {
        if (result.error === 'not_admin') listError('閲覧権限がありません', '選択中のサーバーの管理者アカウントで開いてください。');
        else listError('ファイル一覧を表示できませんでした', 'ページを開き直してください。');
        return;
      }
      files = result.files.map((f) => ({ ...f, d: describe(f) }));
      files.sort((a, b) => a.d.label.localeCompare(b.d.label, 'ja', { numeric: true }) || a.path.localeCompare(b.path));
      $('q').disabled = false;
      const total = files.reduce((s, f) => s + f.size, 0), newest = Math.max(0, ...files.map((f) => f.mtime));
      $('top-stats').textContent = files.length + ' ファイル · ' + fmtSize(total) + (newest ? ' · 最終更新 ' + fmtDate(newest * 1000) : '');
      renderChips(); renderList();
      if (!files.length) { $('empty-title').textContent = 'ファイルがありません'; $('empty-description').textContent = '閲覧できるファイルが追加されると一覧に表示されます。'; }
    } catch (error) {
      listError('ファイル一覧の読み込みに失敗しました', '接続を確認して、ページを開き直してください。');
    }
  }
  $('q').oninput = renderList;
  $('current').onclick = () => { loadView(selected); };
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('q').disabled) { e.preventDefault(); $('q').focus(); }
  });
  init();
})();
