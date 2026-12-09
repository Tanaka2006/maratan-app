# 聖地データの持ち方と追加手順

作品・聖地のデータはデータベースを使わず、アプリに同梱した JSON で持っています（2026年12月に Supabase から移行）。

| ファイル | 中身 | 画面での使われ方 |
|---|---|---|
| `app/_data/research-works-preview.json` | 調査CSV（233地点）から集約した作品一覧（93作品） | 作品一覧・検索 |
| `app/_data/research-spots-preview.json` | 調査CSVの地点（出典付き、座標は未確認） | 調査リストのコース（位置は Places API で推定） |
| `app/_data/oshiwaku-spots-preview.json` | 推しワク掲載の補足地点（現地未確認） | 同上 |
| `app/_data/verified-seichi.json` | **確認済みの聖地**（座標・訪問条件・出典を確認した地点）、出典のある移動区間、AniList ID | 「所要時間つき」のコース、AniList からの照合 |

## 聖地の考え方

聖地は、作品の公式や自治体が発表していない限り、ファンが見つけて広まるものです。そのため、

- 「作品との関係」は、公式・自治体・観光協会・施設公式など、**確認できる出典の URL** を必ず付けます。ファンの発見だけが根拠の地点は、調査リスト（現地未確認・出典を確認中）として扱い、確認済みには入れません。
- 座標は OpenStreetMap などの地物の中心で、作品と同じ撮影位置とは限りません（画面にも表示しています）。
- 学校・住宅地・私有地など、立ち入りに配慮が必要な場所は注意書きを付けます。
- 外部の聖地マップ（聖地マップ、推しワク、Anitabi など）の文章・画像・座標を一括で転載しません。見つけるきっかけに使い、事実は出典で確かめて独自に書きます。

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
