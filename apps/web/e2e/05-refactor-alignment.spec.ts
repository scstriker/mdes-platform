import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { useTheme } from "./support";

const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;

test.describe("前端重构专项验收：部委智库门户、同轴范围搜索、Statista图表与前后台隔离", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("1. /system 轴线对齐、6 张一级领域表列宽像素级一致，且页眉搜索弹层与 /search 搜索栏同轴可用", async ({
    page,
  }) => {
    await page.goto("/system");
    await expect(page.getByRole("heading", { level: 1, name: /指标目录/ })).toBeVisible();
    await page.waitForLoadState("networkidle");

    // 校验页眉内容左边界 === 标题左边界 === 左侧目录左边界；右侧表格右边界 === 页眉内容右边界
    const headerLogoBox = await page.locator("header a").first().boundingBox();
    const headerContentRight = await page
      .locator("header > div")
      .first()
      .evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return rect.right - parseFloat(cs.paddingRight);
      });
    const h1Box = await page.locator("main h1").boundingBox();
    const tocNavBox = await page.getByRole("navigation", { name: /一级领域目录/ }).boundingBox();
    const tables = page.locator("main table");
    await expect(tables).toHaveCount(6);
    const firstTableBox = await tables.first().boundingBox();

    expect(Math.abs(headerLogoBox!.x - h1Box!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(headerLogoBox!.x - tocNavBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(headerContentRight - (firstTableBox!.x + firstTableBox!.width))).toBeLessThanOrEqual(1);

    // 校验全部 6 张一级领域表的各列 th 左边界完全一致（误差 <= 1px）
    const allHeaderPositions = await tables.evaluateAll((tbls) =>
      tbls.map((tbl) =>
        [...tbl.querySelectorAll("thead th")].map((th) => Math.round(th.getBoundingClientRect().x)),
      ),
    );
    expect(allHeaderPositions.length).toBe(6);
    const baseline = allHeaderPositions[0];
    expect(baseline.length).toBeGreaterThanOrEqual(6);
    for (let t = 1; t < allHeaderPositions.length; t++) {
      for (let c = 0; c < baseline.length; c++) {
        expect(Math.abs(allHeaderPositions[t][c] - baseline[c])).toBeLessThanOrEqual(1);
      }
    }

    // 非检索页不挂载常驻搜索条，点击页眉搜索图标按需打开弹层且默认面向全站搜索；Escape 取消后焦点回到页眉按钮
    await expect(page.getByRole("region", { name: "全站搜索" })).toHaveCount(0);
    const headerSearchBtn = page.getByRole("banner").getByRole("button", { name: "全站搜索" });
    await headerSearchBtn.click();
    const dialog = page.getByRole("dialog", { name: "全站搜索" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("检索范围").locator("option")).toHaveText(["全站搜索", "进出口贸易"]);
    await expect(dialog.getByLabel("检索范围")).toHaveValue("/search");
    await expect(dialog.getByText("常用检索")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(headerSearchBtn).toBeFocused();

    // 进入 /search 页后页顶直接展平同轴搜索栏，下拉同样仅保留两项且聚焦弹出搜索建议面板
    await page.goto("/search");
    const searchHeaderLogoBox = await page.locator("header a").first().boundingBox();
    const searchFormBox = await page.locator("main form[role=search]").first().boundingBox();
    expect(Math.abs(searchHeaderLogoBox!.x - searchFormBox!.x)).toBeLessThanOrEqual(1);
    await expect(page.getByLabel("检索范围").locator("option")).toHaveText(["全站搜索", "进出口贸易"]);
    await expect(page.getByLabel("检索范围")).toHaveValue("/search");
    await page.locator("#system-indicator-search").focus();
    await expect(page.getByRole("region", { name: "搜索建议" })).toBeVisible();
  });

  test("2. 全站前台子页面无建设中空壳、无四边框 Card 组件，且旧工程路由平滑收归后台", async ({ page }) => {
    const routes = [
      "/",
      "/search?q=手术",
      "/statistics",
      "/statistics/STAT-ENT-UIH-RD-RATIO",
      "/markets",
      "/technologies",
      "/products",
      "/products/umr-jupiter",
      "/enterprises",
      "/enterprises/united-imaging",
      "/regulation/registrations",
      "/institutions",
      "/policies",
      "/standards",
      "/sources",
      "/trade",
      "/reports",
      "/reports/mdes-2026q3-high-end-imaging-report",
      "/system",
      "/system/01",
      "/system/35",
      "/system/38",
    ];
    for (const r of routes) {
      await page.goto(r);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.getByText("本栏目建设中")).toHaveCount(0);
      await expect(page.locator("[data-slot=card]")).toHaveCount(0);
    }

    await page.goto("/monitoring");
    await expect(page).toHaveURL(/\/trade$/);
    await page.goto("/regions");
    await expect(page).toHaveURL(/\/enterprises$/);
    await page.goto("/research");
    await expect(page).toHaveURL(/\/reports$/);
    await page.goto("/indicators?phase=phase1");
    await expect(page).toHaveURL(/\/admin\/indicators\?phase=phase1$/);
    await page.goto("/observations?indicator_id=TRD-001");
    await expect(page).toHaveURL(/\/admin\/observations\?indicator_id=TRD-001$/);
  });

  test("3. 极简两屏首页核心判断与依据图卡、省域统计直链与旧锚点重定向、页眉搜索进入 /search 闭环", async ({
    page,
  }) => {
    await page.goto("/");
    const h1 = page.locator("main h1");
    await expect(h1).toContainText("医疗器械产业运行监测报告");
    await page.waitForLoadState("networkidle");

    // 首屏：左侧「查看依据」「阅读本期报告」与右侧唯一精简嵌入趋势图
    const evidenceLink = page.getByRole("link", { name: /查看依据/ });
    await expect(evidenceLink).toBeVisible();
    await expect(evidenceLink).toHaveAttribute("href", "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1");
    await expect(page.getByRole("link", { name: /阅读本期报告/ })).toHaveAttribute(
      "href",
      "/reports/mdes-2026q3-high-end-imaging-report",
    );
    await expect(page.locator("#fig-overview-class3-trend")).toBeVisible();
    await expect(page.locator("#fig-overview-provinces")).toHaveCount(0);
    await expect(page.locator("#fig-overview-density")).toHaveCount(0);

    // 二屏：「本期重点专题与报告」6 行纯文字目录及省域统计独立页链接
    const dirSection = page.locator('section[aria-labelledby="overview-directory-heading"]');
    await expect(dirSection.locator("ul > li")).toHaveCount(6);
    await expect(dirSection.getByRole("link", { name: "有效证存量" })).toHaveAttribute(
      "href",
      "/statistics/STAT-REG-PROVINCE-STOCK",
    );
    await expect(dirSection.getByRole("link", { name: "持证密度" })).toHaveAttribute(
      "href",
      "/statistics/STAT-REG-DENSITY-PER100",
    );
    await expect(dirSection.getByRole("link", { name: "全部统计成果" })).toHaveAttribute("href", "/statistics");

    // 通过页眉搜索弹层选择「进出口贸易」并检索，统一进入独立搜索结果页 /search（零无关宏观图表遮挡）
    await page.getByRole("banner").getByRole("button", { name: "全站搜索" }).click();
    const dialog = page.getByRole("dialog", { name: "全站搜索" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("检索范围").locator("option")).toHaveText(["全站搜索", "进出口贸易"]);
    await dialog.getByLabel("检索范围").selectOption("/trade");
    await dialog.getByLabel("检索关键词").fill("磁共振");
    await dialog.getByRole("button", { name: "检索", exact: true }).click();
    await expect(page).toHaveURL(/\/search\?q=.*&scope=trade/);
    await expect(page.getByRole("heading", { level: 1, name: /「磁共振」的搜索结果/ })).toBeVisible();
    await expect(page.locator('[data-slot="figure-canvas"]')).toHaveCount(0);
    await expect(page.locator("main")).toContainText("高场强医用磁共振成像成套装置");
    await expect(page.getByLabel("检索范围")).toHaveValue("/trade");
    await expect(page.getByText("领域：进出口贸易")).toBeVisible();

    // 直接通过 URL 打开隐藏范围 ?scope=products 时结果与领域徽标仍正常解析，下拉安全回退至 /search
    await page.goto("/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF&scope=products");
    await expect(page.locator('[data-slot="figure-canvas"]')).toHaveCount(0);
    await expect(page.locator("main")).toContainText("磁共振成像系统 · uMR Jupiter");
    await expect(page.getByLabel("检索范围")).toHaveValue("/search");
    await expect(page.getByText("领域：注册与产品")).toBeVisible();

    // 旧省域图锚点书签平滑重定向至独立统计详情页
    await page.goto("/#fig-overview-provinces");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-PROVINCE-STOCK$/);
    await page.goto("/#fig-enterprises-provinces");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-PROVINCE-STOCK$/);
    await page.goto("/#fig-overview-density");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-DENSITY-PER100$/);
    await page.goto("/#fig-enterprises-density");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-DENSITY-PER100$/);
    await page.goto("/enterprises#fig-enterprises-provinces");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-PROVINCE-STOCK$/);
    await page.goto("/enterprises#fig-enterprises-density");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-DENSITY-PER100$/);

    // 企业详情旧 #mod-segments 锚点自动激活「主营业务结构」图表标签
    await page.goto("/enterprises/united-imaging#mod-segments");
    await expect(page.getByRole("tab", { name: "主营业务结构" })).toHaveAttribute("aria-selected", "true");
  });

  test("4. 按需输出全量 14+ 页面多视口验收截图", async ({ page }) => {
    test.setTimeout(180_000);
    if (!SCREENSHOT_DIR) return;
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const shots: [string, string][] = [
      ["01-home", "/"],
      ["02-products", "/products"],
      ["03-enterprises", "/enterprises"],
      ["04-trade", "/trade"],
      ["05-reports", "/reports"],
      ["06-system", "/system"],
      ["07-system-01", "/system/01"],
      ["08-admin-indicators", "/admin/indicators"],
      ["09-admin-indicator-trd001", "/admin/indicators/TRD-001"],
      ["10-admin-observations", "/admin/observations"],
      ["11-admin-overview", "/admin"],
      ["12-admin-import", "/admin/import"],
      ["13-admin-batches", "/admin/batches"],
      ["14-design", "/__design"],
      ["15-global-search", "/search?q=手术"],
    ];

    await useTheme(page, "light");
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [name, route] of shots) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}-desktop-light.png`), fullPage: true });
    }

    await useTheme(page, "dark");
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [name, route] of [
      ["01-home", "/"],
      ["02-products", "/products"],
      ["04-trade", "/trade"],
      ["05-reports", "/reports"],
    ] as const) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}-desktop-dark.png`), fullPage: true });
    }

    await useTheme(page, "light");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [name, route] of [
      ["01-home", "/"],
      ["06-system", "/system"],
      ["02-products", "/products"],
    ] as const) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}-mobile-light.png`), fullPage: true });
    }
  });
});
