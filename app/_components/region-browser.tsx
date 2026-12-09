"use client";

import { useMemo, useState } from "react";
import type { ResearchWork } from "../_data/research-works";
import { displayVersion, workTypeLabel } from "../_data/work-genres";

// 都道府県の並び（北から順。JIS の都道府県コード順）
const PREFECTURES = ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県",
  "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"];

type Town = { region: string; prefecture: string; name: string; spots: number; works: Array<{ work: ResearchWork; spots: number; ready: boolean }> };

/** 「岩手県・久慈市」→ 都道府県と市町村（「熊本県・人吉・球磨地域」のように地域名に「・」が入るものもある） */
function splitTown(region: string) {
  const [prefecture, ...rest] = region.split("・");
  return { prefecture, name: rest.join("・") || prefecture };
}

/**
 * 地域（都道府県 → 市町村）から、その町が舞台の作品と聖地を探す。
 * 町ごとに「名物・お店を探す」から地元の食・文化の寄り道探しにもつなげる。
 */
export default function RegionBrowser({ works, readyRegions, openingKey, onOpen, onSearchFood }: {
  works: readonly ResearchWork[];
  /** 位置確認済みの聖地がある「作品ID/地域」 */
  readyRegions: ReadonlySet<string>;
  openingKey: string;
  onOpen: (workId: string, region: string) => void;
  onSearchFood: (word: string) => void;
}) {
  const towns = useMemo(() => {
    const byRegion = new Map<string, Town>();
    for (const work of works) {
      for (const region of work.regions) {
        const town = byRegion.get(region) ?? { region, ...splitTown(region), spots: 0, works: [] };
        const spots = work.region_counts[region] ?? 0;
        town.spots += spots;
        town.works.push({ work, spots, ready: readyRegions.has(`${work.id}/${region}`) });
        byRegion.set(region, town);
      }
    }
    for (const town of byRegion.values()) town.works.sort((a, b) => Number(b.ready) - Number(a.ready) || b.spots - a.spots);
    return [...byRegion.values()];
  }, [works, readyRegions]);

  const prefectures = useMemo(() => PREFECTURES.flatMap((name) => {
    const list = towns.filter((town) => town.prefecture === name).sort((a, b) => b.spots - a.spots);
    return list.length ? [{ name, towns: list, spots: list.reduce((sum, town) => sum + town.spots, 0) }] : [];
  }), [towns]);

  const [selected, setSelected] = useState("");
  const current = prefectures.find((item) => item.name === selected) ?? null;

  return <section className="region-browser" aria-labelledby="region-browser-heading">
    <div className="search-panel region-panel">
      <h2 id="region-browser-heading">都道府県を選ぶ</h2>
      {/* スマホでは47件のボタンが長くなりすぎるので、選択リストにする */}
      <select className="prefecture-select" aria-label="都道府県" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">都道府県を選んでください</option>
        {prefectures.map((item) => <option key={item.name} value={item.name}>{item.name}（{item.towns.length}か所）</option>)}
      </select>
      <div className="prefecture-chips" role="group" aria-label="都道府県">
        {prefectures.map((item) => <button type="button" key={item.name} aria-pressed={selected === item.name} className={selected === item.name ? "is-active" : ""}
          onClick={() => setSelected(selected === item.name ? "" : item.name)}>{item.name}<small>{item.towns.length}</small></button>)}
      </div>
    </div>
    <p className="field-hint">{current ? `${current.name}で、作品の舞台になった町は${current.towns.length}か所です。` : `作品の舞台になった町が、全国に${towns.length}か所あります。都道府県を選ぶと、町ごとの作品と聖地が見られます。`}</p>

    {current ? <div className="research-grid town-grid">{current.towns.map((town) => <article className="research-card town-card" key={town.region}>
      <p className="work-version"><span className="work-type">{town.prefecture}</span></p>
      <h3>{town.name}</h3>
      <p className="town-summary">作品 {town.works.length}本・聖地 {town.spots}か所</p>
      <div className="region-buttons">{town.works.map(({ work, spots, ready }) => {
        const key = `${work.id}/${town.region}`;
        const version = displayVersion(work.version);
        return <button type="button" key={key} className={ready ? "is-ready" : ""} disabled={Boolean(openingKey)} onClick={() => onOpen(work.id, town.region)}
          aria-label={`${work.title}・${town.region}のコースを作る`}>
          <span className="region-name town-work"><strong>{work.title}</strong><small>{workTypeLabel(work)}{version ? `・${version}` : ""}</small></span>
          <span className="region-meta">{openingKey === key ? "読み込み中…" : <>{ready ? <span className="ready-badge">位置確認済み</span> : null}{spots ? `${spots}か所` : null}<span aria-hidden="true" className="region-arrow">→</span></>}</span>
        </button>;
      })}</div>
      <button type="button" className="text-button town-food" onClick={() => onSearchFood(town.name.replace(/(市|町|村|地域)$/, ""))}>{town.name}の名物・お店を探す →</button>
    </article>)}</div> : null}
  </section>;
}
