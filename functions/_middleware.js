// ============================================================
//  functions/_middleware.js — 緊急メンテナンス表示
//  ─────────────────────────────────────────────
//  ★ 追加（2026/12/26）：バックエンドサーバーが停止している間、
//    サーバーが必要なページ・APIを「メンテナンス中」表示に差し替える。
//    復旧したら下の MAINTENANCE を false にしてpushするだけで元に戻る。
//  ・サーバー不要のページ（サービス情報・単位チェッカー・便利機能）と
//    静的ファイル（JS/CSS/画像）はそのまま配信する。
//  ・/api/* は 503 の JSON（error: "maintenance"）を返す。
//  ・ページ（HTML）は 503 のメンテナンス画面を返す。
// ============================================================

const MAINTENANCE = false;

// サーバーが無くても動くページ（拡張子なし・小文字で比較）
const ALLOWED_PAGES = ["/serviceinfo", "/tancheck", "/tools"];

function isPageRequest(request, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const last = pathname.split("/").pop();
  if (last === "") return true; // "/"（index）
  if (/\.html$/i.test(last)) return true;
  return !last.includes("."); // 拡張子なし（/Cardmaker 等）
}

const PAGE = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>緊急メンテナンス中 | 勉強会web</title>
<style>
  :root {
    --bg: #eef1f3;
    --ink: #1d2a33;
    --sub: #55646f;
    --line: #c9d2d8;
    --tape: #f2b600;
    --link: #0b5c8f;
    color-scheme: light dark;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #141b20;
      --ink: #e8eef2;
      --sub: #9aa8b2;
      --line: #2e3a42;
      --link: #7cc4f0;
    }
  }

  * { box-sizing: border-box; }

  html, body { min-height: 100%; margin: 0; }

  body {
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--ink);
    font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Noto Sans JP", Meiryo, sans-serif;
    line-height: 1.8;
  }

  /* 工事テープ風の帯(この画面で唯一動く要素) */
  .tape {
    height: 28px;
    background: repeating-linear-gradient(
      -45deg,
      var(--tape) 0 20px,
      #1d2a33 20px 40px
    );
    background-size: 56.57px 56.57px;
    animation: slide 3s linear infinite;
  }
  @keyframes slide {
    to { background-position: 56.57px 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .tape { animation: none; }
  }

  main {
    flex: 1;
    width: 100%;
    max-width: 40rem;
    margin: 0 auto;
    padding: 12vh 1.5rem 3rem;
  }

  h1 {
    margin: 0 0 1.25rem;
    font-size: clamp(1.9rem, 6vw, 2.75rem);
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: 0.02em;
  }

  .lead {
    margin: 0 0 2.5rem;
    color: var(--sub);
  }

  dl {
    margin: 0 0 2.5rem;
    border-top: 1px solid var(--line);
  }
  .row {
    display: grid;
    grid-template-columns: 7.5rem 1fr;
    gap: 1rem;
    padding: 0.9rem 0;
    border-bottom: 1px solid var(--line);
  }
  dt { margin: 0; color: var(--sub); font-weight: 700; }
  dd { margin: 0; }

  .note { margin: 0 0 1rem; color: var(--sub); font-size: 0.9rem; }

  a { color: var(--link); text-underline-offset: 0.2em; }
  a:focus-visible { outline: 3px solid var(--tape); outline-offset: 3px; border-radius: 2px; }

  footer {
    padding: 1.5rem;
    border-top: 1px solid var(--line);
    color: var(--sub);
    font-size: 0.85rem;
    text-align: center;
  }

  @media (max-width: 480px) {
    .row { grid-template-columns: 1fr; gap: 0.1rem; }
  }
</style>
</head>
<body>
  <div class="tape" aria-hidden="true"></div>

  <main>
    <h1>ただいま緊急メンテナンス中です</h1>
    <p class="lead">
      サーバーの故障により、現在サービスをご利用いただけません。
      復旧作業を進めていますので、しばらくお待ちください。
    </p>

    <dl>
      <div class="row">
        <dt>メンテナンス時間</dt>
        <dd>2026年12月26日(土) 〜 復旧まで(未定)</dd>
      </div>
      <div class="row">
        <dt>影響のある機能</dt>
        <dd>ログイン、予定・時間割・カード・お知らせ・学習ログ・クイズなど、サーバーが必要な機能</dd>
      </div>
    </dl>

    <p class="note">復旧の時期は未定です。復旧次第、通常どおりご利用いただけます。</p>
    <p class="note">サーバーを必要としない <a href="/ServiceInfo">サービス情報</a> と <a href="/TanCheck">単位チェッカー</a> は、引き続きご利用いただけます。</p>
  </main>

  <footer>&copy; 2026 chiro377</footer>
</body>
</html>`;

export async function onRequest(context) {
  if (!MAINTENANCE) return context.next();
  const { request } = context;
  const { pathname } = new URL(request.url);
  const lower = pathname.toLowerCase().replace(/\.html$/, "");

  if (pathname.startsWith("/api/")) {
    return new Response(JSON.stringify({ ok: false, error: "maintenance" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": "3600" },
    });
  }
  const isCallback = pathname === "/discord_oauth_callback";
  if (isCallback || (isPageRequest(request, pathname) && !ALLOWED_PAGES.includes(lower))) {
    return new Response(PAGE, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600" },
    });
  }
  return context.next();
}
