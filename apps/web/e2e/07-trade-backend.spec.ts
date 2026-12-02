import AxeBuilder from "@axe-core/playwright";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { API_BASE, useTheme } from "./support";

const here = path.dirname(fileURLToPath(import.meta.url));
const DICT_CSV_PATH = path.resolve(here, "../../../data/hs_dict_202601.csv");

function loadAll164Hs8(): Array<{ hs8: string; name: string }> {
  const lines = fs
    .readFileSync(DICT_CSV_PATH, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(",");
    return { hs8: cols[3].trim(), name: cols[2].trim() };
  });
}

function buildFull164GroupingCsv(
  items: Array<{ hs8: string; name: string }>,
  grouping: "product" | "partner" | "regime" | "region",
  targetUsd: number,
  targetQty1: number,
): string {
  const rows: string[] = [];
  if (grouping === "product") {
    rows.push("商品编码,商品名称,第一数量,第一计量单位,第二数量,第二计量单位,美元");
    for (const it of items) {
      const isEcg = it.hs8 === "90181100";
      rows.push(
        `${it.hs8},${it.name},${isEcg ? targetQty1 : 0},台,${isEcg ? 12000 : 0},千克,${isEcg ? targetUsd : 0}`,
      );
    }
    return rows.join("\n");
  }
  const p1 = Math.floor(targetUsd * 0.6);
  const p2 = targetUsd - p1;
  if (grouping === "partner") {
    rows.push("商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元");
    for (const it of items) {
      if (it.hs8 === "90181100") {
        rows.push(`${it.hs8},${it.name},502,美国,${p1}`);
        rows.push(`${it.hs8},${it.name},304,德国,${p2}`);
      } else {
        rows.push(`${it.hs8},${it.name},502,美国,0`);
      }
    }
    return rows.join("\n");
  }
  if (grouping === "regime") {
    rows.push("商品编码,商品名称,贸易方式编码,贸易方式名称,美元");
    for (const it of items) {
      if (it.hs8 === "90181100") {
        rows.push(`${it.hs8},${it.name},10,一般贸易,${p1}`);
        rows.push(`${it.hs8},${it.name},14,进料加工贸易,${p2}`);
      } else {
        rows.push(`${it.hs8},${it.name},10,一般贸易,0`);
      }
    }
    return rows.join("\n");
  }
  rows.push("商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元");
  for (const it of items) {
    if (it.hs8 === "90181100") {
      rows.push(`${it.hs8},${it.name},4403,广东深圳,${p1}`);
      rows.push(`${it.hs8},${it.name},3100,上海市,${p2}`);
    } else {
      rows.push(`${it.hs8},${it.name},4403,广东深圳,0`);
    }
  }
  return rows.join("\n");
}

test.describe.serial("G4 / AC-016：38号海关原件向导 → 贸易专题 / 指标详情 / 全站搜索 / 后台观测值 / 图表导出同源闭环", () => {
  const dictItems = loadAll164Hs8();
  const allHs8 = dictItems.map((i) => i.hs8);
  let publishedReleaseId = "";

  test("1. 通过 38 号导入向导提交海关原件与清单：先暂存 staged，补齐当月双流向四分组后发布 published", async ({
    page,
    request,
    }, testInfo) => {
    expect(allHs8).toHaveLength(164);

    // 第一批：在浏览器打开 /admin/import?seq=38，载入 manifest.json 与海关原始 CSV，验证 staged 回执与 SHA-256
    const impProductCsv = buildFull164GroupingCsv(dictItems, "product", 20_375_226, 191_363_479);
    const impProductSha = createHash("sha256").update(Buffer.from(impProductCsv, "utf8")).digest("hex");
    const firstManifest = {
      dictVersion: "202601",
      month: "2024-01",
      flow: "import",
      currency: "USD",
      grouping: "product",
      hs8: allHs8,
      emptyHs8: [],
    };

    const manifestPath1 = testInfo.outputPath("manifest_import_product.json");
    const csvPath1 = testInfo.outputPath("fixture_2024-01_import_product.csv");
    fs.writeFileSync(manifestPath1, JSON.stringify(firstManifest, null, 2), "utf8");
    fs.writeFileSync(csvPath1, impProductCsv, "utf8");

    await page.goto("/admin/import?seq=38");
    await page.getByRole("button", { name: /海关月度原件与清单/ }).click();
    await expect(page.getByTestId("customs-trade-import-flow")).toBeVisible();
    await expect(page.getByTestId("trade-year-coverage-bar")).toContainText("164 个 HS8 · 117 个 HS6 · 11 个一级类别");
    await expect(page.getByTestId("trade-year-coverage-bar")).toContainText("15,744 格");

    await page.getByLabel("载入清单文件").setInputFiles(manifestPath1);
    await page
      .getByTestId("customs-trade-import-flow")
      .locator('input[type="file"][accept*="csv"]')
      .setInputFiles(csvPath1);

    await expect(page.getByTestId("customs-precheck-summary")).toContainText("164");
    await page.getByRole("button", { name: /提交海关批次入库/ }).click();

    const receipt = page.getByTestId("trade-import-receipt");
    await expect(receipt).toBeVisible();
    await expect(receipt).toContainText("status: staged");
    await expect(receipt).toContainText(impProductSha);
    await expect(receipt).toContainText("已取得 164 项");

    // 补入其余中间 6 个组合（import partner/regime/region + export product/partner/regime）
    const intermediateCombos: Array<["import" | "export", "product" | "partner" | "regime" | "region", number, number]> = [
      ["import", "partner", 20_375_226, 191_363_479],
      ["import", "regime", 20_375_226, 191_363_479],
      ["import", "region", 20_375_226, 191_363_479],
      ["export", "product", 89_723_246, 167_167_363],
      ["export", "partner", 89_723_246, 167_167_363],
      ["export", "regime", 89_723_246, 167_167_363],
    ];

    for (const [flow, grouping, usd, qty1] of intermediateCombos) {
      const csv = buildFull164GroupingCsv(dictItems, grouping, usd, qty1);
      const res = await request.post(`${API_BASE}/api/trade/import`, {
        multipart: {
          manifest: JSON.stringify({
            dictVersion: "202601",
            month: "2024-01",
            flow,
            currency: "USD",
            grouping,
            hs8: allHs8,
            emptyHs8: [],
          }),
          file: {
            name: `fixture_2024-01_${flow}_${grouping}.csv`,
            mimeType: "text/csv",
            buffer: Buffer.from(csv, "utf8"),
          },
        },
      });
      expect(res.ok()).toBe(true);
    }

    // 第八批（export / region）：在 38 号向导点击“继续导入下一分组/月份”提交，触发当月正式发布切换 releaseId
    await page.getByRole("button", { name: /继续导入下一分组/ }).click();
    const lastManifest = {
      dictVersion: "202601",
      month: "2024-01",
      flow: "export",
      currency: "USD",
      grouping: "region",
      hs8: allHs8,
      emptyHs8: [],
    };
    const expRegionCsv = buildFull164GroupingCsv(dictItems, "region", 89_723_246, 167_167_363);
    const manifestPath8 = testInfo.outputPath("manifest_export_region.json");
    const csvPath8 = testInfo.outputPath("fixture_2024-01_export_region.csv");
    fs.writeFileSync(manifestPath8, JSON.stringify(lastManifest, null, 2), "utf8");
    fs.writeFileSync(csvPath8, expRegionCsv, "utf8");

    await page.getByLabel("载入清单文件").setInputFiles(manifestPath8);
    await page
      .getByTestId("customs-trade-import-flow")
      .locator('input[type="file"][accept*="csv"]')
      .setInputFiles(csvPath8);
    await page.getByRole("button", { name: /提交海关批次入库/ }).click();

    await expect(receipt).toContainText("status: published");
    const receiptText = await receipt.innerText();
    const m = /releaseId=([0-9a-f-]{36})/.exec(receiptText);
    expect(m).toBeTruthy();
    publishedReleaseId = m![1];
  });

  test("2. 缺月与多入口同源一致性：未齐备年度提示可用期间，贸易专题、38号详情、搜索、后台观测值与图表导出共享同一 releaseId", async ({
    page,
  }) => {
    expect(publishedReleaseId).toMatch(/^[0-9a-f-]{36}$/);

    // (a) 缺少 2–12 月时访问 /trade?period=2024：提示全年尚未齐备，并列出实际可用期间 2024-01
    await page.goto("/trade?period=2024");
    const unpub = page.getByTestId("trade-unpublished-period");
    await expect(unpub).toBeVisible();
    await expect(unpub).toContainText("所选统计期间「2024」尚未齐备发布");
    await unpub.getByRole("button", { name: "查看 2024-01" }).click();

    // (b) 贸易专题 /trade?period=2024-01：首屏默认 hs 税号表、无 aria-busy 阻塞、展开 <details> 验 releaseId、离屏 4-SVG 与图卡溯源导出
    await expect(page).toHaveURL(/\/trade\?period=2024-01/);
    const metaBar = page.getByTestId("trade-release-meta");
    await expect(metaBar).toContainText("2024-01");
    await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);

    const kpiStrip = page.getByLabel("进出口贸易核心指标");
    await expect(kpiStrip).toContainText("1.1010");
    await expect(kpiStrip).toContainText("0.8972");
    await expect(kpiStrip).toContainText("0.2038");
    await expect(kpiStrip).toContainText("+0.6935");

    // 默认激活 8 位海关税号页签，且品类结构页签可用
    await expect(page.getByRole("tab", { name: "8 位海关税号", selected: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "医疗器械品类结构", exact: true })).toBeVisible();
    await expect(page.locator("main table")).toContainText("90181100");
    // 首屏未滚动至图表区时，视口懒加载占位不置 aria-busy 且 ECharts 尚未初始化
    await expect(page.locator('#trade-figures [data-slot="figure-canvas"] svg')).toHaveCount(0);
    await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);

    // 未滚动至图表区前，通过统一「导出」菜单离屏生成含全部 4 张矢量 SVG 的 A4 分析报告
    await page.getByTestId("btn-trade-export-menu").click();
    const [reportDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("btn-export-trade-report").click(),
    ]);
    const reportHtml = fs.readFileSync((await reportDownload.path())!, "utf8");
    expect(reportHtml).toContain("中国医疗器械海关进出口与供应链集中度态势研判报告");
    expect(reportHtml).toContain(publishedReleaseId);
    expect((reportHtml.match(/<svg\b/g) ?? []).length).toBe(4);

    // 验证统一「导出」菜单导出双表统计汇总 CSV 与分页前全量筛选明细 CSV（单 BOM + # 溯源首部）
    await page.getByTestId("btn-trade-export-menu").click();
    const [dualCsvDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("btn-export-trade-summary-csv").click(),
    ]);
    const dualCsvText = fs.readFileSync((await dualCsvDownload.path())!, "utf8");
    expect(dualCsvText).toContain("进出口总额(亿美元)");
    expect(dualCsvText).toContain("90181100");

    await page.getByTestId("btn-trade-export-menu").click();
    const [filteredCsvDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("btn-export-trade-filtered-csv").click(),
    ]);
    const filteredCsvText = fs.readFileSync((await filteredCsvDownload.path())!, "utf8");
    expect(filteredCsvText.startsWith("\uFEFF")).toBe(true);
    expect(filteredCsvText.slice(1).includes("\uFEFF")).toBe(false);
    expect(filteredCsvText).toContain(`# 发布版本=${publishedReleaseId}`);
    expect(filteredCsvText).toContain("90181100");
    // 164 项税号分页前全量导出（远超每页 12 条）
    expect(filteredCsvText.trim().split(/\r?\n/).length).toBeGreaterThan(150);

    // 滚动至四维图表区，验证视口懒加载初始化、11 大类横向条形图、态势研判及搜索期间零卸载/零重复 echarts.init
    const categoryFig = page.locator("#fig-trade-category-share");
    await categoryFig.scrollIntoViewIfNeeded();
    await expect(page.locator("#fig-trade-category-donut")).toHaveCount(0);
    await expect(categoryFig).toContainText("11 大类");
    await expect(categoryFig.locator('[data-slot="figure-canvas"] svg')).toBeVisible();
    await expect(page.locator("#fig-trade-trend").locator('[data-slot="figure-canvas"] svg')).toBeVisible();
    await page.locator("#fig-trade-structure-ranking").scrollIntoViewIfNeeded();
    await expect(page.locator("#fig-trade-structure-ranking").locator('[data-slot="figure-canvas"] svg')).toBeVisible();
    await expect(page.locator("#fig-trade-concentration").locator('[data-slot="figure-canvas"] svg')).toBeVisible();
    await expect(page.getByTestId("trade-narrative-summary")).toBeVisible();
    await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);

    // 标记已初始化的 SVG 节点，验证输入与清空筛选词期间图表保持挂载且不触发重复 echarts.init
    await page.evaluate(() => {
      document.querySelectorAll('#trade-figures [data-slot="figure-canvas"] svg').forEach((el, idx) => {
        el.setAttribute("data-e2e-chart-instance", `init-${idx}`);
      });
    });
    await page.locator("#trade-local-filter").fill("90181100");
    await expect(page.locator("#fig-trade-trend")).toHaveCount(1);
    await expect(page.locator('#fig-trade-trend [data-slot="figure-canvas"] svg')).toHaveAttribute(
      "data-e2e-chart-instance",
      "init-0",
    );
    await page.locator("#trade-local-filter").fill("");
    await expect(page.locator('#fig-trade-trend [data-slot="figure-canvas"] svg')).toHaveAttribute(
      "data-e2e-chart-instance",
      "init-0",
    );

    // 验证图卡「下载」Disclosure 菜单导出的 CSV（含 # 版本溯源首部）与 SVG
    const trendFig = page.locator("#fig-trade-trend");
    await trendFig.scrollIntoViewIfNeeded();
    await trendFig.getByRole("button", { name: "下载" }).click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent("download"),
      trendFig.getByRole("button", { name: /导出数据\(CSV\)/ }).click(),
    ]);
    const exportedCsv = fs.readFileSync((await csvDownload.path())!, "utf8");
    expect(exportedCsv.startsWith("\uFEFF")).toBe(true);
    expect(exportedCsv.slice(1).includes("\uFEFF")).toBe(false);
    expect(exportedCsv).toContain(`# 发布版本=${publishedReleaseId}`);
    expect(exportedCsv).toContain("2024-01");
    expect(exportedCsv).toContain("0.8972");
    expect(exportedCsv).toContain("0.2038");
    expect(exportedCsv).toContain("89723246");
    expect(exportedCsv).toContain("20375226");

    await trendFig.getByRole("button", { name: "下载" }).click();
    const [svgDownload] = await Promise.all([
      page.waitForEvent("download"),
      trendFig.getByRole("button", { name: /导出图卡\(SVG\)/ }).click(),
    ]);
    const exportedSvg = fs.readFileSync((await svgDownload.path())!, "utf8");
    expect(exportedSvg).toContain(publishedReleaseId);
    expect(exportedSvg).toContain("2024-01");

    // 默认折叠溯源区：展开 <details id="trade-source"> 核验字典版本与 releaseId
    const sourceDetails = page.locator("#trade-source");
    await sourceDetails.scrollIntoViewIfNeeded();
    await expect(sourceDetails).not.toHaveAttribute("open", "");
    await sourceDetails.locator("summary").click();
    await expect(sourceDetails).toHaveAttribute("open", "");
    await expect(sourceDetails).toContainText("202601");
    await expect(sourceDetails).toContainText(publishedReleaseId);

    // (c) 38 号指标详情页 /system/38?period=2024-01 展示相同 releaseId 与相同金额
    await page.goto("/system/38?period=2024-01");
    const sysSnap = page.getByTestId("system-38-live-snapshot");
    await expect(sysSnap).toBeVisible();
    await expect(sysSnap).toContainText(publishedReleaseId);
    await expect(sysSnap).toContainText("0.2038");
    await expect(sysSnap).toContainText("0.8972");
    await expect(sysSnap).toContainText("+0.6935");

    // (d) 后台观测值核查页 /admin/observations?indicator_id=TRD-001&period=2024-01 定位同版派生观测记录
    await page.goto("/admin/observations?indicator_id=TRD-001&period=2024-01");
    const obsTable = page.getByRole("table", { name: "观测值查询结果" });
    await expect(obsTable).toContainText("TRD-001");
    await expect(obsTable).toContainText("2024-01");
    await expect(obsTable).toContainText(publishedReleaseId);

    // (e) 顶部全站搜索 HS8 90181100 命中同版记录并深链跳转至 /trade#trade-query 税号明细表
    await page.goto("/search?q=90181100");
    await expect(page.locator("main")).toContainText("90181100 心电图记录仪");
    await expect(page.locator("main")).toContainText(publishedReleaseId);
    await page.getByRole("link", { name: /进入进出口贸易深入筛选/ }).click();
    await expect(page).toHaveURL(/\/trade\?.*q=90181100.*#trade-query/);
    await expect(page.locator("main table")).toContainText("90181100");
    await expect(page.locator("main table")).toContainText("191,363,479 台");
  });

  test("3. 发布后实况视图无障碍检查（浅色 / 深色）：/trade、/system/38 与 38号海关向导均无 WCAG 2.1 AA 违规，390px 税号卡内展开零溢出", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      await useTheme(page, theme);
      for (const route of ["/trade?period=2024-01", "/system/38?period=2024-01", "/admin/import?seq=38"]) {
        await page.goto(route);
        if (route.includes("/admin/import")) {
          await page.getByRole("button", { name: /海关月度原件与清单/ }).click();
        }
        await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
        await page.waitForTimeout(200);
        const { violations } = await new AxeBuilder({ page: page as never })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          violations.map((v) => `${theme} ${route}: ${v.id} (${v.impact}) ${v.help}`),
        ).toEqual([]);
      }
    }

    // 校验实时发布态 /trade 在 390px 窄屏下税号卡内展开详情且零横向溢出
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/trade?period=2024-01");
    await expect(page.getByTestId("trade-release-meta")).toBeVisible();
    const detailBtn = page.getByRole("button", { name: /查看税号 90181100/ });
    await expect(detailBtn).toBeVisible();
    const mobileDetailId = await detailBtn.getAttribute("aria-controls");
    expect(mobileDetailId).toMatch(/-mobile-detail-90181100$/);
    await detailBtn.click();
    const detailPanel = page.locator(`#${mobileDetailId}`);
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("前三位进口来源");
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
