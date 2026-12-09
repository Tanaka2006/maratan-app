// API ルートで共通に使う、送信元の確認・回数制限・設定不足の応答（サーバー専用）。

/**
 * IP ごとの簡易な回数制限。
 * 注意：メモリ上の記録なので、Vercel のようにインスタンスが複数・再起動するサーバーレス環境では
 * インスタンスごとにしか効かない。外部 API の課金を確実に守るには、Vercel Firewall のレート制限ルールや
 * Upstash などの共有ストアを併用し、Google Cloud 側でもキーの制限と予算アラートを設定すること。
 */
export function createRateLimiter(limitPerMinute: number) {
  const requestTimes = new Map<string, number[]>();
  return function rateLimited(request: Request) {
    const ip = clientIp(request);
    const now = Date.now();
    for (const [key, times] of requestTimes) {
      const recent = times.filter((time) => now - time < 60_000);
      if (recent.length) requestTimes.set(key, recent);
      else requestTimes.delete(key);
    }
    const times = requestTimes.get(ip) ?? [];
    if (times.length >= limitPerMinute) return true;
    requestTimes.set(ip, [...times, now]);
    return false;
  };
}

export function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** ほかのサイトから送られた POST を断る。拒否するときは応答を返す。 */
export function rejectCrossOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "許可されていない送信元です。" }, { status: 403 });
  return null;
}

/**
 * サーバーの設定（環境変数）が足りないときの応答。
 * 利用者には環境変数名などの内部情報を見せず、原因はサーバーのログにだけ残す。
 */
export function serviceUnavailable(feature: string, detail: string, extra: Record<string, unknown> = {}) {
  console.error(`[machipo] ${feature}: ${detail}`);
  return Response.json({ error: `${feature}は、いま一時的に使えません。時間をおいてもう一度お試しください。`, ...extra }, { status: 503 });
}
