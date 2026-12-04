/*@ver*/(window.__jsVer=window.__jsVer||{})["Tools.js"]="e1f5a260d2";/*@end*/// ============================================================
//  Tools.js — 便利機能ページ
//  ・国語Ⅰ甲B 授業プリント①～③：写真6枚（選んだ順）→ 1つのPDF → 提出用ファイル名でダウンロード
//  ★ 写真はこの端末のブラウザ内だけで処理し、サーバーには送らない。
//  ★ PDFは外部ライブラリを使わず自前で組み立てる（各ページ=JPEG1枚。CSPの
//    img-srcに blob: が無いので、画像の読み込みは createImageBitmap を使い、
//    サムネイルは canvas.toDataURL（data:）で出す）。
//  ★ Common.js が SESSION_KEY / LOGIN_PATH / prefetchOtherPages を参照するので定義しておく。
// ============================================================
const SESSION_KEY = 'sl_session';
const LOGIN_PATH = '/Login.html';
function prefetchOtherPages() {}

(function () {
  const NEED = 6;
  const SUBJECT = '国語Ⅰ甲B授業プリント①～③';
  const SEP = '　';   // 名前と科目名の間は全角スペース
  const PROFILE_KEY = 'tools_kokugo_profile_v1';
  const MAX_EDGE = 2000;   // 長辺の上限(px)。大きすぎるとPDFが重くなるため縮小する
  const JPEG_Q = 0.85;

  const $ = (id) => document.getElementById(id);
  let items = [];          // {id, file, thumb}
  let seq = 0;
  let busy = false;

  $('tl-open-kokugo').addEventListener('click', () => {
    $('tl-menu').hidden = true; $('tl-kokugo').hidden = false; window.scrollTo(0, 0);
  });
  $('tl-back').addEventListener('click', () => {
    $('tl-kokugo').hidden = true; $('tl-menu').hidden = false;
  });

  (function restore() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch (e) {}
    let sid = p && p.sid || '';
    if (!sid) {
      const s = getLoginSession();
      const digits = s && s.student_id ? String(s.student_id).replace(/\D/g, '') : '';
      if (digits.length >= 2) sid = digits.slice(-2);
    }
    $('tl-sid').value = sid;
    $('tl-name').value = p && p.name || '';
  })();

  function toHalfDigits(s) { return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); }
  function cleanName(s) {
    // ファイル名に使えない文字・空白（全角含む）・制御文字を除く
    return s.replace(/[\\\/:*?"<>|\s\x00-\x1f]/g, '');
  }
  function fileBase() {
    const sid = toHalfDigits($('tl-sid').value).replace(/\D/g, '').slice(-2);
    const name = cleanName($('tl-name').value);
    return { sid, name, text: sid + name + SEP + SUBJECT };
  }
  function refreshForm() {
    const f = fileBase();
    $('tl-fname').textContent = (f.sid || f.name) ? f.text + '.pdf' : '';
    const c = $('tl-count');
    c.textContent = items.length + ' / ' + NEED + ' 枚' + (items.length > NEED ? '（多すぎます）' : '');
    c.className = 'tl-count' + (items.length === NEED ? ' is-ok' : items.length > NEED ? ' is-over' : '');
    const ready = items.length === NEED && f.sid.length === 2 && f.name.length > 0;
    $('tl-make').disabled = !ready || busy;
  }
  ['tl-sid', 'tl-name'].forEach((id) => $(id).addEventListener('input', refreshForm));

  $('tl-pick').addEventListener('click', () => $('tl-file').click());
  $('tl-file').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);   // 選択した順のまま
    e.target.value = '';
    setStatus('');
    for (const file of files) {
      if (items.length >= NEED) { setStatus('写真は' + NEED + '枚までです。', 'error'); break; }
      try {
        items.push({ id: ++seq, file, thumb: await makeThumb(file) });
      } catch (err) {
        setStatus('「' + file.name + '」は画像として読み込めませんでした。', 'error');
      }
    }
    renderThumbs(); refreshForm();
  });

  async function makeThumb(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    return c.toDataURL('image/jpeg', 0.7);
  }

  function renderThumbs() {
    const box = $('tl-thumbs');
    box.textContent = '';
    items.forEach((it, i) => {
      const card = document.createElement('div'); card.className = 'tl-thumb';
      const img = document.createElement('img'); img.src = it.thumb; img.alt = (i + 1) + '枚目';
      const no = document.createElement('span'); no.className = 'tl-thumb-no'; no.textContent = String(i + 1);
      const bar = document.createElement('div'); bar.className = 'tl-thumb-bar';
      const mk = (label, cls, disabled, fn) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
        if (cls) b.className = cls; b.disabled = disabled; b.addEventListener('click', fn); return b;
      };
      bar.appendChild(mk('←', '', i === 0, () => move(i, -1)));
      bar.appendChild(mk('✕', 'tl-del', false, () => { items.splice(i, 1); renderThumbs(); refreshForm(); }));
      bar.appendChild(mk('→', '', i === items.length - 1, () => move(i, 1)));
      card.append(img, no, bar);
      box.appendChild(card);
    });
  }
  function move(i, d) {
    const j = i + d; if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]]; renderThumbs();
  }

  function setStatus(msg, kind) {
    const el = $('tl-status'); el.textContent = msg || '';
    el.className = 'tl-status' + (kind ? ' is-' + kind : '');
  }

  async function toJpeg(file) {
    const bmp = await createImageBitmap(file);   // EXIFの向きは既定で反映される
    const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);   // 透過PNGの背景が黒くならないように
    ctx.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', JPEG_Q));
    if (!blob) throw new Error('jpeg');
    return { w, h, bytes: new Uint8Array(await blob.arrayBuffer()) };
  }

  // A4（向きは写真に合わせる）の各ページに、写真を最大サイズで中央に置く
  function buildPdf(imgs) {
    const enc = new TextEncoder();
    const chunks = []; let len = 0; const offs = [];
    const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; put(n + ' 0 obj\n'); put(body); put('\nendobj\n'); };
    const nPages = imgs.length;
    // 番号: 1=Catalog 2=Pages、各ページ i: 3+3i=Page, 4+3i=Content, 5+3i=Image
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + nPages + ' /Kids [' + imgs.map((_, i) => (3 + 3 * i) + ' 0 R').join(' ') + '] >>');
    imgs.forEach((im, i) => {
      const land = im.w > im.h;
      const PW = land ? 841.89 : 595.28, PH = land ? 595.28 : 841.89;
      const s = Math.min(PW / im.w, PH / im.h), dw = im.w * s, dh = im.h * s;
      const x = (PW - dw) / 2, y = (PH - dh) / 2;
      const content = 'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' cm /Im0 Do Q';
      obj(3 + 3 * i, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW.toFixed(2) + ' ' + PH.toFixed(2) + '] /Resources << /XObject << /Im0 ' + (5 + 3 * i) + ' 0 R >> >> /Contents ' + (4 + 3 * i) + ' 0 R >>');
      obj(4 + 3 * i, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      offs[5 + 3 * i] = len;
      put((5 + 3 * i) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n');
      put(im.bytes); put('\nendstream\nendobj\n');
    });
    const total = 3 + 3 * nPages;
    const xref = len;
    put('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (let n = 1; n < total; n++) put(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  $('tl-make').addEventListener('click', async () => {
    if (busy) return;
    const f = fileBase();
    if (items.length !== NEED || f.sid.length !== 2 || !f.name) { refreshForm(); return; }
    busy = true; refreshForm(); setStatus('PDFを作成中…（写真の大きさによって少し時間がかかります）');
    try {
      const imgs = [];
      for (const it of items) imgs.push(await toJpeg(it.file));   // 並び順どおりに処理
      const blob = buildPdf(imgs);
      try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ sid: f.sid, name: $('tl-name').value.trim() })); } catch (e) {}
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url; a.download = f.text + '.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setStatus('ダウンロードしました：' + f.text + '.pdf', 'ok');
    } catch (err) {
      setStatus('PDFの作成に失敗しました。写真を選び直してもう一度お試しください。', 'error');
    } finally {
      busy = false; refreshForm();
    }
  });

  refreshForm();
})();

renderDrawerAccount();
hideLoadingFallback();
