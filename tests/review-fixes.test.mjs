import assert from "node:assert/strict";
import test from "node:test";
import { hintedRegions, pickRegionReasons } from "../app/_data/food-search.ts";
import { formatMinutes, todayInJapan } from "../app/_data/format.ts";

const regions = ["岩手県・久慈市", "岩手県・洋野町", "北海道・小樽市", "京都府・京都市"];

test("AI が使えなくても、例のキーワード（うに）は名物の地域が見つかる", () => {
  const picks = hintedRegions("うに", regions);
  assert.deepEqual(picks.map((pick) => pick.region), ["岩手県・久慈市", "岩手県・洋野町", "北海道・小樽市"]);
  assert.ok(picks.every((pick) => pick.reason.length > 0));
  assert.deepEqual(hintedRegions("ウニ", regions).length, 3);
  // 対応していない地域は返さない
  assert.deepEqual(hintedRegions("うに", ["京都府・京都市"]), []);
  assert.deepEqual(hintedRegions("ラーメン", regions), []);
});

test("AI の返した地域と理由は、対応地域だけを残して短く整える", () => {
  const picks = pickRegionReasons([
    { region: "岩手県・久慈市", reason: "うにが名物です。" },
    { region: "架空県・架空市", reason: "創作" },
    { region: "岩手県・久慈市", reason: "重複" },
    "京都府・京都市",
    { region: "北海道・小樽市", reason: "あ".repeat(100) },
  ], regions);
  assert.deepEqual(picks.map((pick) => pick.region), ["岩手県・久慈市", "京都府・京都市", "北海道・小樽市"]);
  assert.equal(picks[1].reason, "");
  assert.equal(picks[2].reason.length, 60);
  assert.deepEqual(pickRegionReasons(null, regions), []);
});

test("時間の表示と日本時間の今日", () => {
  assert.equal(formatMinutes(45), "45分");
  assert.equal(formatMinutes(60), "1時間");
  assert.equal(formatMinutes(95), "1時間35分");
  // UTC 15:30 は日本時間では翌日
  assert.equal(todayInJapan(new Date("2026-12-09T15:30:00Z")), "2026-12-10");
});
