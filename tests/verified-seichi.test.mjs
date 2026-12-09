import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createVerifiedStore } from "../app/_data/verified-seichi.ts";

const works = JSON.parse(await readFile(new URL("../app/_data/research-works-preview.json", import.meta.url), "utf8"));
const data = JSON.parse(await readFile(new URL("../app/_data/verified-seichi.json", import.meta.url), "utf8"));
const { legsAmong, publishedWorks, verifiedSpotsByIds, verifiedSpotsForWork, workByAnilistId } = createVerifiedStore(data, works);

test("確認済みの聖地は、作品一覧にある作品・地域に属し、出典と座標がある", () => {
  const ids = new Set();
  for (const spot of data.spots) {
    assert.match(spot.id, /^p_[a-z0-9]+$/);
    assert.ok(!ids.has(spot.id), `重複: ${spot.id}`);
    ids.add(spot.id);
    const work = works.find((item) => item.id === spot.work_id);
    assert.ok(work, `作品がない: ${spot.work_id}`);
    assert.ok(work.regions.includes(spot.region), `地域の表記が一覧と違う: ${spot.region}`);
    assert.match(spot.source_url, /^https:\/\//);
    assert.ok(Math.abs(spot.latitude) <= 90 && Math.abs(spot.longitude) <= 180);
    assert.ok(Number.isInteger(spot.stay_minutes) && spot.stay_minutes >= 5 && spot.stay_minutes <= 180);
  }
  for (const leg of data.legs) {
    assert.ok(ids.has(leg.from_spot_id) && ids.has(leg.to_spot_id));
    assert.match(leg.source_url, /^https:\/\//);
  }
});

test("所要時間つきの作品と、聖地・区間の取り出し", () => {
  const kimino = publishedWorks().find((work) => work.title === "君の名は。");
  assert.deepEqual(kimino.spotCounts, { "岐阜県・飛騨市": 2 });
  const spots = verifiedSpotsForWork(kimino.id, "岐阜県・飛騨市");
  assert.equal(spots.length, 2);
  assert.equal(legsAmong(spots.map((spot) => spot.id)).length, 1);
  assert.equal(verifiedSpotsByIds([spots[0].id], kimino.id, "北海道・小樽市"), null);
  assert.equal(workByAnilistId(21519)?.id, kimino.id);
  assert.equal(workByAnilistId(1), null);
});
