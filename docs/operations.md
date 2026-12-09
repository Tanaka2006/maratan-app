# 運用メモ（費用と安全のための設定）

まちぽは Google の API（Places API (New)・Routes API・Gemini API）を使います。アプリ側にも連打の制限とキャッシュがありますが、サーバーのインスタンスごとの仕組みなので、**確実な上限は Google Cloud 側で決めてください。**

## アプリ側でしていること

| 仕組み | 場所 | 内容 |
|---|---|---|
| 連打の制限 | `app/_data/api-guard.ts` | 1つの IP から1分あたりの回数を制限（寄り道探し 6回、お店の検索・移動時間 12回など） |
| 送信元の確認 | `rejectCrossOrigin` | ほかのサイトからの呼び出しを断る |
| 結果のキャッシュ | `app/_data/ttl-cache.ts` | 同じ寄り道探し・同じキーワードの検索は1時間、前の結果を使う |
| 移動時間のキャッシュ | `app/_data/google-routes.ts` | 同じ区間・同じ日は1時間、前の結果を使う |
| キーを画面に出さない | `serviceUnavailable` | 設定が足りないときも、環境変数名などは利用者に見せずログにだけ出す |

## Google Cloud で設定すること（おすすめ）

1. **予算アラート**：Google Cloud コンソールの「お支払い」→「予算とアラート」で、月の予算（例：1,000円）と通知（50%・90%・100%）を作る。予算を超えても API は自動では止まらないので、次の割り当ての設定と組み合わせる。
2. **API ごとの1日の上限（割り当て）**：「API とサービス」→ 各 API（Places API (New)、Routes API）→「割り当てとシステム上限」で、1日あたりのリクエスト数の上限を下げる。上限に達すると、その日はアプリの寄り道探しが「一時的に使えません」と表示されるだけで、ほかの機能は使える。
3. **API キーの制限**：「API とサービス」→「認証情報」で、
   - サーバー用のキー（`GOOGLE_PLACES_API_KEY`・`GOOGLE_ROUTES_API_KEY`）は「API の制限」で使う API だけに絞る。
   - ブラウザ用のキー（`NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`）は「ウェブサイトの制限」で `https://maratan-app.vercel.app/*` などアプリのドメインだけにし、「API の制限」で Maps JavaScript API だけにする。
4. **Gemini API**：Google AI Studio の利用状況と上限を確認する。

## Vercel で確認すること

- 環境変数：`GOOGLE_PLACES_API_KEY`、`GOOGLE_ROUTES_API_KEY`、`GEMINI_API_KEY`（任意で `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`、`NEXT_PUBLIC_GOOGLE_MAP_ID`、`NEXT_PUBLIC_SITE_URL`）。
- 使っていない `NEXT_PUBLIC_SUPABASE_*` は削除してよい（Supabase はもう使っていない）。
- うまく動かないときは、Vercel のログで `[machipo]` から始まる行を探す。

## テスト

- `npm test`：データと計算の単体テスト
- `npm run build && npm run test:e2e`：画面の動きを確かめる E2E テスト（Playwright）。外部 API のキーは使わない。CI でも自動で実行する。
- 作品や地域を増やしたら、共有プレビュー画像用のフォントを作り直す：`python3 scripts/build-og-font.py`（fontTools が必要：`pip install fonttools`）
