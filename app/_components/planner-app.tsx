"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MatchedWork, VerifiedLeg, VerifiedSpot } from "../_data/anilist-types";
import type { ResearchCatalog, ResearchWork } from "../_data/research-works";
import { displayVersion, matchesGenre, workTypeLabel, type GenreFilter } from "../_data/work-genres";
import { courseUrl, readCourseUrl, type CourseOptions } from "../_data/course-url";
import { seichiSubmitUrl } from "../_data/seichi-source";
import AniListLookup from "./anilist-lookup";
import DetourSearch, { type ExampleTown } from "./detour-search";
import RegionBrowser from "./region-browser";
import ResearchCourse from "./research-course";
import VerifiedSpotMap from "./verified-spot-map";

type VerifiedSelection = {
  work: MatchedWork;
  spots: VerifiedSpot[];
  legs: VerifiedLeg[];
  region: string;
  options?: CourseOptions;
};

type PublishedWork = MatchedWork & { category: string | null; spotCounts?: Record<string, number> };
/** 同じタイトルの作品（ゆるキャン△ 第1期／SEASON2 など）を1枚のカードにまとめる。 */
type WorkGroup = { key: string; title: string; works: ResearchWork[] };

const APP_TITLE = "まちぽ｜物語の場所から、まちを歩こう。";
const INITIAL_VISIBLE = 12;
const genreOptions: GenreFilter[] = ["すべて", "ドラマ", "アニメ", "映画"];

function normalizeSearch(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("ja-JP").replace(/\s+/g, "");
}

function readUrl() {
  return readCourseUrl(window.location.search);
}

function SearchIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
}

function PinIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
}

function groupByTitle(works: readonly ResearchWork[]): WorkGroup[] {
  const groups = new Map<string, WorkGroup>();
  for (const work of works) {
    const key = normalizeSearch(work.title);
    const group = groups.get(key);
    if (group) group.works.push(work);
    else groups.set(key, { key, title: work.title, works: [work] });
  }
  return [...groups.values()];
}

/** カードに出す「アニメ・第1期」のような種類と版の表記。 */
function workLabel(work: ResearchWork) {
  const version = displayVersion(work.version);
  return `${workTypeLabel(work)}${version ? `・${version}` : ""}`;
}

export default function PlannerApp({ researchCatalog, publishedWorks, initialCourse = false }: { researchCatalog: ResearchCatalog; publishedWorks: PublishedWork[]; initialCourse?: boolean }) {
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<"works" | "regions" | "detours">("works");
  // 「地域から探す」→「名物・お店を探す」で渡す検索語。変わるたびに食・お店の検索を作り直す。
  const [foodQuery, setFoodQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState<GenreFilter>("すべて");
  const [selection, setSelection] = useState<VerifiedSelection | null>(null);
  const [researchSelection, setResearchSelection] = useState<{ work: ResearchWork; region: string; options?: CourseOptions } | null>(null);
  const [openingKey, setOpeningKey] = useState("");
  const [openError, setOpenError] = useState("");
  const [showAll, setShowAll] = useState(false);
  // 共有リンク（?work=…&region=…）で開いたときは、コースを開き終えるまで一覧を出さない（一瞬一覧が見えてしまうのを防ぐ）。
  const [restoring, setRestoring] = useState(initialCourse);
  const listScroll = useRef(0);

  const query = normalizeSearch(search.trim());
  const publishedById = useMemo(() => new Map(publishedWorks.map((work) => [work.id, work])), [publishedWorks]);

  // 地図・所要時間を出せる作品を先頭に、次に「1つの地域で巡れる聖地が多い」作品を前に並べる（コースを作りやすい順）。
  const orderedWorks = useMemo(() => {
    const spotsInBestRegion = (work: ResearchWork) => {
      const published = publishedById.get(work.id);
      return Math.max(0, ...Object.values(published?.spotCounts ?? {}), ...Object.values(work.region_counts));
    };
    return researchCatalog.works.map((work, index) => ({ work, index, ready: publishedById.has(work.id) ? 1 : 0, spots: Math.min(spotsInBestRegion(work), 3) }))
      .sort((a, b) => b.ready - a.ready || b.spots - a.spots || a.index - b.index)
      .map(({ work }) => work);
  }, [researchCatalog.works, publishedById]);

  const matchingWorks = orderedWorks.filter((work) =>
    matchesGenre(work, genreFilter) && normalizeSearch(`${work.title}${work.version ?? ""}${work.regions.join("")}`).includes(query),
  );
  const filtering = Boolean(query) || genreFilter !== "すべて";
  const matchingGroups = groupByTitle(matchingWorks);
  const totalGroups = useMemo(() => groupByTitle(researchCatalog.works).length, [researchCatalog.works]);
  const visibleGroups = filtering || showAll ? matchingGroups : matchingGroups.slice(0, INITIAL_VISIBLE);
  const showAniList = [...search.trim()].length >= 2 && matchingWorks.length === 0 && (genreFilter === "すべて" || genreFilter === "アニメ");

  const showCourse = useCallback((title: string, region: string) => {
    // サーバー側の generateMetadata（共有リンクのプレビュー）と同じ書き方にそろえる
    document.title = `${title}の聖地巡礼コース（${region.replace("・", " ")}）｜まちぽ`;
    window.scrollTo({ top: 0 });
  }, []);

  const clearCourse = useCallback(() => {
    setSelection(null);
    setResearchSelection(null);
    document.title = APP_TITLE;
    const saved = listScroll.current;
    requestAnimationFrame(() => window.scrollTo({ top: saved }));
  }, []);

  const loadWork = useCallback(async (workId: string, region: string, options: CourseOptions = {}) => {
    setOpenError("");
    const work = researchCatalog.works.find((item) => item.id === workId);
    const published = publishedWorks.find((item) => item.id === workId);
    if (published?.regions.includes(region)) {
      setOpeningKey(`${workId}/${region}`);
      try {
        const response = await fetch(`/api/spots?workId=${encodeURIComponent(workId)}`);
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.spots) || !data.spots.length) throw new Error(data.error || "地図に表示できる聖地がありません。");
        setResearchSelection(null);
        setSelection({ work: published, spots: data.spots, legs: data.legs, region, options });
        showCourse(published.title, region);
        return true;
      } catch (error) {
        setOpenError(error instanceof Error ? error.message : "聖地を取得できませんでした。時間をおいて再度お試しください。");
        return false;
      } finally { setOpeningKey(""); }
    }
    if (work?.regions.includes(region)) {
      setSelection(null);
      setResearchSelection({ work, region, options });
      showCourse(work.title, region);
      return true;
    }
    setOpenError("指定された作品・地域が見つかりませんでした。一覧から選び直してください。");
    return false;
  }, [researchCatalog.works, publishedWorks, showCourse]);

  async function openWork(workId: string, region: string, options: CourseOptions = {}) {
    listScroll.current = window.scrollY;
    const opened = await loadWork(workId, region, options);
    if (opened) window.history.pushState({ machipo: true }, "", courseUrl(workId, region, options));
  }

  // 共有URL・再読み込みで指定された画面を開く。
  useEffect(() => {
    const target = readUrl();
    // initialCourse はサーバーが同じ URL から決めているので、指定がなければ restoring は最初から false。
    if (!target) return;
    // 描画が終わってから開く（effect の中で同期的に state を変えない）。
    void Promise.resolve().then(() => loadWork(target.workId, target.region, target.options)).then((opened) => {
      if (!opened) window.history.replaceState(null, "", window.location.pathname);
      setRestoring(false);
    });
    // 初回表示時だけ実行する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ブラウザの「戻る」「進む」に追従する。
  useEffect(() => {
    function onPopState() {
      const target = readUrl();
      if (target) void loadWork(target.workId, target.region, target.options);
      else clearCourse();
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [loadWork, clearCourse]);

  function backToList() {
    if ((window.history.state as { machipo?: boolean } | null)?.machipo) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    clearCourse();
  }

  function goHome() {
    setSearch("");
    setGenreFilter("すべて");
    setShowAll(false);
    setOpenError("");
    listScroll.current = 0;
    if (selection || researchSelection) window.history.pushState(null, "", window.location.pathname);
    clearCourse();
  }

  function openAniListWork(work: MatchedWork, spots: VerifiedSpot[], legs: VerifiedLeg[], region: string) {
    listScroll.current = window.scrollY;
    setResearchSelection(null);
    setSelection({ work, spots, legs, region });
    window.history.pushState({ machipo: true }, "", courseUrl(work.id, region));
    showCourse(work.title, region);
  }

  const searchModes = [{ mode: "works", label: "作品から探す" }, { mode: "regions", label: "地域から探す" }, { mode: "detours", label: "食・お店から探す" }] as const;
  // タブは左右キーで切り替えられるようにする（WAI-ARIA のタブの操作）。
  function onTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = searchModes.findIndex((item) => item.mode === searchMode);
    const next = searchModes[(index + (event.key === "ArrowRight" ? 1 : searchModes.length - 1)) % searchModes.length].mode;
    setSearchMode(next);
    document.getElementById(`tab-${next}`)?.focus();
  }
  // 「食・お店から探す」の例：聖地が多い町を5つ（押すとその町の名物・地元のお店を探す）
  const exampleTowns: ExampleTown[] = (() => {
    const spots = new Map<string, number>();
    for (const work of researchCatalog.works) for (const [region, count] of Object.entries(work.region_counts)) spots.set(region, (spots.get(region) ?? 0) + count);
    return [...spots].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([region]) => {
      const town = region.split("・").slice(1).join("・") || region;
      const word = town.replace(/(市|町|村|地域)$/, "");
      return { label: `${word}の名物`, word };
    });
  })();
  const readyRegions = new Set(publishedWorks.flatMap((work) => work.regions.map((region) => `${work.id}/${region}`)));

  return (
    <div className="app-shell">
      <header className="app-header">
        <button className="brand" type="button" onClick={goHome} aria-label="まちぽ トップへ戻る">
          <span className="brand-mark"><Image src="/app-icon.png" alt="" width={56} height={50} priority /></span>
          <span><strong>まちぽ</strong><small>物語の場所から、まちを歩こう。</small></span>
        </button>
      </header>

      <main>
        {selection ? <VerifiedSpotMap key={`${selection.work.id}/${selection.region}/${selection.options?.pin ?? ""}/${selection.options?.spots?.join(",") ?? ""}`} work={selection.work} spots={selection.spots} region={selection.region} options={selection.options} onBack={backToList} /> : null}
        {!selection && researchSelection ? <ResearchCourse key={`${researchSelection.work.id}/${researchSelection.region}/${researchSelection.options?.pin ?? ""}/${researchSelection.options?.spots?.join(",") ?? ""}`} work={researchSelection.work} region={researchSelection.region} options={researchSelection.options} onBack={backToList} /> : null}
        {/* 一覧・検索結果は、コース画面を開いている間も残しておき、戻ったときにそのまま見られるようにする。 */}
        {restoring && !selection && !researchSelection ? <section className="screen-section"><p className="loading-note" role="status">共有されたコースを読み込んでいます…</p></section> : null}
        <div hidden={Boolean(selection || researchSelection || restoring)}>
          <section className="screen-section intro-section">
            <h1><span>あの物語の場所から、</span><span><em>まちの魅力</em>へ。</span></h1>
            <p className="lead">好きな作品の聖地と、その間で寄れる地元の味・文化スポットをつないだコースを作れます。食べたいもの・買いたいものから探すこともできます。</p>

            <div className="search-mode-tabs" role="tablist" aria-label="探し方" onKeyDown={onTabKeyDown}>
              {searchModes.map(({ mode, label }) => <button key={mode} id={`tab-${mode}`} type="button" role="tab" aria-selected={searchMode === mode} aria-controls={`panel-${mode}`} tabIndex={searchMode === mode ? 0 : -1}
                className={searchMode === mode ? "is-active" : ""} onClick={() => setSearchMode(mode)}>{label}</button>)}
            </div>

            <div role="tabpanel" id={`panel-${searchMode}`} aria-labelledby={`tab-${searchMode}`}>
            {searchMode === "regions" ? <RegionBrowser works={researchCatalog.works} readyRegions={readyRegions} openingKey={openingKey} onOpen={(workId, region) => void openWork(workId, region)}
              onSearchFood={(word) => {
                setFoodQuery(word);
                setSearchMode("detours");
                // 町のカードから来たときは画面の下のほうにいるので、検索結果が見える位置まで戻す
                requestAnimationFrame(() => document.getElementById("tab-detours")?.scrollIntoView({ behavior: "smooth", block: "start" }));
              }} /> : null}
            {searchMode === "detours" ? <DetourSearch key={foodQuery} initialQuery={foodQuery} exampleTowns={exampleTowns} onOpen={(workId, region, pin) => void openWork(workId, region, { pin })} openingKey={openingKey} /> : null}
            {searchMode === "works" ? <>
            <div className="search-panel">
              <label htmlFor="work-search">作品名や地域から探す</label>
              <div className="search-controls">
                <div className="search-field"><SearchIcon /><input id="work-search" type="search" enterKeyHint="search" autoComplete="off" placeholder="例：あまちゃん／飛騨市" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
                <div className="genre-filters" role="group" aria-label="作品の種類で絞り込み">{genreOptions.map((genre) => <button key={genre} type="button" aria-pressed={genreFilter === genre} className={genreFilter === genre ? "is-active" : ""} onClick={() => setGenreFilter(genre)}>{genre}</button>)}</div>
              </div>
            </div>

            <section className="research-section" aria-labelledby="work-list-heading">
              <div className="list-heading">
                <h2 id="work-list-heading">{filtering ? "検索結果" : "作品一覧"}</h2>
                <span className="result-count" role="status">{filtering ? `${matchingGroups.length}作品` : `全${totalGroups}作品`}</span>
              </div>
              {openError ? <p className="inline-error" role="alert">{openError}</p> : null}
              {matchingWorks.some((work) => publishedById.has(work.id)) ? <p className="list-legend"><span className="ready-badge">所要時間つき</span>の地域は、移動時間の目安まで計算できます。</p> : null}

              {visibleGroups.length ? <div className="research-grid">{visibleGroups.map((group) => {
                const ready = group.works.some((work) => publishedById.has(work.id));
                const several = group.works.length > 1;
                return <article className={`research-card${ready ? " is-ready" : ""}`} key={group.key}>
                  <h3>{group.title}</h3>
                  <p className="work-version">{several ? <><span className="work-type">{[...new Set(group.works.map((work) => workTypeLabel(work)))].join("・")}</span>・シリーズをまとめて表示</>
                    : <><span className="work-type">{workTypeLabel(group.works[0])}</span>{displayVersion(group.works[0].version) ? `・${displayVersion(group.works[0].version)}` : ""}</>}</p>
                  <div className="work-parts">{group.works.map((work) => {
                    const published = publishedById.get(work.id);
                    return <div key={work.id}>
                      {several ? <p className="work-part-label">{workLabel(work)}</p> : null}
                      <div className="region-buttons">{work.regions.map((region) => {
                        const regionReady = Boolean(published?.regions.includes(region));
                        const count = regionReady ? published?.spotCounts?.[region] : work.region_counts[region];
                        const key = `${work.id}/${region}`;
                        const opening = openingKey === key;
                        return <button type="button" key={region} className={regionReady ? "is-ready" : ""} disabled={Boolean(openingKey)} onClick={() => openWork(work.id, region)} aria-label={`${work.title}${several ? `（${workLabel(work)}）` : ""}・${region}のコースを作る`}>
                          <span className="region-name"><PinIcon />{region}</span>
                          <span className="region-meta">{opening ? "読み込み中…" : <>{regionReady ? <span className="ready-badge">所要時間つき</span> : null}{count ? `聖地${count}か所` : null}<span aria-hidden="true" className="region-arrow">→</span></>}</span>
                        </button>;
                      })}</div>
                    </div>;
                  })}</div>
                </article>;
              })}</div> : null}

              {filtering && matchingWorks.length === 0 ? <div className="search-empty">
                <p><strong>{search.trim() ? `「${search.trim()}」に一致する作品・地域はまだありません。` : "この種類の作品はまだありません。"}</strong></p>
                <p>作品名の一部だけや、市町村名で探してみてください。</p>
                <button className="text-button" type="button" onClick={() => { setSearch(""); setGenreFilter("すべて"); }}>条件をクリアする</button>
              </div> : null}
              {showAniList ? <AniListLookup key={search} query={search} onOpenMap={openAniListWork} /> : null}

              {!filtering && matchingGroups.length > visibleGroups.length ? <button className="more-button" type="button" onClick={() => setShowAll(true)}>すべての作品を見る（全{matchingGroups.length}作品）</button> : null}
            </section>
            </> : null}
            {searchMode !== "works" && openError ? <p className="inline-error" role="alert">{openError}</p> : null}
            </div>

            <details className="detail-disclosure scope-disclosure"><summary>コースの作り方と注意点</summary><div className="disclosure-body">
              <p>作品と地域を選び、巡りたい聖地を最大3件選ぶと、訪問順の案を作ります。聖地の間や前後で寄れる地元の味・文化スポットは、AI（Gemini）がGoogleマップの情報から探します。</p>
              <p><strong>所要時間つきの地域</strong>では、訪問日と使える時間から移動時間の目安も計算します。それ以外の地域では、各区間の移動をGoogleマップで確認してください。</p>
              <p>学校・住宅地・施設の敷地には許可なく立ち入らず、出発前に公式情報とGoogleマップで確認してください。</p>
            </div></details>
          </section>
        </div>
      </main>

      <footer>
        <div className="footer-inner">
          <div className="footer-brand">
            <div><Image src="/app-icon.png" alt="" width={38} height={34} /><strong>まちぽ</strong></div>
            <p>物語とまちを、やさしくつなぐ。好きな作品の聖地めぐりに、その土地の味や文化にふれる寄り道を足して、まち歩きのコースを作れます。</p>
          </div>
          <nav aria-labelledby="footer-sources">
            <h2 id="footer-sources">データの出典</h2>
            <ul>
              <li>聖地の情報：各作品の公式・自治体・観光協会などの掲載と、ファンの発見（各地点の「出典」から確認できます）</li>
              <li>お店・施設・経路：<a href="https://mapsplatform.google.com/" target="_blank" rel="noreferrer">Google マップ</a></li>
              <li>アニメ作品の候補：<a href="https://anilist.co/" target="_blank" rel="noreferrer">AniList</a></li>
              <li>地図：<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></li>
            </ul>
          </nav>
          <nav aria-labelledby="footer-about">
            <h2 id="footer-about">このサイトについて</h2>
            <ul>
              <li>寄り道の紹介文の一部は AI（Gemini）が作成しています</li>
              <li><a href={seichiSubmitUrl()} target="_blank" rel="noreferrer">聖地の情報を送る</a></li>
              <li><a href="https://github.com/Tanaka2006/maratan-app/issues/new?title=%E6%8E%B2%E8%BC%89%E5%86%85%E5%AE%B9%E3%81%AE%E8%A8%82%E6%AD%A3%E3%83%BB%E5%89%8A%E9%99%A4%E3%81%AE%E4%BE%9D%E9%A0%BC" target="_blank" rel="noreferrer">掲載内容の訂正・削除の依頼</a></li>
              <li>「非公式」の聖地は、ファンが見つけて発信した場所です。見つけた人の投稿へのリンクとクレジットで紹介しています</li>
              <li><a href="https://github.com/Tanaka2006/maratan-app" target="_blank" rel="noreferrer">ソースコード（GitHub）</a></li>
            </ul>
          </nav>
        </div>
        <small>訪問前に各施設の公式情報と当日の経路をご確認ください。学校・住宅地・施設の敷地には許可なく立ち入らないでください。</small>
      </footer>
    </div>
  );
}
