# 聖地データの持ち方と追加手順

作品・聖地のデータはデータベースを使わず、アプリに同梱した JSON で持っています（2026年12月に Supabase から移行）。

| ファイル | 中身 | 画面での使われ方 |
|---|---|---|
| `app/_data/research-works-preview.json` | 調査CSV（233地点）から集約した作品一覧（93作品） | 作品一覧・検索 |
| `app/_data/research-spots-preview.json` | 調査CSVの地点（出典付き、座標は未確認） | 調査リストのコース（位置は Places API で推定） |
| `app/_data/oshiwaku-spots-preview.json` | 推しワク掲載の補足地点（現地未確認） | 同上 |
| `app/_data/fan-spots.json` | **ファンが見つけた聖地（非公式）**。見つけた人の投稿を出典にする | 調査リストのコース（「非公式」タグと発見者のクレジット付き） |
| `app/_data/verified-seichi.json` | **位置確認済みの聖地**（作品との関係の出典と、座標の出典がある地点。訪問条件は確認できたものだけ）、出典のある移動区間、AniList ID | 「位置確認済み」の聖地、AniList からの照合 |

## 聖地の考え方

聖地は、作品の公式や自治体が発表していない限り、ファンが見つけて広まるものです。そのため、

- 出典は2種類に分けます。**公式**（作品公式・自治体・観光協会・施設など）と、**非公式**（ファンが見つけて発信したもの）です。
- 非公式の聖地は、見つけた人の投稿・ブログの URL を出典にし、表示名をクレジットします。画面では「非公式」タグを付けて、公式の発表と区別します。
- 公開されているブログや投稿を出典にするときは、**リンクと表示名のクレジットだけ**で紹介し、文章や写真は転載しません。「作品では」の説明は投稿の内容をもとに自分の言葉で書きます。
- 投稿者から訂正・削除の依頼があれば、すぐに直します（フッターの「掲載内容の訂正・削除の依頼」から届きます）。
- 学校・住宅・私有地の敷地内の場所はのせません。
- 座標は OpenStreetMap などの地物の中心で、作品と同じ撮影位置とは限りません（画面にも表示しています）。
- 学校・住宅地・私有地など、立ち入りに配慮が必要な場所は注意書きを付けます。
- 外部の聖地マップ（聖地マップ、推しワク、Anitabi など）の文章・画像・座標を一括で転載しません。見つけるきっかけに使い、事実は出典で確かめて独自に書きます。

## ファンが見つけた聖地（非公式）を追加する

サイトの「聖地の情報を送る」から、GitHub の Issue フォーム（`.github/ISSUE_TEMPLATE/seichi.yml`）で情報が届きます。内容と掲載の許可を確認したら、`app/_data/fan-spots.json` の `spots` に追加します。

```json
{
  "id": "fan_hida-kosen-bridge",
  "workId": "w_acbf524039d3e2",
  "name": "飛騨古川駅の跨線橋",
  "region": "岐阜県・飛騨市",
  "granularity": "地点",
  "relationship": "瀧たちが飛騨古川駅を見下ろす場面（作品のどの場面かを自分の言葉で）",
  "sourceUrl": "https://（見つけた人の投稿の URL）",
  "sourceStage": "ファン発見",
  "sourceKind": "unofficial",
  "discoverer": { "name": "@handle", "url": "https://（任意：本人のプロフィール）" }
}
```

- `id` は `fan_` ＋ 英小文字・数字・ハイフン
- `workId`・`region` は `research-works-preview.json` の作品と同じ表記。一覧にない作品は、同じファイルの `works` に作品を足す
- 位置はコース作成時に Google マップの検索で推定するので、座標は不要です（Google マップで見つかる名前にする）
- `npm test` で、出典 URL・表示名・作品と地域の表記をチェックできます

## 確認済みの聖地を追加する

`app/_data/verified-seichi.json` の `spots` に1件追加します。主な項目：

- `id`：`p_` ＋ 英小文字・数字（重複しないもの）
- `work_id`：`research-works-preview.json` の作品 ID。`region` はその作品の `regions` にある表記と同じにする
- `latitude` / `longitude`、`coordinate_source_url`（座標の根拠）
- `source_url`（作品との関係の根拠）、`relationship_note`（どの場面か）、`access_note`（見学方法・注意）
- `stay_minutes`（5〜180）、`closed_weekdays`（0=日〜6=土）、`hours_status`・`reservation_status`・`admission_yen`

出典のある移動時間があれば `legs` に `{ from_spot_id, to_spot_id, mode, minutes, source_url }` を追加します（逆方向は推測で入れない）。Routes API のキーがあれば、区間はコース作成時に自動計算されます。

追加したら `npm test` と `npm run build` で確認してください。

## 調査リストを作り直す

元の調査CSVから `node scripts/build-research-spots.mjs <CSVのパス>` で `research-spots-preview.json` を作り直せます。以前の Supabase 用の SQL（migrations・seed）は、コミット `f25735b` 以前の `supabase/` にあります。

## 位置確認済みの聖地を増やすとき

1. 調査リスト（`research-spots-preview.json` / `fan-spots.json` など）にある地点から選ぶ。作品との関係の出典（`source_url`）はその地点の出典を使う。
2. 座標は、地点の記事・地図データなど**出典を示せるもの**から取り、`coordinate_source_url` に入れる（例：英語版 Wikipedia の記事、OpenStreetMap の要素）。
3. 営業時間・予約・入場料は、公式情報で確かめられたものだけ入れる。確かめていないものは `hours_status: "unknown"`、`reservation_status: "unknown"`、`admission_yen: null` にする。
4. 同じ地域の調査リストの地点と名前が同じ（表記ゆれを含む）場合、コース画面では位置確認済みのほうだけが表示される（`app/_data/seichi-merge.ts`）。

### 訪問条件（hours_status / reservation_status / admission_yen）の決め方

- 公式・観光協会などの情報で確かめたものだけを入れ、確かめた出典を `conditions_source_url` に入れる（画面に「訪問条件の出典」として出る）。
- 駅（駅舎の外観・駅前の見学）、橋、温泉街・商店街などの屋外の公共の場所は、時間の制限なし（`no_hours`）・予約不要・無料として扱う。駅のホームや建物の中に入る場所はこの扱いにしない。
- 公園でも、有料の期間や有料の施設がある場合は `access_note` に書く。
- 「時間の制限なし・予約不要」がそろった地点だけのコースは、画面で「収まる目安です」と言い切る。それ以外は「要確認あり」になる。
