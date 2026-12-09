import { expect, test, type Page } from "@playwright/test";

// 外部 API のキーがない状態で、主な画面と操作が壊れていないかを確かめる。

const HIDA = "/?work=w_acbf524039d3e2&region=" + encodeURIComponent("岐阜県・飛騨市");
// 位置確認済みの2か所（飛騨古川駅・飛騨市図書館）を指定した共有リンク
const HIDA_VERIFIED = HIDA + "&spots=" + ["p_62fa22236aff1e", "p_ac7db5247c45a6"].join(",");
const TATEBAYASHI = "/?work=w_b0b4f44d5a0d4e&region=" + encodeURIComponent("群馬県・館林市");
const TOTTORI_TORA = "/?work=w_12b91fb151a4eb&region=" + encodeURIComponent("鳥取県・鳥取市");

async function planStops(page: Page) {
  return page.locator(".course-plan-list .plan-stop-name strong").allInnerTexts();
}

test("トップ：作品一覧と「位置確認済み」の地域が出る", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "作品一覧" })).toBeVisible();
  await expect(page.locator(".ready-badge").first()).toBeVisible();
  await page.getByRole("searchbox").first().fill("君の名は");
  await expect(page.getByRole("heading", { name: "君の名は。" })).toBeVisible();
});

test("位置確認済みのコース：登録済みの区間で移動時間が出る（キーなし）", async ({ page }) => {
  await page.goto(HIDA_VERIFIED);
  await expect(page.getByRole("heading", { level: 1, name: "君の名は。" })).toBeVisible();
  await expect(page.locator(".choose-item").filter({ hasText: "飛騨古川駅" })).toBeVisible();
  // 飛騨古川駅⇄飛騨市図書館は、出典つきの登録区間（徒歩7分）で計算できる
  await expect(page.locator(".status-card")).toContainText("移動 7分");
  await expect(page.getByRole("link", { name: /移動時間の出典/ })).toBeVisible();
  // 寄り道探しはキーがないので、使えないことを伝える（画面は壊れない）
  await expect(page.locator(".course-detours .inline-error")).toBeVisible();
});

test("位置確認済みと調査リストの聖地が、同じ画面で選べる", async ({ page }) => {
  await page.goto(TATEBAYASHI);
  await expect(page.locator(".choose-item").filter({ hasText: "つつじが岡公園" })).toBeVisible();
  await expect(page.locator(".choose-item").filter({ hasText: "茂林寺前駅" })).toContainText("非公式");
  await expect(page.locator(".choose-item").filter({ hasText: "谷越ビル" })).toBeVisible();
});

test("同じ地域のほかの作品の聖地を、コースに入れられる", async ({ page }) => {
  await page.goto(TOTTORI_TORA);
  const nearby = page.locator(".nearby-disclosure");
  await expect(nearby).toBeVisible();
  await nearby.locator(".choose-item").filter({ hasText: "白兎神社" }).locator("input").check();
  await expect.poll(() => planStops(page)).toEqual(expect.arrayContaining([expect.stringContaining("白兎神社")]));
  // 共有リンクにも入る
  await expect(page.locator(".share-course")).toBeVisible();
});

test("聖地の並び替えと、作品一覧へ戻る", async ({ page }) => {
  await page.goto(HIDA_VERIFIED);
  await expect(page.locator(".course-plan-list li")).toHaveCount(2);
  const before = await planStops(page);
  expect(before.length).toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: `${before[0]}を一つ後へ` }).click();
  await expect.poll(async () => (await planStops(page))[0]).toBe(before[1]);
  await page.getByRole("button", { name: "← 作品一覧へ戻る" }).click();
  await expect(page.getByRole("heading", { name: "作品一覧" })).toBeVisible();
});

test("食・お店から探す：例のボタンはなく、入力欄がある", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: /食/ }).click();
  await expect(page.locator(".example-chips")).toHaveCount(0);
  await expect(page.getByRole("tabpanel").getByRole("searchbox").or(page.getByRole("tabpanel").getByRole("textbox")).first()).toBeVisible();
});

test("共有リンクのプレビュー画像が作品ごとに作られる", async ({ page, request }) => {
  await page.goto(HIDA);
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toContain("/api/og?");
  const response = await request.get(new URL(image!).pathname + new URL(image!).search);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/png");
  expect((await request.get("/api/og?work=w_nothing&region=x")).status()).toBe(404);
});

test("API は不正な入力を受け付けない", async ({ request }) => {
  expect((await request.post("/api/detours", { data: { workId: "x" } })).status()).toBe(400);
  expect((await request.post("/api/legs", { data: { points: [] } })).status()).toBe(400);
  expect((await request.get("/api/nearby-spots?workId=bad")).status()).toBe(400);
});
