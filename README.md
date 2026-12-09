# まちぽ

![まちぽ｜物語の場所から、まちを歩こう。](app/opengraph-image.png)

**デモ：** https://maratan-app.vercel.app/ ／ HACK STAGE STAGE3 オーディエンス賞

作品（ドラマ・アニメ・映画）と地域を選ぶと、聖地を巡る順番と移動時間の目安を作れるまち歩きコース作成アプリです。聖地と聖地の間や前後で、その地域の食や文化に触れられるお店・施設を Gemini と Google マップから探し、寄り道としてコースに組み込めます。仕様は [docs/seichi_requirements.md](docs/seichi_requirements.md) を参照してください。

## 開発

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # データ・分類・経路計算のテスト
npm run lint    # GitHub Actions でもプルリクエストごとに lint・test・build を実行します
npm run check:apis  # .env.local のキーで Places・Routes・Gemini に接続できるか確認
```

## 何ができるか（要件の軸）

選んだ聖地と、その間・前後で地域の食や文化にふれられるお店・施設をつないだコースの目安を作り、各区間の実際の移動は Google マップで確かめられます。

| 作品一覧の表示 | 聖地の位置 | 移動時間の目安 | 地域の寄り道 | 区間ごとのGoogleマップ |
|---|---|---|---|---|
| 「位置確認済み」の聖地 | 同梱データの確認済み座標 | Routes API で計算（出典つきの登録区間で補う） | Gemini＋Googleマップで探して区間の途中に入れる | あり |
| それ以外の聖地（調査リスト） | Places API の検索で推定 | Routes API で計算 | 同上 | あり |

1つの地域に両方の聖地があるときは、同じコース画面でまとめて選べます（同じ場所は位置確認済みのほうだけを出します）。

最初の地点までと最後の地点からの移動は、どちらの場合も計画に含めません。

ほかにできること：

- **地域から探す**：都道府県 → 町の順に、その町が舞台の作品と聖地の数を一覧できます。町ごとに「名物・お店を探す」から地元の食・文化の寄り道探しへ進めます。
- **食・お店から探す**：「うに」「地酒」「和菓子」などで、聖地がある地域の地元のお店・施設を探せます。AI（Gemini）が対応地域の中から名物の地域を選び、お店は Google Places の検索結果だけを表示します。お店を選ぶと、そのお店を寄り道に入れたコースが開きます。
- **聖地が1か所の地域**でも、その前後で寄れるお店・施設を入れたコースを作れます。
- **所要時間の目安**：どの地域でも「滞在＋移動」の合計を表示します（調査リストの聖地の滞在は20分の目安）。
- **コースの共有**：「このコースを共有する」で、選んだ聖地と選んだお店を含むリンクを共有できます。

## 環境変数

`.env.example` を `.env.local` にコピーして値を入れてください。

Gemini の「Google マップ グラウンディング」（寄り道探し）は、無料枠では使えない、または回数が少ない場合があります（`HTTP 429`）。その間も、寄り道は「Places の検索結果に Gemini が紹介文を付ける」予備の方法で探します。グラウンディングを使う場合は、Google AI Studio で課金を有効にしてください。

| 変数 | 用途 | 置き場所 |
|---|---|---|
| `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` / `NEXT_PUBLIC_GOOGLE_MAP_ID` | 聖地マップの表示。未設定時は OpenStreetMap を表示 | `.env.local` |
| `GOOGLE_ROUTES_API_KEY` | 地点間の移動時間の計算（サーバー専用） | `.env` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | 「食・お店から探す」の名物の地域選びと、地域の寄り道の紹介文（サーバー専用） | `.env` |
| `GEMINI_DETOUR_MODEL` | 地域の寄り道を Google マップ グラウンディングで探すモデル（既定 `gemini-3.5-flash`、使えなければ `gemini-2.5-flash`） | `.env` |
| `GOOGLE_PLACES_API_KEY` | 寄り道の実在・位置・営業状態の確認と、調査リストの地点の位置検索（Places API (New)。未設定時は `GOOGLE_ROUTES_API_KEY` を使う） | `.env` |

作品・聖地のデータはデータベースを使わず、アプリに同梱した JSON（`app/_data/`）で持っています。データの持ち方と、確認済みの聖地を追加する手順は [docs/research-csv-import.md](docs/research-csv-import.md) にあります。

費用と安全のための設定（Google Cloud の上限・予算アラート、API キーの制限）と、テストの動かし方は [docs/operations.md](docs/operations.md) にあります。

## 本番運用のメモ

- **外部 API の使いすぎ対策**：各 API ルートの回数制限（`app/_data/api-guard.ts`）はメモリ上の簡易版で、サーバーレスではインスタンスごとにしか効きません。Google Cloud でキーに「HTTP リファラー／API の制限」をかけ、予算アラートを設定してください。必要なら Vercel Firewall のレート制限ルールも追加します。
- **エラーの確認**：設定不足や外部 API の失敗は、利用者には「一時的に使えません」とだけ表示し、原因は `[machipo]` から始まるログとして Vercel の Logs に出します。
- **「食・お店から探す」の予備**：Gemini が使えないときも、例のキーワード（うに・地酒・和菓子など）は `app/_data/food-search.ts` の `KEYWORD_REGION_HINTS` で名物の地域を選びます。
