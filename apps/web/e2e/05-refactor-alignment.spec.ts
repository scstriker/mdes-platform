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

  test("3. 首页左卡右文轮播可点击切换、三段式核心指标与双栏研判、旧锚点重定向及页眉搜索闭环", async ({
    page,
  }) => {
    await page.goto("/");
    const carousel = page.getByRole("region", { name: "本期焦点发布" });
    await expect(carousel).toBeVisible();
    const h1 = carousel.locator("h1");
    await expect(h1).toContainText("中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）");
    await expect(carousel.getByRole("link", { name: /查看报告详情/ })).toHaveAttribute(
      "href",
      "/reports/mdes-2026q3-high-end-imaging-report",
    );
    await page.waitForLoadState("networkidle");

    // 点击第 2 枚缩略图，右侧标题、摘要与链接即时切换
    const thumbRail = carousel.getByRole("group", { name: "焦点缩略图切换" });
    await expect(thumbRail.locator("button")).toHaveCount(4);
    await thumbRail.getByRole("button", { name: /第 2 帧：创新器械专题/ }).click();
    await expect(h1).toContainText("创新医疗器械审评提速");
    await expect(carousel).toContainText("56 件");
    await expect(carousel.getByRole("link", { name: /查看创新准入记录/ })).toHaveAttribute(
      "href",
      "/regulation/registrations?channel=innov",
    );

    // 点击右箭头切换至第 3 帧（ECharts 注册趋势图），验证右侧标题、链接与图表渲染
    await carousel.getByRole("button", { name: "下一帧" }).click();
    await expect(h1).toContainText("第三类医疗器械首次注册国产占比连续五年攀升至 78.7%");
    await expect(carousel.getByRole("link", { name: /查看注册趋势统计/ })).toHaveAttribute(
      "href",
      "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1",
    );
    await expect(carousel.getByText("国产三类首次注册占比（2021—2026 年前三季度）")).toBeVisible();
    const regChartSvg = carousel.locator('div[role="img"] svg');
    await expect(regChartSvg).toBeVisible();
    await expect(regChartSvg).toContainText("境内首次注册");
    await expect(regChartSvg).toContainText("78.7%");

    // 点击第 4 枚分页指示按钮切换至海关进出口走势，并校验折线图渲染
    const pagination = carousel.getByRole("group", { name: "轮播分页指示" });
    await pagination.getByRole("button", { name: /切换到第 4 帧：海关进出口走势/ }).click();
    await expect(h1).toContainText("医疗器械贸易顺差稳步扩大");
    await expect(carousel.getByRole("link", { name: /进入进出口贸易库/ })).toHaveAttribute("href", "/trade");
    await expect(carousel.getByText("医疗器械季度海关进出口走势（2025—2026 年）")).toBeVisible();
    const tradeChartSvg = carousel.locator('div[role="img"] svg');
    await expect(tradeChartSvg).toBeVisible();
    await expect(tradeChartSvg).toContainText("器械出口额");
    await expect(tradeChartSvg).toContainText("器械进口额");

    // 校验第 2 段 4 项核心监测指标与第 3 段「ITEI 研判」「权威发布」双栏
    const kpiBand = page.locator('section[aria-label="核心监测指标"]');
    await expect(kpiBand.locator("a")).toHaveCount(4);
    await expect(kpiBand).toContainText("三类首次注册");
    await expect(kpiBand).toContainText("2,402");
    await expect(kpiBand).toContainText("获批创新器械");
    await expect(kpiBand).toContainText("56");
    await expect(kpiBand).toContainText("器械出口额");
    await expect(kpiBand).toContainText("312.6");

    const dualBand = page.locator('section[aria-label="研判观点与权威发布"]');
    await expect(dualBand.getByRole("heading", { level: 2, name: "ITEI 研判" })).toBeVisible();
    await expect(dualBand.getByRole("heading", { level: 2, name: "权威发布" })).toBeVisible();
    await expect(dualBand.locator("ul > li")).toHaveCount(5);
    await expect(dualBand).toContainText("苏粤京沪");
    await expect(dualBand).toContainText("62.4%");
    await expect(dualBand.getByRole("link", { name: /中国高端医学影像装备运行监测与磁共振产业链专题报告/ })).toHaveAttribute(
      "href",
      "/reports/mdes-2026q3-high-end-imaging-report",
    );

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

    // 旧省域与图表锚点书签平滑重定向至独立统计详情页（含 query 参数保留）
    await page.goto("/#fig-overview-provinces");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-PROVINCE-STOCK$/);
    await page.goto("/#fig-enterprises-provinces");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-PROVINCE-STOCK$/);
    await page.goto("/#fig-overview-density");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-DENSITY-PER100$/);
    await page.goto("/#fig-enterprises-density");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-DENSITY-PER100$/);
    await page.goto("/#fig-overview-class3-trend");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-CLASS3-TREND$/);
    await page.goto("/?v=2026.09.1#fig-overview-class3-trend");
    await expect(page).toHaveURL(/\/statistics\/STAT-REG-CLASS3-TREND\?v=2026\.09\.1$/);
    await page.goto("/markets#fig-markets-mri-procurement");
    await expect(page).toHaveURL(/\/statistics\/STAT-MKT-MRI-PROCUREMENT$/);
    await page.goto("/markets?view=table#fig-markets-mri-procurement");
    await expect(page).toHaveURL(/\/statistics\/STAT-MKT-MRI-PROCUREMENT\?view=table$/);
    await page.goto("/markets#fig-markets-mri-hs8");
    await expect(page).toHaveURL(/\/statistics\/STAT-TRD-MRI-HS8$/);
    await page.goto("/markets?mode=share_pct#fig-markets-mri-hs8");
    await expect(page).toHaveURL(/\/statistics\/STAT-TRD-MRI-HS8\?mode=share_pct$/);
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
