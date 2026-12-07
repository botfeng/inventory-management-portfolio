import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

const origin = "http://127.0.0.1:3100";
const username = process.env.SEED_ADMIN_USERNAME;
const password = process.env.SEED_ADMIN_PASSWORD;
if (!username || !password) throw new Error("Set the same demo credentials used for seeding.");
const browser = await chromium.launch({ channel: process.env.DEMO_CHROME_CHANNEL || "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: "block" });
  const api = page.request;
  const base = origin + "/api/v1";
  const stock = base + "/admin/stock-documents";
  assert.equal((await api.get(stock)).status(), 401);
  assert.equal((await api.get(base + "/admin/finance")).status(), 401);
  const query = await api.get(base + "/products?q=AX-D110");
  assert.equal(query.status(), 200);
  const publicData = await query.json();
  const serialized = JSON.stringify(publicData);
  assert.match(serialized, /AX-D110/);
  assert.doesNotMatch(serialized, /purchasePriceCents|wholesalePriceCents|"quantity"|"balances"/);

  await page.goto(origin + "/admin/login");
  await page.locator('[name="username"]').fill(username);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(origin + "/admin");
  const products = await (await api.get(base + "/admin/products")).json();
  const product = products.products.find((item) => item.model === "AX-D110");
  assert.ok(product);
  const items = [{ productId: product.id, quantity: 1 }];
  const post = (url, data) => api.post(url, { data, headers: { Origin: origin } });
  assert.equal((await post(stock, { type: "OUT", reasonCode: "PURCHASE", items })).status(), 400);
  assert.equal((await post(stock, { type: "OUT", items })).status(), 400);
  assert.equal((await post(stock, { type: "OUT", items: [{ ...items[0], quantity: 10000, actualUnitPriceCents: 188800 }] })).status(), 400);

  await page.getByRole("link", { name: /出库/ }).click();
  await expect(page).toHaveURL(origin + "/admin/inventory?type=OUT");
  await expect(page.getByLabel("业务原因")).toHaveValue("SALE");
  await page.getByPlaceholder("搜索型号、大类或货号").fill(product.model);
  await page.locator(".picker-list > button").filter({ hasText: product.model }).click();
  await expect(page.getByLabel(product.model + "实际成交单价")).toBeVisible();

  if (process.env.DEMO_CAPTURE === "1") {
    await mkdir("media/screenshots", { recursive: true });
    const capture = async (name) => {
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: "media/screenshots/" + name + ".png", fullPage: true, animations: "disabled" });
    };
    await page.getByLabel(product.model + "实际成交单价").fill("1888");
    await capture("sale-entry");
    for (const [url, name, ready] of [
      ["/", "catalog", /AX-D110/],
      ["/admin", "dashboard", /当前库存/],
      ["/admin/products", "products", /AX-D110/],
      ["/admin/series", "categories", /Aster展示/],
      ["/admin/inventory?view=history", "stock-ledger", /DEMO-OPENING/],
      ["/admin/excel", "excel", /导出/],
      ["/admin/finance", "finance", /AX-D110/],
    ]) {
      await page.goto(origin + url);
      await expect(page.getByText(ready).first()).toBeVisible();
      await capture(name);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin);
    await expect(page.getByText(/AX-D110/).first()).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capture("catalog-mobile");
  }

  const finance = async () => (await (await api.get(base + "/admin/finance?period=all")).json()).summary;
  const before = await finance();
  const sale = await post(stock, { type: "OUT", items: [{ ...items[0], actualUnitPriceCents: 188800 }] });
  assert.equal(sale.status(), 201, await sale.text());
  const { document } = await sale.json();
  const after = await finance();
  assert.equal(after.revenueCents - before.revenueCents, 188800);
  const reverse = await post(stock + "/" + document.id + "/reverse", { note: "Portfolio smoke check" });
  assert.equal(reverse.status(), 201);
  assert.deepEqual(await finance(), before);
  const remaining = await (await api.get(base + "/admin/products")).json();
  assert.equal(remaining.products.find((item) => item.id === product.id).quantity, product.quantity);

  const excel = await api.get(base + "/admin/excel/export?inventory=1");
  assert.equal(excel.status(), 200);
  assert.match(excel.headers()["content-type"], /spreadsheetml/);
  assert.equal((await excel.body()).subarray(0, 2).toString(), "PK");
  console.log("PASS: public field filtering, anonymous authorization, outbound guards, direct-entry UI, sale/reversal and finance reconciliation, XLSX download.");
} finally {
  await browser.close();
}
