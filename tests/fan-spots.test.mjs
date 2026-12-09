import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { seichiSubmitUrl, unofficialSpotProblems } from "../app/_data/seichi-source.ts";

const works = JSON.parse(await readFile(new URL("../app/_data/research-works-preview.json", import.meta.url), "utf8"));
const fan = JSON.parse(await readFile(new URL("../app/_data/fan-spots.json", import.meta.url), "utf8"));

test("ファンが見つけた聖地（非公式）は、見つけた人の投稿と表示名があり、作品・地域が一覧と合う", () => {
  const allWorks = [...works, ...fan.works];
  for (const spot of fan.spots) {
    assert.match(spot.id, /^fan_[a-z0-9-]+$/);
    assert.equal(spot.sourceKind, "unofficial", `${spot.id} は sourceKind: "unofficial" にする`);
    assert.deepEqual(unofficialSpotProblems(spot), [], spot.id);
    const work = allWorks.find((item) => item.id === spot.workId);
    assert.ok(work, `作品がない: ${spot.workId}`);
    assert.ok(work.regions.includes(spot.region), `地域の表記が作品の regions と違う: ${spot.region}`);
  }
});

test("非公式の聖地のデータチェック", () => {
  assert.deepEqual(unofficialSpotProblems({ sourceUrl: "https://example.com/post/1", discoverer: { name: "@fan" } }), []);
  assert.equal(unofficialSpotProblems({ sourceUrl: "http://example.com", discoverer: { name: "" } }).length, 2);
  assert.equal(unofficialSpotProblems({ sourceUrl: "https://example.com", discoverer: { name: "@fan", url: "javascript:alert(1)" } }).length, 1);
});

test("聖地の情報を送るフォームは、作品名と地域を入れて開く", () => {
  const url = new URL(seichiSubmitUrl({ work: "君の名は。", region: "岐阜県・飛騨市" }));
  assert.equal(url.origin + url.pathname, "https://github.com/Tanaka2006/maratan-app/issues/new");
  assert.equal(url.searchParams.get("template"), "seichi.yml");
  assert.equal(url.searchParams.get("work"), "君の名は。");
  assert.equal(url.searchParams.get("region"), "岐阜県・飛騨市");
});
