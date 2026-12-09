import assert from "node:assert/strict";
import test from "node:test";
import { sameSpotName, uniqueResearchSpots } from "../app/_data/seichi-merge.ts";

test("表記ゆれのある同じ場所を重複とみなす", () => {
  assert.ok(sameSpotName("小袖海岸・海女素潜り実演場付近", "小袖海岸海女素潜り実演場"));
  assert.ok(sameSpotName("夫婦岩（小袖海岸）", "夫婦岩"));
  assert.ok(sameSpotName("飛騨市図書館", "飛騨市 図書館"));
  assert.ok(!sameSpotName("飛騨古川駅", "飛騨市図書館"));
  // 短い名前どうしの部分一致は別の場所として扱う
  assert.ok(!sameSpotName("駅", "飛騨古川駅"));
});

test("確認済みの聖地と重なる調査リストの地点を除く", () => {
  const research = [{ name: "飛騨古川駅" }, { name: "気多若宮神社" }, { name: "飛騨市図書館" }];
  assert.deepEqual(uniqueResearchSpots(["飛騨古川駅", "飛騨市図書館"], research).map((spot) => spot.name), ["気多若宮神社"]);
});
