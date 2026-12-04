import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_BASE, useTheme } from "./support";

/**
 * Batch 6（AC-022 – AC-026）注册与准入解析 + 磁共振真实 UDI 全链路端到端验收
 * 覆盖：
 *  1. /regulation/registrations（创新 15 项 / 优先 12 项 / 阶段严格分列 / 筛选 / 原件与 PDF 溯源 / 折叠与重展开 / 兼容注册证书与审查指导原则页签）
 *  2. /products（全部 5 条真实磁共振 UDI-DI + udi.nmpa.gov.cn 官方直链）
 *  3. /products/umr-jupiter & /products/umr-880（写实磁共振配图加载、真实 UDI 卡片与国械注准20213060700 纠偏）
 *  4. /enterprises/united-imaging（企业创新管线 + 真实磁共振 UDI 明细）
 *  5. /system/02、/system/03、/system/05（▲ 解析标注 + 实时聚合 ECharts 图表非零渲染）
 *  6. 全站跨库搜索 /search（reg_hits 跨库召回与直达链接）
 *  7. /admin/import（02/03/05 轻量 JSON dry_run 合法预览 + 非法拦截且不落库）
 *  8. 桌面 1440×900 / 手机 390×844 × 浅/深色 WCAG 2.1 AA axe 无障碍扫描与零横向溢出
 */

const REAL_MRI_UDIS = [
  {
    udi_di: "06971576830336",
    model_spec: "uMR Jupiter",
    reg_no: "国械注准20223061141",
    urlFragment: "deviceRecordKey=0697157683033620220902011300928",
  },
  {
    udi_di: "06971576830268",
    model_spec: "uMR 880",
    reg_no: "国械注准20213060700",
    urlFragment: "deviceRecordKey=0697157683026820220404072036351",
  },
  {
    udi_di: "06938964322125",
    model_spec: "i_Vision 1.5T",
    reg_no: "国械注准20223060064",
    urlFragment: "deviceRecordKey=0693896432212520220406041817371",
  },
  {
    udi_di: "06970167442248",
    model_spec: "NeuMR Luna",
    reg_no: "国械注准20253062737",
    urlFragment: "deviceRecordKey=0697016744224820260107095019815",
  },
  {
    udi_di: "04056869039176",
    model_spec: "MAGNETOM Vida",
    reg_no: "国械注进20193060345",
    urlFragment: "deviceRecordKey=04056869039176202108241010505",
  },
] as const;

const A11Y_TARGET_ROUTES: readonly [string, string][] = [
  ["注册与准入", "/regulation/registrations"],
  ["产品型号与磁共振 UDI", "/products"],
  ["产品详情 uMR Jupiter", "/products/umr-jupiter"],
  ["企业档案 联影医疗", "/enterprises/united-imaging"],
  ["指标详情 02 创新审批", "/system/02"],
];

async function runAxeAudit(page: Page, viewportWidth: number) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
  await page.waitForTimeout(300);

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `viewport=${viewportWidth} scrollWidth=${scrollWidth}`).toBeLessThanOrEqual(viewportWidth);

  const { violations } = await new AxeBuilder({ page: page as never })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations.map(
    (v) =>
      `${v.id}（${v.impact}）${v.help}：${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(" | ")}${v.nodes.length > 3 ? ` 等 ${v.nodes.length} 处` : ""}`,
  );
}

test.describe("AC-022–AC-026 注册与准入解析与磁共振真实 UDI 端到端验收", () => {
  test("1. /regulation/registrations — 创新 15 项 / 优先 12 项、阶段严格分列、筛选、原件与审评报告 PDF 溯源及折叠交互", async ({
    page,
  }) => {
    await page.goto("/regulation/registrations");
    await page.waitForLoadState("networkidle");

    // 默认突出「创新审批 (15)」并展示「优先审批 (12)」「注册证书」「审查指导原则」四个页签
    const innovTab = page.getByRole("tab", { name: /创新审批/ });
    const priorityTab = page.getByRole("tab", { name: /优先审批/ });
    const certTab = page.getByRole("tab", { name: "注册证书" });
    const guidelineTab = page.getByRole("tab", { name: "审查指导原则" });

    await expect(innovTab).toHaveAttribute("aria-selected", "true");
    await expect(innovTab).toContainText("(15)");
    await expect(priorityTab).toContainText("(12)");
    await expect(certTab).toBeVisible();
    await expect(guidelineTab).toBeVisible();

    // 审评阶段严格分列计数（创新：公示中 2 / 审评中 4 / 已获批 9 / 附审评报告 5），并显示样本口径提示
    const stageSection = page.locator('section[aria-label="审评阶段分列统计"]');
    await expect(stageSection.getByRole("button", { name: /公示中/ })).toContainText("2");
    await expect(stageSection.getByRole("button", { name: /审评中/ })).toContainText("4");
    await expect(stageSection.getByRole("button", { name: /已获批/ })).toContainText("9");
    await expect(stageSection.getByRole("button", { name: /附审评报告/ })).toContainText("5");
    await expect(page.getByTestId("reg-scope-notice")).toContainText("分开统计");

    const rows = page.locator('[data-testid^="special-review-row-"]');
    await expect(rows).toHaveCount(15);

    // 点击「公示中」阶段快捷筛选：仅剩 2 条公示中记录，且绝不含正式注册证号
    await stageSection.getByRole("button", { name: /公示中/ }).click();
    await expect(page).toHaveURL(/stage=publicized/);
    await expect(rows).toHaveCount(2);
    await expect(page.locator("#reg-results-panel")).toContainText("心脏内超声成像系统");
    await expect(page.locator("#reg-results-panel")).toContainText("三分支弓部介入覆膜支架系统");
    // 2 条以内自动展开，验证支持手动收起与重新展开
    const publicizedRow = page.getByTestId("special-review-row-innov:2026-19-tingsheng");
    const publicizedToggle = publicizedRow.getByRole("button", { name: /收起详情|展开详情/ });
    await expect(publicizedToggle).toHaveAttribute("aria-expanded", "true");
    await publicizedToggle.click();
    await expect(publicizedToggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("special-review-detail-innov:2026-19-tingsheng")).toHaveCount(0);
    await publicizedToggle.click();
    await expect(publicizedToggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("special-review-detail-innov:2026-19-tingsheng")).toContainText("未获批");

    // 重置筛选后按关键词搜索 CQZ2200057（联影 5.0T uMR Jupiter）：校验原件溯源、SHA-256 短摘、CMDE PDF 链接与关联 UDI
    await page.getByRole("button", { name: "重置条件" }).click();
    await expect(rows).toHaveCount(15);

    const keywordInput = page.getByLabel("关键词（产品名 / 申报企业 / 证号 / 受理号）");
    await keywordInput.fill("CQZ2200057");
    await expect(rows).toHaveCount(1);
    const jupiterDetail = page.getByTestId("special-review-detail-innov:2022-CQZ2200057");
    await expect(jupiterDetail).toBeVisible();
    await expect(jupiterDetail).toContainText("国械注准20223061141");
    await expect(jupiterDetail).toContainText("第 4 页 / 第 11 页");
    await expect(jupiterDetail).toContainText("9c2548cbcfc3281a");
    await expect(jupiterDetail).toContainText("30c23de374ab1dd2");
    await expect(
      jupiterDetail.locator('a[href="https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf"]'),
    ).toBeVisible();
    await expect(jupiterDetail).toContainText("06971576830336");
    await expect(jupiterDetail.locator('a[href*="udi.nmpa.gov.cn/showDetailCX.html"]')).toBeVisible();

    // 校验博睿康脑机接口 CQZ2600324 审评报告 PDF 溯源与折叠/重展开
    await keywordInput.fill("CQZ2600324");
    await expect(rows).toHaveCount(1);
    const bciRow = page.getByTestId("special-review-row-innov:2026-CQZ2600324");
    const bciDetail = page.getByTestId("special-review-detail-innov:2026-CQZ2600324");
    await expect(bciDetail).toBeVisible();
    await expect(bciDetail).toContainText("植入式脑机接口手部运动功能代偿系统");
    await expect(bciDetail).toContainText("第 4 页 / 第 17 页");
    await expect(bciDetail).toContainText("ba9447b7fb74a251");
    await expect(bciDetail).toContainText("d4c08e03fd8f28a6");
    await expect(
      bciDetail.locator('a[href="https://www.cmde.org.cn/directory/web/cmde/images/1775031381651060289.pdf"]'),
    ).toBeVisible();

    const bciToggle = bciRow.getByRole("button", { name: /收起详情|展开详情/ });
    await bciToggle.click();
    await expect(bciToggle).toHaveAttribute("aria-expanded", "false");
    await expect(bciDetail).toHaveCount(0);
    await bciToggle.click();
    await expect(bciToggle).toHaveAttribute("aria-expanded", "true");
    await expect(bciDetail).toBeVisible();

    // 切换至「优先审批」页签：重置关键词，校验 12 条优先记录与严格分列阶段计数（公示 3 / 审评 6 / 获批 3 / PDF 2）
    await page.getByRole("button", { name: "重置条件" }).click();
    await priorityTab.click();
    await expect(priorityTab).toHaveAttribute("aria-selected", "true");
    await expect(stageSection.getByRole("button", { name: /公示中/ })).toContainText("3");
    await expect(stageSection.getByRole("button", { name: /审评中/ })).toContainText("6");
    await expect(stageSection.getByRole("button", { name: /已获批/ })).toContainText("3");
    await expect(stageSection.getByRole("button", { name: /附审评报告/ })).toContainText("2");
    await expect(rows).toHaveCount(12);

    // 展开优先审批已获批记录（CQZ2301813 宁波健世瓣膜，附 18 页审评报告 PDF）
    const kenvalveRow = page.getByTestId("special-review-row-priority:CQZ2301813");
    await kenvalveRow.getByRole("button", { name: "展开详情" }).click();
    const kenvalveDetail = page.getByTestId("special-review-detail-priority:CQZ2301813");
    await expect(kenvalveDetail).toBeVisible();
    await expect(kenvalveDetail).toContainText("第 4 页 / 第 18 页");
    await expect(
      kenvalveDetail.locator('a[href="https://www.cmde.org.cn/directory/web/cmde/images/1739166806951006084.pdf"]'),
    ).toBeVisible();

    // 兼容「注册证书」与「审查指导原则」页签
    await certTab.click();
    await expect(certTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("reg-row-reg-cert-20223061141")).toBeVisible();
    await expect(page.getByTestId("reg-row-reg-cert-20213060700")).toBeVisible();

    await guidelineTab.click();
    await expect(guidelineTab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('[data-testid^="reg-row-"]').first()).toBeVisible();
  });

  test("2. /products — 全部 5 条真实磁共振 UDI-DI、官方 udi.nmpa.gov.cn 直链与无占位 DI", async ({ page }) => {
    await page.goto("/products");
    await page.waitForLoadState("networkidle");

    const udiSection = page.locator("#mri-udi-section");
    await expect(udiSection).toBeVisible();
    await expect(udiSection).toContainText("共 5 条");

    const udiTable = page.getByRole("table", { name: "国家药监局磁共振 UDI-DI 规格型号明细表" });
    await expect(udiTable.locator("tbody tr")).toHaveCount(5);

    for (const u of REAL_MRI_UDIS) {
      await expect(udiTable).toContainText(u.udi_di);
      await expect(udiTable).toContainText(u.model_spec);
      await expect(udiTable).toContainText(u.reg_no);
      await expect(udiTable.locator(`a[href*="udi.nmpa.gov.cn/showDetailCX.html?${u.urlFragment}"]`)).toBeVisible();
    }

    // 确认无遗留占位 DI
    await expect(page.locator("main")).not.toContainText("06971928370016");
    await expect(page.locator("main")).not.toContainText("06971928370023");

    // 勾选「展开 UDI-DI 包装标识」在型号行内联展示真实 UDI 与直链
    await page.getByLabel("展开 UDI-DI 包装标识").click();
    await expect(page).toHaveURL(/channel=udi/);
    const modelTable = page.getByRole("table", { name: "医疗器械产品型号名录" });
    await expect(modelTable).toContainText("06971576830336");
    await expect(modelTable).toContainText("06971576830268");
  });

  test("3. /products/umr-jupiter & /products/umr-880 — 写实磁共振配图加载、真实 UDI 与国械注准20213060700", async ({
    page,
  }) => {
    // uMR Jupiter 5.0T
    await page.goto("/products/umr-jupiter");
    await page.waitForLoadState("networkidle");

    const jupiterVisual = page.getByTestId("product-visual-umr-jupiter").locator("img");
    await expect(jupiterVisual).toBeVisible();
    await expect(jupiterVisual).toHaveAttribute("src", "/images/products/umr-jupiter-5t.png");
    const jupiterImgMeta = await jupiterVisual.evaluate((img: HTMLImageElement) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    expect(jupiterImgMeta.complete).toBe(true);
    expect(jupiterImgMeta.naturalWidth).toBeGreaterThan(200);
    expect(jupiterImgMeta.naturalHeight).toBeGreaterThan(150);

    await expect(page.locator("main")).toContainText("06971576830336");
    await expect(page.locator("main")).toContainText("国械注准20223061141");
    await expect(
      page.locator('a[href*="udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928"]').first(),
    ).toBeVisible();

    // uMR 880 3.0T（修正后真实注册证国械注准20213060700 + UDI-DI 06971576830268）
    await page.goto("/products/umr-880");
    await page.waitForLoadState("networkidle");

    const umr880Visual = page.getByTestId("product-visual-umr-880").locator("img");
    await expect(umr880Visual).toBeVisible();
    await expect(umr880Visual).toHaveAttribute("src", "/images/products/umr-880-3t.png");
    const umr880ImgMeta = await umr880Visual.evaluate((img: HTMLImageElement) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    expect(umr880ImgMeta.complete).toBe(true);
    expect(umr880ImgMeta.naturalWidth).toBeGreaterThan(200);
    expect(umr880ImgMeta.naturalHeight).toBeGreaterThan(150);

    await expect(page.locator("main")).toContainText("国械注准20213060700");
    await expect(page.locator("main")).not.toContainText("国械注准20223061141");
    await expect(page.locator("main")).toContainText("06971576830268");
    await expect(
      page.locator('a[href*="udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351"]').first(),
    ).toBeVisible();

    const umr880Details = page.locator('section[aria-labelledby="model-specs-heading"] details');
    await umr880Details.locator("summary").click();
    await expect(umr880Details).toContainText("06971576830268");
    await expect(umr880Details).toContainText("国械注准20213060700");

    // 无配图型号（图迈 MT-1000）不渲染占位 <img>
    await page.goto("/products/toumai-mt-1000");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main img")).toHaveCount(0);
  });

  test("4. /enterprises/united-imaging — 企业创新管线、2 条真实磁共振 UDI 与 4 区块结构", async ({ page }) => {
    await page.goto("/enterprises/united-imaging");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main section")).toHaveCount(4);

    const reviewsBlock = page.getByTestId("enterprise-special-reviews");
    await expect(reviewsBlock).toBeVisible();
    await expect(reviewsBlock).toContainText("创新与优先审批管线");
    await expect(reviewsBlock).toContainText("国械注准20223061141");
    await expect(reviewsBlock).toContainText("磁共振成像系统");
    await expect(
      reviewsBlock.locator('a[href*="1663555209371083806.pdf"]'),
    ).toBeVisible();

    const udiBlock = page.getByTestId("enterprise-udi-items");
    await expect(udiBlock).toBeVisible();
    await expect(udiBlock).toContainText("磁共振 UDI-DI 标识明细（2 条）");
    await expect(udiBlock).toContainText("06971576830336");
    await expect(udiBlock).toContainText("uMR Jupiter");
    await expect(udiBlock).toContainText("06971576830268");
    await expect(udiBlock).toContainText("uMR 880");
    await expect(udiBlock).toContainText("国械注准20213060700");
    await expect(udiBlock.locator('a[href*="udi.nmpa.gov.cn/showDetailCX.html"]')).toHaveCount(2);
  });

  test("5. /system/02、/system/03、/system/05 — 文本解析标注与实时聚合 ECharts 图表非零渲染", async ({ page }) => {
    for (const [seq, expectedText, minCharts] of [
      ["02", "创新审批审评阶段分布", 2],
      ["03", "优先审批审评阶段分布", 2],
      ["05", "磁共振成像系统（06-09-03）真实 UDI-DI 企业分布", 1],
    ] as const) {
      await page.goto(`/system/${seq}`);
      await page.waitForLoadState("networkidle");

      const liveSummary = page.getByTestId(`system-${seq}-live-summary`);
      await expect(liveSummary).toBeVisible();
      await expect(liveSummary).toContainText(expectedText);

      if (seq === "02" || seq === "03") {
        await expect(page.locator("main")).toContainText("▲");
      } else {
        await expect(liveSummary).toContainText("06971576830336");
        await expect(liveSummary).toContainText("06971576830268");
      }

      const chartSvgs = liveSummary.locator('[data-slot="figure-canvas"] svg');
      await expect(chartSvgs).toHaveCount(minCharts);
      for (let i = 0; i < minCharts; i += 1) {
        const box = await chartSvgs.nth(i).boundingBox();
        expect(box, `/system/${seq} chart[${i}] boundingBox`).not.toBeNull();
        expect(box!.width).toBeGreaterThan(150);
        expect(box!.height).toBeGreaterThan(120);
      }
    }
  });

  test("6. 全站跨库检索 — reg_hits 跨库召回（uMR Jupiter / 脑机接口 / 06971576830336 / CQZ2400150）与直达跳转", async ({
    page,
  }) => {
    // 1) 通过页眉搜索弹层搜索「uMR Jupiter」
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: "全站搜索" }).click();
    const dialog = page.getByRole("dialog", { name: "全站搜索" });
    await dialog.getByLabel("检索关键词").fill("uMR Jupiter");
    await dialog.getByLabel("检索关键词").press("Enter");
    await expect(page).toHaveURL(/\/search\?q=uMR(\+|%20)Jupiter/);
    await expect(page.locator('[id="search-hit-reg-hit-innov:2022-CQZ2200057"]')).toBeVisible();
    await expect(page.locator('[id="search-hit-reg-hit-06971576830336"]')).toBeVisible();

    // 2) 搜索「脑机接口」召回博睿康创新审批并点击直达展开详情
    await page.goto(`/search?q=${encodeURIComponent("脑机接口")}`);
    const bciHit = page.locator('[id="search-hit-reg-hit-innov:2026-CQZ2600324"]');
    await expect(bciHit).toBeVisible();
    await expect(bciHit).toContainText("植入式脑机接口手部运动功能代偿系统");
    await bciHit.getByRole("link", { name: /查看创新审批/ }).click();
    await expect(page).toHaveURL(/\/regulation\/registrations\?tab=innovation&id=innov%3A2026-CQZ2600324/);
    await expect(page.getByTestId("special-review-detail-innov:2026-CQZ2600324")).toBeVisible();

    // 3) 搜索真实 UDI-DI「06971576830336」直达 /products/umr-jupiter
    await page.goto("/search?q=06971576830336");
    const udiHit = page.locator('[id="search-hit-reg-hit-06971576830336"]');
    await expect(udiHit).toBeVisible();
    await udiHit.getByRole("link", { name: /查看型号详情/ }).click();
    await expect(page).toHaveURL(/\/products\/umr-jupiter$/);

    // 4) 搜索优先审批受理号「CQZ2400150」召回鑫高益 Spin MRI 并直达优先审批页签展开详情
    await page.goto("/search?q=CQZ2400150");
    const priorityHit = page.locator('[id="search-hit-reg-hit-priority:CQZ2400150"]');
    await expect(priorityHit).toBeVisible();
    await expect(priorityHit).toContainText("Spin MRI");
    await priorityHit.getByRole("link", { name: /查看优先审批/ }).click();
    await expect(page).toHaveURL(/\/regulation\/registrations\?tab=priority&id=priority%3ACQZ2400150/);
    await expect(page.getByTestId("special-review-detail-priority:CQZ2400150")).toBeVisible();
  });

  test("7. /admin/import — 轻量 JSON dry_run 合法预检与非法负载拦截（不写入 D1）", async ({ page, request }) => {
    await page.goto("/admin/import?seq=02");
    await page.waitForLoadState("networkidle");

    const flow = page.getByTestId("reg-json-import-flow");
    await expect(flow).toBeVisible();

    // 载入合法 V3.0 契约示例并执行 dry_run 预检
    await flow.getByRole("button", { name: "载入 V3.0 契约示例" }).click();
    const dryRunBtn = flow.getByRole("button", { name: /预检校验（dry_run）/ });
    const commitBtn = flow.getByRole("button", { name: "确认原子写入" });
    await expect(commitBtn).toBeDisabled();

    await dryRunBtn.click();
    const resultBox = flow.getByTestId("reg-dry-run-result");
    await expect(resultBox).toBeVisible();
    await expect(resultBox).toContainText("校验通过");
    await expect(resultBox).toContainText("全部记录通过 V3.0 契约与外键校验");
    await expect(commitBtn).toBeEnabled();

    // 构造非法负载：review_stage="publicized" 却混填 approval_year，验证 dry_run 返回校验错误且禁止写入
    const invalidPayload = {
      target: "special_reviews",
      filename: "e2e_invalid_stage.json",
      source_docs: [
        {
          doc_id: "doc:e2e-invalid-probe",
          doc_type: "cmde_publicity",
          title: "E2E 非法阶段校验探测原件",
          source_org: "CMDE",
          source_url: "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/index.html",
          source_sha256: "a".repeat(64),
          published_date: "2026-11-20",
          page_count: null,
          excerpt_page: null,
          excerpt_text: "仅用于 dry_run 非法阶段校验测试，不会落库。",
          parsed_json: {},
          parser_version: "v1",
          fetched_at: "2026-12-01T00:00:00.000Z",
        },
      ],
      special_reviews: [
        {
          id: "innov:e2e-invalid-dryrun-probe",
          channel_type: "innovation",
          v3_seq: "02",
          indicator_id: "INN-029",
          acceptance_or_batch_no: "2026年第99号",
          product_name: "E2E非法阶段探测器械",
          product_category: "医学影像",
          applicant_name: "测试企业",
          enterprise_slug: null,
          region: "上海",
          apply_year: 2026,
          apply_or_publicity_date: "2026-11-20",
          review_stage: "publicized",
          approval_year: 2026,
          approval_date: "2026-11-21",
          reg_no: "INVALID-REG-NO",
          reason_or_highlight: "故意违规用于验证 dry_run 拦截",
          primary_doc_id: "doc:e2e-invalid-probe",
          review_report_doc_id: null,
          batch_id: null,
          updated_at: "2026-12-01T00:00:00.000Z",
        },
      ],
    };

    const textarea = flow.getByLabel("解析 JSON 内容");
    await textarea.fill(JSON.stringify(invalidPayload, null, 2));
    await dryRunBtn.click();

    await expect(resultBox).toContainText("校验未通过");
    await expect(commitBtn).toBeDisabled();

    const errTable = flow.getByRole("table", { name: "注册与 UDI 导入校验错误清单" });
    await expect(errTable).toBeVisible();
    await expect(errTable).toContainText("approval_year");

    // 确认 D1 未被 dry_run 污染
    const probeRes = await request.get(
      `${API_BASE}/api/registrations/special-reviews/innov%3Ae2e-invalid-dryrun-probe`,
    );
    expect(probeRes.status()).toBe(404);
  });
});

for (const [device, opts, viewportWidth] of [
  ["桌面", { viewport: { width: 1440, height: 900 } }, 1440],
  ["手机", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 390],
] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`AC-026 无障碍与零溢出 · ${device} · ${theme === "light" ? "浅色" : "深色"}`, () => {
      test.use(opts);
      for (const [name, route] of A11Y_TARGET_ROUTES) {
        test(`${name} (${route})`, async ({ page }) => {
          test.setTimeout(60_000);
          await useTheme(page, theme);
          await page.goto(route);
          expect(await runAxeAudit(page, viewportWidth)).toEqual([]);
        });
      }
    });
  }
}
