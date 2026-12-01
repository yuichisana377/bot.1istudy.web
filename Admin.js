/*@ver*/(window.__jsVer=window.__jsVer||{})["Admin.js"]="0536ac7721";/*@end*/
(function () {
  const $ = (id) => document.getElementById(id);
  const sess = (() => { try { return JSON.parse(localStorage.getItem('sl_session')); } catch (e) { return null; } })();
  const guild = (() => { try { return JSON.parse(localStorage.getItem('current_guild'))?.guild_id; } catch (e) { return null; } })();
  const el = (tag, className, content) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content != null) element.textContent = content;
    return element;
  };
  const formatDate = (date) => new Date(date).toLocaleString('ja-JP');
  let files = [];
  let selected = null;
  let viewRequest = 0;
  let historyRequest = 0;

  async function api(path, params) {
    const query = new URLSearchParams({ guild_id: guild, ...params });
    const response = await fetch('/api/' + path + '?' + query, {
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + sess.session_token }
    });
    return response.json();
  }

  function status(id, message) {
    const element = $(id);
    element.hidden = !message;
    element.textContent = message;
  }

  function tree(value, key) {
    if (value !== null && typeof value === 'object') {
      const keys = Object.keys(value);
      const details = el('details');
      const summary = el('summary');
      if (key != null) summary.append(el('span', 'k', key + ': '));
      summary.append(Array.isArray(value) ? '[' + keys.length + ']' : '{' + keys.length + '}');
      details.append(summary);
      details.open = keys.length <= 3 && key == null;
      keys.slice(0, 500).forEach((child) => details.append(tree(value[child], child)));
      if (keys.length > 500) details.append(el('div', 'tree-row', 'ほか ' + (keys.length - 500) + ' 件'));
      return details;
    }
    const row = el('div', 'tree-row');
    if (key != null) row.append(el('span', 'k', key + ': '));
    const isString = typeof value === 'string';
    row.append(el('span', isString ? 's' : 'n', isString ? JSON.stringify(value) : String(value)));
    return row;
  }

  function show(result) {
    const box = $('view');
    if (result.kind === 'json') {
      const structured = el('div', 'tree');
      structured.append(tree(result.data));
      const raw = el('details', 'raw');
      raw.append(el('summary', null, 'JSONの原文'), el('pre', null, JSON.stringify(result.data, null, 2)));
      box.append(structured, raw);
    } else if (result.kind === 'diff') {
      if (!result.lines.length) box.textContent = '差分はありません。';
      for (const line of result.lines) {
        let tone = '';
        if (line.startsWith('+') && !line.startsWith('+++')) tone = 'ad';
        if (line.startsWith('-') && !line.startsWith('---')) tone = 'de';
        box.append(el('pre', tone, line));
      }
    } else {
      box.append(el('pre', null, result.text));
    }
    box.hidden = false;
  }

  function renderList() {
    const query = $('q').value.trim().toLowerCase();
    const matches = files.filter((file) => file.path.toLowerCase().includes(query));
    const buttons = matches.slice(0, 400).map((file) => {
      const button = el('button', 'file');
      button.type = 'button';
      if (file === selected) button.setAttribute('aria-current', 'true');
      button.append(el('span', 'file-name', file.path), el('span', 'meta', Math.ceil(file.size / 1024) + ' KB'));
      button.onclick = () => openFile(file, button);
      return button;
    });
    $('list').replaceChildren(...buttons);
    let message = files.length ? '一致するファイルがありません。' : '表示できるファイルがありません。';
    if (matches.length) {
      message = matches.length > buttons.length ? matches.length + ' 件中 ' + buttons.length + ' 件を表示' : matches.length + ' 件';
    }
    status('list-status', message);
  }

  async function loadView(file, revision, mode, button) {
    const request = ++viewRequest;
    $('current').hidden = !revision;
    $('view-mode').textContent = revision ? formatDate(revision.time) + ' · ' + button.textContent : '現在の内容';
    $('history').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button?.setAttribute('aria-pressed', 'true');
    $('view').hidden = true;
    $('view').replaceChildren();
    status('view-status', 'ファイルを読み込み中…');

    try {
      const result = revision
        ? await api('admin_file_rev', { path: file.path, rev: revision.rev, mode })
        : await api('admin_file', { path: file.path });
      if (request !== viewRequest) return;
      if (!result.ok) {
        status('view-status', 'ファイルを表示できませんでした。' + (result.error ? ' (' + result.error + ')' : ''));
        return;
      }
      show(result);
      status('view-status', '');
    } catch (error) {
      if (request === viewRequest) status('view-status', '読み込みに失敗しました。表示する内容を選び直してください。');
    }
  }

  async function loadHistory(file) {
    const request = ++historyRequest;
    const history = $('history');
    history.replaceChildren();
    status('history-status', '履歴を読み込み中…');
    try {
      const result = await api('admin_file_history', { path: file.path });
      if (request !== historyRequest) return;
      if (!result.ok) {
        status('history-status', '履歴を表示できませんでした。' + (result.error ? ' (' + result.error + ')' : ''));
        return;
      }
      if (result.no_repo) {
        status('history-status', '初回の日次バックアップが完了すると、履歴が表示されます。');
        return;
      }
      status('history-status', result.commits.length ? '' : 'このファイルのバックアップ履歴はありません。');
      for (const revision of result.commits) {
        const row = el('div', 'history-row');
        const time = el('time', 'meta', formatDate(revision.time));
        time.dateTime = revision.time;
        const actions = el('div', 'history-actions');
        for (const [label, mode] of [['当時の内容', 'view'], ['直前との差分', 'parent'], ['現在との差分', 'current']]) {
          const button = el('button', 'action', label);
          button.type = 'button';
          button.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-label', time.textContent + 'の' + label);
          button.onclick = () => {
            loadView(file, revision, mode, button);
            $('view-title').focus();
          };
          actions.append(button);
        }
        row.append(time, actions);
        history.append(row);
      }
    } catch (error) {
      if (request === historyRequest) status('history-status', '履歴の読み込みに失敗しました。ファイルを選び直してください。');
    }
  }

  function openFile(file, button) {
    selected = file;
    $('list').querySelector('[aria-current]')?.removeAttribute('aria-current');
    button.setAttribute('aria-current', 'true');
    $('empty').hidden = true;
    $('file').hidden = false;
    $('file-title').textContent = file.path;
    $('file-meta').textContent = '更新日時 ' + formatDate(file.mtime * 1000);
    loadView(file);
    loadHistory(file);
    $('file-title').focus();
  }

  function listError(title, description) {
    status('list-status', title);
    $('empty-title').textContent = title;
    $('empty-description').textContent = description;
  }

  async function init() {
    if (!sess?.session_token || !guild) {
      listError('ログインが必要です', '通常のログインを済ませてから、このページを開き直してください。');
      return;
    }
    try {
      const result = await api('admin_files');
      if (!result.ok) {
        if (result.error === 'not_admin') {
          listError('閲覧権限がありません', '選択中のサーバーの管理者アカウントで開いてください。');
        } else {
          listError('ファイル一覧を表示できませんでした', 'ページを開き直してください。');
        }
        return;
      }
      files = result.files;
      $('q').disabled = false;
      renderList();
      if (!files.length) {
        $('empty-title').textContent = 'ファイルがありません';
        $('empty-description').textContent = '閲覧できるファイルが追加されると一覧に表示されます。';
      }
    } catch (error) {
      listError('ファイル一覧の読み込みに失敗しました', '接続を確認して、ページを開き直してください。');
    }
  }

  $('q').oninput = renderList;
  $('current').onclick = () => {
    loadView(selected);
    $('view-title').focus();
  };
  init();
})();
