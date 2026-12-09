import assert from "node:assert/strict";
import test from "node:test";
import { nearbySpots } from "../app/_data/nearby-spots.ts";
import { sameSpotName } from "../app/_data/seichi-merge.ts";

const titles = { w_a: "作品A", w_b: "作品B", w_c: "作品C" };
const research = [
  { id: "r_1", workId: "w_a", name: "鳥取砂丘", region: "鳥取県・鳥取市" },
  { id: "r_2", workId: "w_b", name: "鳥取砂丘", region: "鳥取県・鳥取市" },
  { id: "r_3", workId: "w_c", name: "鳥取砂丘", region: "鳥取県・鳥取市" },
  { id: "r_4", workId: "w_b", name: "白兎神社", region: "鳥取県・鳥取市" },
  { id: "r_5", workId: "w_b", name: "別の町の駅", region: "鳥取県・岩美町" },
];

test("同じ地域のほかの作品の聖地を、場所ごとにまとめて返す", () => {
  const found = nearbySpots({ workId: "w_b", region: "鳥取県・鳥取市", verified: [], research, titleOf: (id) => titles[id], sameSpotName });
  // 作品Bの聖地（鳥取砂丘・白兎神社）と同じ場所は除き、ほかの作品の鳥取砂丘は1件にまとめない（作品B自身が持つため除外）
  assert.deepEqual(found.map((item) => item.spot.name), []);
  const fromC = nearbySpots({ workId: "w_c", region: "鳥取県・鳥取市", verified: [], research, titleOf: (id) => titles[id], sameSpotName });
  assert.deepEqual(fromC.map((item) => [item.spot.name, item.workTitles]), [["白兎神社", ["作品B"]]]);
});

test("同じ場所が複数の作品に出てくるときは作品名をまとめ、位置確認済みを優先する", () => {
  const verified = [{ id: "p_1", work_id: "w_a", name: "鳥取砂丘", region: "鳥取県・鳥取市", latitude: 35.54, longitude: 134.23 }];
  const found = nearbySpots({ workId: "w_x", region: "鳥取県・鳥取市", verified, research, titleOf: (id) => titles[id] ?? (id === "w_x" ? "作品X" : undefined), sameSpotName });
  const dunes = found.find((item) => item.spot.name === "鳥取砂丘");
  assert.equal(dunes.kind, "verified");
  assert.deepEqual(dunes.workTitles, ["作品A", "作品B", "作品C"]);
  assert.ok(!found.some((item) => item.spot.name === "別の町の駅"));
});
