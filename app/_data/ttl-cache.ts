// サーバー内の小さな結果キャッシュ。同じ検索を短い間にくり返したとき、Google の API を何度も呼ばない（費用を抑える）。
// サーバーのインスタンスごとのキャッシュなので、確実な上限は Google Cloud 側の割り当て（クォータ）で決める。

export function createTtlCache<T>(ttlMs: number, max = 300) {
  const items = new Map<string, { at: number; value: T }>();
  return {
    get(key: string): T | undefined {
      const item = items.get(key);
      if (!item) return undefined;
      if (Date.now() - item.at >= ttlMs) { items.delete(key); return undefined; }
      return item.value;
    },
    set(key: string, value: T) {
      items.delete(key);
      if (items.size >= max) items.delete(items.keys().next().value!);
      items.set(key, { at: Date.now(), value });
    },
  };
}
