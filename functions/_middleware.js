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

const MAINTENANCE = true;

// サーバーが無くても動くページ（拡張子なし・小文字で比較）
const ALLOWED_PAGES = ["/serviceinfo", "/tancheck", "/tools"];

function isPageRequest(request, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const last = pathname.split("/").pop();
  if (last === "") return true; // "/"（index）
  if (/\.html$/i.test(last)) return true;
  return !last.includes("."); // 拡張子なし（/Cardmaker 等）
}

const PAGE = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>メンテナンス中 | 1I勉強会</title>
<style>
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#f4f6fb;color:#1f2937;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;padding:24px;box-sizing:border-box}
.card{max-width:420px;width:100%;background:#fff;border-radius:18px;padding:32px 24px;box-shadow:0 6px 24px rgba(0,0,0,.08);text-align:center}
.ic{width:56px;height:56px;margin:0 auto 14px}
h1{font-size:20px;margin:0 0 12px}
p{font-size:14px;line-height:1.8;margin:0 0 10px;color:#4b5563}
a{display:inline-block;margin-top:10px;color:#2563eb;font-size:14px}
</style></head><body><div class="card">
<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>
<h1>ただいまメンテナンス中です</h1>
<p>サーバーの不具合により、一時的にご利用いただけません。復旧までしばらくお待ちください。</p>
<p>ご不便をおかけして申し訳ありません。</p>
<a href="/ServiceInfo">サービス情報を見る</a>
</div></body></html>`;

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
