// 同梱の JSON から作った、確認済みの聖地データ（サーバー・ページ用）。
import previewWorks from "./research-works-preview.json";
import data from "./verified-seichi.json";
import { createVerifiedStore } from "./verified-seichi";

export const { publishedWorks, verifiedSpotsForWork, verifiedSpotsByIds, verifiedSpotById, legsAmong, workByAnilistId } = createVerifiedStore(data, previewWorks);
