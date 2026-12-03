import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { V2_SEED_CATALOG_RECORDS, V2_SEED_STATISTICS } from "@mdes/shared";
import { ISSUE } from "../src/content/issue";
import EnterpriseDetailPage from "../src/pages/enterprise-detail";
import EnterprisesPage from "../src/pages/enterprises";
import OverviewPage from "../src/pages/overview";
import ProductDetailPage from "../src/pages/product-detail";
import ProductsPage from "../src/pages/products";
import TechnologiesPage from "../src/pages/technologies";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** 极简事件 DOM 桩：用于验证企业详情页单图卡标签切换（研发投入占比 ↔ 主营业务结构） */
function installInteractiveDomStub() {
  class StubNode {
    nodeType = 1;
    tagName: string;
    namespaceURI = "http://www.w3.org/1999/xhtml";
    style: Record<string, unknown> = {};
    children: StubNode[] = [];
    parentNode: StubNode | null = null;
    ownerDocument: unknown;
    attributes = new Map<string, string>();
    listeners = new Map<string, Set<(e: unknown) => void>>();
    textContent = "";
    value = "";
    selected = false;
    defaultSelected = false;

    constructor(tagName: string, ownerDoc: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDoc;
    }

    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }

    get firstChild() {
      return this.children[0] ?? null;
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    appendChild<T extends StubNode>(child: T): T {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild<T extends StubNode>(child: T): T {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }
    insertBefore<T extends StubNode>(child: T, refNode: StubNode | null): T {
      child.parentNode = this;
      if (!refNode) {
        this.children.push(child);
        return child;
      }
      const idx = this.children.indexOf(refNode);
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(cb);
    }
    removeEventListener(type: string, cb: (e: unknown) => void) {
      this.listeners.get(type)?.delete(cb);
    }
    closest(selector: string): StubNode | null {
      let cur: StubNode | null = this;
      while (cur) {
        if (selector.toUpperCase() === cur.tagName) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    dispatchEvent(event: { type: string; target?: unknown; bubbles?: boolean }) {
      const evt = {
        ...event,
        target: event.target ?? this,
        currentTarget: this,
        preventDefault: () => {},
        stopPropagation: () => {},
      };
      let node: StubNode | null = this;
      while (node) {
        for (const cb of node.listeners.get(event.type) ?? []) {
          cb(evt);
        }
        if (event.bubbles === false) break;
        node = node.parentNode;
      }
      return true;
    }
    getAllText(): string {
      const parts: string[] = [];
      if (this.textContent) parts.push(this.textContent);
      for (const ch of this.children) {
        if (ch instanceof StubNode) {
          parts.push(ch.getAllText());
        } else if (typeof (ch as unknown as { nodeValue?: string }).nodeValue === "string") {
          parts.push((ch as unknown as { nodeValue: string }).nodeValue);
        }
      }
      return parts.join("");
    }
    findAll(pred: (n: StubNode) => boolean): StubNode[] {
      const out: StubNode[] = [];
      if (pred(this)) out.push(this);
      for (const ch of this.children) {
        if (ch instanceof StubNode) out.push(...ch.findAll(pred));
      }
      return out;
    }
  }

  class StubIFrame extends StubNode {}

  const doc: Record<string, unknown> = {
    nodeType: 9,
    documentElement: null as unknown,
    body: null as unknown,
    activeElement: null as unknown,
    defaultView: null as unknown,
    createElement(tag: string) {
      return new StubNode(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new StubNode(tag, doc);
    },
    createTextNode(text: string) {
      return { nodeType: 3, nodeValue: text, ownerDocument: doc };
    },
    createComment(text: string) {
      return { nodeType: 8, nodeValue: text, ownerDocument: doc };
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const docEl = new StubNode("html", doc);
  const bodyEl = new StubNode("body", doc);
  doc.documentElement = docEl;
  doc.body = bodyEl;
  doc.activeElement = bodyEl;
  docEl.appendChild(bodyEl);

  const win = {
    document: doc,
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    getComputedStyle: () => ({ animationName: "none", getPropertyValue: () => "" }),
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      matches: false,
      media: "",
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
    }),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(16);
      return 1;
    },
    cancelAnimationFrame: () => {},
  };
  doc.defaultView = win;

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container };
}

describe("Batch 3：研究与实体详情页极简重构契约", () => {
  it("OverviewPage 呈现三段式首页：左卡片右内容可点击切换轮播 + 4 项核心监测指标 + ITEI 研判与权威发布双栏", async () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/"]}>
          <OverviewPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 三段式结构（首屏轮播 + 核心监测指标 + 研判观点与权威发布）
    const sections = html.match(/<section\b/g) ?? [];
    expect(sections).toHaveLength(3);

    // 第 1 段：HeroCarousel（左视觉舞台 + 左右箭头 + 4 枚缩略图 | 右标题 h1 + 摘要 + CTA + 4 枚分页点 + 暂停键）
    expect(html).toContain('aria-label="本期焦点发布"');
    expect(html).toContain('aria-label="上一帧"');
    expect(html).toContain('aria-label="下一帧"');
    expect(html).toContain('aria-label="焦点缩略图切换"');
    expect(html).toContain('aria-label="轮播分页指示"');
    expect(html.match(/<h1\b/g) ?? []).toHaveLength(1);
    expect(text).toContain("中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）");
    expect(text).toContain("2026-11-15");
    expect(text).toContain("查看报告详情");
    expect(html).toContain('href="/reports/mdes-2026q3-high-end-imaging-report"');

    // 第 2 段：4 列核心监测指标通栏（numeral-lg + Sparkline，严格对齐 STAT-REG-CLASS3-TREND@2026.09.1 与贸易季度表）
    expect(html).toContain('aria-label="核心监测指标"');
    expect(text).toContain("三类首次注册");
    expect(text).toContain("2,402");
    expect(text).toContain("78.7%");
    expect(text).toContain("获批创新器械");
    expect(text).toContain("56");
    expect(text).toContain("器械出口额");
    expect(text).toContain("312.6");
    expect(text).toContain("器械进口额");
    expect(text).toContain("268.4");
    expect(html).toContain('href="/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1"');
    expect(html).not.toContain('href="/regulation/registrations?channel=innov"');
    expect(html).toContain('href="/trade"');

    // 第 3 段：7:5 双栏（ITEI 研判 5 条 + 权威发布 2 份报告）
    expect(html).toContain('aria-label="研判观点与权威发布"');
    expect(text).toContain("ITEI 研判");
    expect(text).toContain("权威发布");
    expect(text).toContain("苏粤京沪");
    expect(text).toContain("62.4%");
    expect(text).not.toContain("五省市");
    expect(text).not.toContain("首次注册新增量");
    expect(html).toContain('href="/trade#fig-trade-concentration"');
    expect(html).toContain('href="/statistics/STAT-REG-PROVINCE-STOCK"');
    expect(html).toContain('href="/enterprises/united-imaging"');
    expect(html).toContain('href="/reports/mdes-2026q2-customs-supply-chain-briefing"');

    // 禁用语、内部编码与旧错数核查
    expect(text).not.toContain("2,814");
    expect(text).not.toContain("71.2%");
    expect(text).not.toContain("2026 年 10 月，");
    expect(text).not.toContain("赛道");
    expect(text).not.toContain("穿透");
    expect(text).not.toContain("跃迁");
    expect(text).not.toContain("R&D");
    expect(text).not.toContain("STAT-");
    expect(html).not.toContain("ScopedSearchBar");

    // 交互验证：点击缩略图、右箭头与分页指示按钮可即时切换右侧标题、摘要与链接
    const { container } = installInteractiveDomStub();
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/"]}>
            <OverviewPage />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const getHeading = () => container.findAll((n) => n.tagName === "H1")[0]?.getAllText() ?? "";
    expect(getHeading()).toContain("中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）");

    // 1. 点击第 2 枚缩略图切换至创新器械专题
    const thumb2 = container.findAll(
      (n) => n.tagName === "BUTTON" && (n.getAttribute("aria-label") ?? "").includes("第 2 帧：创新器械专题"),
    )[0];
    expect(thumb2).toBeDefined();
    await act(async () => {
      thumb2!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("创新医疗器械审评提速");
    expect(thumb2!.getAttribute("aria-pressed")).toBe("true");
    const slide2Links = container.findAll(
      (n) => n.tagName === "A" && n.getAttribute("href") === "/regulation/registrations?tab=innovation&stage=approved",
    );
    expect(slide2Links.length).toBeGreaterThanOrEqual(1);
    expect(container.getAllText()).toContain("精选已获批案例");

    // 2. 点击右侧「下一帧」箭头切换至第 3 帧（三类注册趋势）
    const nextBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "下一帧",
    )[0];
    expect(nextBtn).toBeDefined();
    await act(async () => {
      nextBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("第三类医疗器械首次注册国产占比连续五年攀升至 78.7%");

    // 3. 点击左侧「上一帧」箭头回到第 2 帧
    const prevBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "上一帧",
    )[0];
    expect(prevBtn).toBeDefined();
    await act(async () => {
      prevBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("创新医疗器械审评提速");

    // 4. 点击第 4 枚分页指示按钮切换至海关进出口走势
    const dot4 = container.findAll(
      (n) => n.tagName === "BUTTON" && (n.getAttribute("aria-label") ?? "").includes("切换到第 4 帧"),
    )[0];
    expect(dot4).toBeDefined();
    await act(async () => {
      dot4!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("医疗器械贸易顺差稳步扩大");
    expect(dot4!.getAttribute("aria-pressed")).toBe("true");

    // 5. 切换暂停/恢复自动轮播按钮
    const pauseBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "暂停自动轮播",
    )[0];
    expect(pauseBtn).toBeDefined();
    await act(async () => {
      pauseBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(pauseBtn!.getAttribute("aria-label")).toBe("恢复自动轮播");

    await act(async () => {
      root.unmount();
    });
  });

  it("Round-2 P1 / P2-1 / P2-2：首页 ISSUE 严格派生自 STAT-REG-CLASS3-TREND@2026.09.1、STAT-REG-PROVINCE-STOCK 与 V2 种子报告", () => {
    const regStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-REG-CLASS3-TREND")!;
    const provStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-REG-PROVINCE-STOCK")!;
    const q3Report = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q3-high-end-imaging-report",
    )!;
    const q2Report = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q2-customs-supply-chain-briefing",
    )!;

    // 1. P1：regTrendSeries 与 STAT-REG-CLASS3-TREND@2026.09.1 逐期完全一致
    const domSeries = regStat.dataset.series.find((s) => s.key === "domestic_class3")!;
    const impSeries = regStat.dataset.series.find((s) => s.key === "import_class3")!;
    const innovSeries = regStat.dataset.series.find((s) => s.key === "innov_approved")!;
    expect(regStat.version).toBe("2026.09.1");
    expect(ISSUE.regTrendSeries).toHaveLength(regStat.dataset.periods.length);

    regStat.dataset.periods.forEach((period, idx) => {
      const row = ISSUE.regTrendSeries[idx]!;
      const dom = Number(domSeries.values[idx]);
      const imp = Number(impSeries.values[idx]);
      const expectedShare = Number(((dom / (dom + imp)) * 100).toFixed(1));
      expect(row.period).toBe(period);
      expect(row.domesticCount).toBe(dom);
      expect(row.importCount).toBe(imp);
      expect(row.domesticShare).toBe(expectedShare);
    });

    const latestReg = ISSUE.regTrendSeries[ISSUE.regTrendSeries.length - 1]!;
    expect(latestReg).toMatchObject({
      period: "2026Q1-Q3",
      domesticCount: 1890,
      importCount: 512,
      domesticShare: 78.7,
    });
    expect(latestReg.domesticCount + latestReg.importCount).toBe(2402);

    // 2. P1：首页轮播第 2、3 帧与 4 项 KPI 条全部对齐 STAT-REG-CLASS3-TREND@2026.09.1（2,402 / 1,890 / 512 / 78.7% / 56）
    const slide2 = ISSUE.heroSlides[1]!;
    const slide3 = ISSUE.heroSlides[2]!;
    expect(slide2.synopsis).toContain("56 件");
    expect(slide2.posterFoot).toContain("56 件");
    expect(slide2.synopsis).not.toContain("49 件");
    expect(slide2.href).toBe("/regulation/registrations?tab=innovation&stage=approved");
    expect(slide2.ctaLabel).toContain("精选已获批案例");
    expect(slide3.href).toBe("/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1");
    expect(slide3.title).toContain("78.7%");
    expect(slide3.synopsis).toContain("60.8%");
    expect(slide3.synopsis).toContain("78.7%");
    expect(slide3.synopsis).toContain("2,402 件");
    expect(slide3.synopsis).toContain("1,890 件");
    expect(slide3.synopsis).toContain("512 件");
    expect(slide3.synopsis).not.toContain("五省市");
    expect(slide3.synopsis).not.toContain("71.2%");

    const statReg = ISSUE.homepageStats.find((s) => s.id === "stat-reg")!;
    const statInnov = ISSUE.homepageStats.find((s) => s.id === "stat-innov")!;
    const statExp = ISSUE.homepageStats.find((s) => s.id === "stat-exp")!;
    const statImp = ISSUE.homepageStats.find((s) => s.id === "stat-imp")!;
    expect(statReg.value).toBe(2402);
    expect(statReg.delta).toContain("78.7%");
    expect(statReg.delta).toContain("1,890");
    expect(statReg.href).toBe("/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1");
    expect(statReg.trend).toEqual([1948, 2500, 2654, 2812, 3074, 2402]);
    expect(statInnov.value).toBe(56);
    expect(statInnov.href).toBe("/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1");
    expect(statInnov.trend).toEqual(innovSeries.values);

    // 贸易 KPI 与季度序列严格自洽（2026Q1-Q3 出口 312.6 / 进口 268.4）
    const expQ1Q3 = Number(
      ISSUE.tradeTrendSeries
        .filter((r) => r.period.startsWith("2026Q"))
        .reduce((acc, r) => acc + r.exportUsd, 0)
        .toFixed(1),
    );
    const impQ1Q3 = Number(
      ISSUE.tradeTrendSeries
        .filter((r) => r.period.startsWith("2026Q"))
        .reduce((acc, r) => acc + r.importUsd, 0)
        .toFixed(1),
    );
    expect(statExp.value).toBe(expQ1Q3);
    expect(statImp.value).toBe(impQ1Q3);
    expect(statExp.trend).toEqual(ISSUE.tradeTrendSeries.map((r) => r.exportUsd));
    expect(statImp.trend).toEqual(ISSUE.tradeTrendSeries.map((r) => r.importUsd));

    // 3. P2-1：第 1 帧与「权威发布」2 份卡片与 V2 种子报告标题、期次、日期完全一致
    const slide1 = ISSUE.heroSlides[0]!;
    expect(slide1.title).toBe(q3Report.title);
    expect(slide1.href).toBe(`/reports/${q3Report.slug}`);
    expect(slide1.posterKicker).toContain(String(q3Report.detail.issue_label));
    expect(slide1.posterKicker).toContain(String(q3Report.detail.published_date));
    expect(slide1.synopsis).toContain(`发布于 ${String(q3Report.detail.published_date)}`);
    expect(slide1.synopsis).not.toContain("2026 年 10 月，");
    expect(slide1.title).not.toContain("医疗器械产业运行监测报告");

    expect(ISSUE.homepageBriefings).toHaveLength(2);
    expect(ISSUE.homepageBriefings[0]!.title).toBe(q3Report.title);
    expect(ISSUE.homepageBriefings[0]!.date).toBe(String(q3Report.detail.published_date));
    expect(ISSUE.homepageBriefings[0]!.issueTag).toContain(String(q3Report.detail.issue_label));
    expect(ISSUE.homepageBriefings[0]!.href).toBe(`/reports/${q3Report.slug}`);
    expect(ISSUE.homepageBriefings[1]!.title).toBe(q2Report.title);
    expect(ISSUE.homepageBriefings[1]!.date).toBe(String(q2Report.detail.published_date));
    expect(ISSUE.homepageBriefings[1]!.issueTag).toContain(String(q2Report.detail.issue_label));
    expect(ISSUE.homepageBriefings[1]!.href).toBe(`/reports/${q2Report.slug}`);

    // 4. P2-2：区域集聚观点与 STAT-REG-PROVINCE-STOCK 一致（苏粤京沪四地、有效注册证存量 62.4%），其余 4 条亦与目标页一致
    const provInsight = ISSUE.homepageInsights.find((i) => i.href === "/statistics/STAT-REG-PROVINCE-STOCK")!;
    expect(provInsight).toBeDefined();
    expect(provStat.dataset.periods.slice(0, 4)).toEqual(["江苏", "广东", "北京", "上海"]);
    expect(provInsight.title).toContain("苏粤京沪");
    expect(provInsight.title).toContain("有效注册证存量");
    expect(provInsight.title).toContain("62.4%");
    expect(provInsight.title).not.toContain("五省市");
    expect(provInsight.title).not.toContain("首次注册新增量");

    const modelInsight = ISSUE.homepageInsights.find((i) => i.href === "/products/umr-jupiter")!;
    expect(modelInsight).toBeDefined();
    expect(modelInsight.title).toContain("uMR Jupiter");
    expect(modelInsight.title).toContain("磁共振");

    const regInsight = ISSUE.homepageInsights.find((i) => i.href.startsWith("/statistics/STAT-REG-CLASS3-TREND"))!;
    expect(regInsight).toBeDefined();
    expect(regInsight.href).toBe("/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1");
    expect(regInsight.title).toContain("78.7%");

    // 5. 全对象文案核查：不含旧错数及百分号前多余空格
    const serializedIssue = JSON.stringify(ISSUE);
    expect(serializedIssue).not.toContain("2,814");
    expect(serializedIssue).not.toContain("71.2%");
    expect(serializedIssue).not.toContain("五省市");
    expect(serializedIssue).not.toContain("首次注册新增量");
    expect(serializedIssue).not.toMatch(/\d\s+%/);
  });

  it("ProductDetailPage（umr-jupiter）保留语义锚点、首屏直列 5 T 与审评第 4 页、默认折叠 UDI-DI 且严格分列采购与启用", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products/umr-jupiter"]}>
          <Routes>
            <Route path="/products/:slug" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 语义锚点保留
    expect(html).toContain('aria-labelledby="model-specs-heading"');
    expect(html).toContain('id="model-specs-heading"');
    expect(html).toContain('aria-labelledby="model-deals-heading"');
    expect(html).toContain('id="model-deals-heading"');
    expect(html).toContain('aria-labelledby="model-activations-heading"');
    expect(html).toContain('id="model-activations-heading"');

    // 顶部直接操作、写实产品配图与首屏直列核心事实
    expect(text).toContain("与 uMR 880 比较");
    expect(html).toContain('href="/products?compare=umr-jupiter,umr-880"');
    expect(text).toContain("5 T 超导磁体");
    expect(text).toContain("审评报告第 4 页");
    expect(html).toContain("1663555209371083806.pdf#page=4");
    expect(text).toContain("5.0 T 超导磁体系统");
    expect(html).toContain('data-testid="product-visual-umr-jupiter"');
    expect(html).toContain('src="/images/products/umr-jupiter-5t.png"');

    // 核验关键事实
    expect(text).toContain("CQZ2200057");
    expect(text).toContain("国械注准20223061141");
    expect(text).toContain("YY 9706.233-2021");

    // UDI-DI 包装层级默认折叠（无 open 属性）且使用真实国家药监局 UDI-DI 与官方直链
    const specsSection = html.match(/<section[^>]*aria-labelledby="model-specs-heading"[\s\S]*?<\/section>/);
    expect(specsSection).not.toBeNull();
    const detailsTag = specsSection![0].match(/<details\b[^>]*>/);
    expect(detailsTag).not.toBeNull();
    expect(detailsTag![0]).not.toMatch(/\bopen\b/);
    expect(specsSection![0]).toContain("UDI-DI");
    expect(specsSection![0]).toContain("06971576830336");
    expect(specsSection![0]).toContain("udi.nmpa.gov.cn/showDetailCX.html");
    expect(specsSection![0]).not.toContain("06971928370016");

    // uMR 880 渲染 3.0T 写实配图与真实 UDI-DI / 修正后的注册证号；无配图型号（图迈）不渲染 <img>
    const umr880Html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products/umr-880"]}>
          <Routes>
            <Route path="/products/:slug" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(umr880Html).toContain('src="/images/products/umr-880-3t.png"');
    expect(umr880Html).toContain("06971576830268");
    expect(umr880Html).toContain("国械注准20213060700");

    const toumaiHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products/toumai-mt-1000"]}>
          <Routes>
            <Route path="/products/:slug" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(toumaiHtml).not.toContain("<img");

    // 公开采购记录与实际应用严格分离
    const dealsSection = html.match(/<section[^>]*aria-labelledby="model-deals-heading"[\s\S]*?<\/section>/);
    const actSection = html.match(/<section[^>]*aria-labelledby="model-activations-heading"[\s\S]*?<\/section>/);
    expect(dealsSection).not.toBeNull();
    expect(actSection).not.toBeNull();
    expect(dealsSection![0]).toContain("西安交通大学第二附属医院");
    expect(dealsSection![0]).toContain("WXZB(2024)-016");
    expect(dealsSection![0]).toContain("4,980 万元");
    expect(dealsSection![0]).not.toContain("深圳市龙华区中心医院");
    expect(actSection![0]).toContain("深圳市龙华区中心医院");
    expect(actSection![0]).toContain("2024-08-10");
    expect(actSection![0]).not.toContain("WXZB(2024)-016");

    // 去除 01–06 编号、HS 缩写和内部 STAT 编码
    expect(html).not.toMatch(/<b[^>]*>0[1-6]<\/b>/);
    expect(text).not.toContain("STAT-");
    expect(text).not.toContain("HS 9018");
  });

  it("EnterpriseDetailPage（united-imaging）合并为 4 个无编号区块、单张嵌入图卡标签切换且无 01–08 导航/黄警示框/R&D", async () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 4 个无编号区块
    const sections = html.match(/<section\b/g) ?? [];
    expect(sections).toHaveLength(4);
    expect(text).toContain("基本信息与核心财务");
    expect(text).toContain("代表产品线与创新准入");
    expect(text).toContain("经营与研发");
    expect(text).toContain("财报原文与口径说明");

    // 核验事实与直链（含真实创新审批管线与 2 条磁共振 UDI-DI）
    expect(text).toContain("18.99%");
    expect(text).toContain("21.95%");
    expect(text).toContain("国械注准20223061141");
    expect(text).toContain("国械注准20213060700");
    expect(text).toContain("06971576830336");
    expect(text).toContain("06971576830268");
    expect(html).toContain('data-testid="enterprise-special-reviews"');
    expect(html).toContain('data-testid="enterprise-udi-items"');
    expect(text).toContain("CQZ2200057");
    expect(text).toContain("YY 9706.233-2021");
    expect(html).toContain("2025-annual-report.pdf#page=87");

    // 仅渲染 1 张嵌入统计图卡（禁止纵排两张大图），且 tablist / tabpanel ARIA 完整配对
    expect(html.match(/data-statistic-id="/g) ?? []).toHaveLength(1);
    expect(html).toContain('data-statistic-id="STAT-ENT-UIH-RD-RATIO"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-controls="panel-ent-finance"');
    expect(html).toContain('id="panel-ent-finance"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('aria-labelledby="tab-ent-rd"');
    expect(text).toContain("研发投入占比");
    expect(text).toContain("主营业务结构");

    // 去除 01–08 锚点条、大黄警示框、R&D 缩写与页面可见 STAT 编码
    expect(html).not.toContain("企业八模块目录导航");
    expect(html).not.toMatch(/<b[^>]*>0[1-8]<\/b>/);
    expect(text).not.toContain("统计边界警示");
    expect(text).not.toContain("R&D");
    expect(text).not.toContain("STAT-");
    expect(text).toContain("境外营业收入");
    expect(text).toContain("海关");

    // 交互验证：点击「主营业务结构」原地切换单张图卡为 STAT-ENT-UIH-SEGMENTS
    const { container } = installInteractiveDomStub();
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/enterprises/united-imaging"]}>
            <Routes>
              <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const getFigures = () => container.findAll((n) => n.tagName === "FIGURE" && n.getAttribute("data-statistic-id") !== null);
    expect(getFigures()).toHaveLength(1);
    expect(getFigures()[0]!.getAttribute("data-statistic-id")).toBe("STAT-ENT-UIH-RD-RATIO");

    const segmentTab = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAllText().includes("主营业务结构"),
    )[0];
    expect(segmentTab).toBeDefined();
    await act(async () => {
      segmentTab!.dispatchEvent({ type: "click", bubbles: true });
    });

    expect(getFigures()).toHaveLength(1);
    expect(getFigures()[0]!.getAttribute("data-statistic-id")).toBe("STAT-ENT-UIH-SEGMENTS");
    const tabPanel = container.findAll((n) => n.getAttribute("role") === "tabpanel")[0];
    expect(tabPanel?.getAttribute("aria-labelledby")).toBe("tab-ent-segments");

    await act(async () => {
      root.unmount();
    });
  });

  it("P2-3：EnterpriseDetailPage 支持全部旧 #mod-* 锚点，且 #mod-segments 自动激活「主营业务结构」图表标签", async () => {
    const qc = createTestQueryClient();
    const legacyModIds = [
      "mod-profile",
      "mod-operations",
      "mod-segments",
      "mod-rd",
      "mod-products",
      "mod-innovation",
      "mod-global",
      "mod-evidence",
    ] as const;

    // 1. 直接打开 /enterprises/united-imaging#mod-segments：自动激活「主营业务结构」标签并渲染 STAT-ENT-UIH-SEGMENTS
    const segmentsHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging#mod-segments"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(segmentsHtml).toMatch(/id="tab-ent-segments"[^>]*aria-selected="true"/);
    expect(segmentsHtml).toMatch(/id="tab-ent-rd"[^>]*aria-selected="false"/);
    expect(segmentsHtml).toContain('aria-labelledby="tab-ent-segments"');
    expect(segmentsHtml).toContain('data-statistic-id="STAT-ENT-UIH-SEGMENTS"');
    expect(segmentsHtml).toContain('id="fig-ent-uih-segments"');

    // 全部 8 个旧 #mod-* 锚点在合并后的 4 个区块内均有唯一 DOM 目标
    for (const anchorId of legacyModIds) {
      const matches = segmentsHtml.match(new RegExp(`id="${anchorId}"`, "g")) ?? [];
      expect(matches, `旧锚点 #${anchorId} 应存在且唯一`).toHaveLength(1);
    }

    // 2. #fig-ent-uih-segments 同样激活「主营业务结构」；#mod-rd 激活「研发投入占比」
    const figSegHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging#fig-ent-uih-segments"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(figSegHtml).toMatch(/id="tab-ent-segments"[^>]*aria-selected="true"/);
    expect(figSegHtml).toContain('data-statistic-id="STAT-ENT-UIH-SEGMENTS"');

    const rdHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging#mod-rd"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(rdHtml).toMatch(/id="tab-ent-rd"[^>]*aria-selected="true"/);
    expect(rdHtml).toContain('data-statistic-id="STAT-ENT-UIH-RD-RATIO"');

    // 3. 交互挂载验证：带 #mod-segments 挂载后自动触发目标元素 scrollIntoView
    const { container } = installInteractiveDomStub();
    const scrolledIds: string[] = [];
    const doc = globalThis.document as unknown as Record<string, unknown>;
    doc.getElementById = (id: string) => {
      const hit = container.findAll((n) => n.getAttribute("id") === id)[0] ?? null;
      if (hit) {
        (hit as unknown as { scrollIntoView?: () => void }).scrollIntoView = () => {
          scrolledIds.push(id);
        };
      }
      return hit;
    };

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/enterprises/united-imaging#mod-segments"]}>
            <Routes>
              <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const segTab = container.findAll((n) => n.getAttribute("id") === "tab-ent-segments")[0];
    expect(segTab?.getAttribute("aria-selected")).toBe("true");
    expect(scrolledIds).toContain("mod-segments");

    await act(async () => {
      root.unmount();
    });
  });

  it("TechnologiesPage 渲染临床场景图、路线对比表、默认折叠审评标准依据，移除 01–03 编号/红边框与重复型号卡", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/technologies"]}>
          <Routes>
            <Route path="/technologies" element={<TechnologiesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 配图与工作原理
    expect(html).toContain("<img");
    expect(html).toContain("scene-mri-clinical");
    expect(text).toContain("213 MHz");

    // 技术路线对比表与型号直链
    expect(html).toContain("<table");
    expect(html).toContain('href="/products/umr-jupiter"');
    expect(html).toContain('href="/products/umr-880"');

    // 默认折叠原文依据（无 open 属性）且包含核验事实
    const detailsTag = html.match(/<details\b[^>]*>/);
    expect(detailsTag).not.toBeNull();
    expect(detailsTag![0]).not.toMatch(/\bopen\b/);
    expect(text).toContain("CQZ2200057");
    expect(text).toContain("YY 9706.233-2021");
    expect(html).toContain('href="/regulation/registrations?tab=guideline&amp;q=磁共振"');
    expect(html).not.toContain("subkind=guideline");

    // 移除 01–03 编号、红边大块、重复型号卡与英文括号
    expect(html).not.toMatch(/<b[^>]*>0[1-3]<\/b>/);
    expect(html).not.toContain("border-brand-red");
    expect(text).not.toContain("5.0 T 超高场全身超导路线");
    expect(text).not.toContain("3.0 T 宽孔径超导对照路线");
    expect(text).not.toContain("(MRI)");

    // 筛选无匹配词时触发空态，不回退兜底展示 5T 磁共振
    const emptyHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/technologies?q=不存在的技术关键词xyz"]}>
          <Routes>
            <Route path="/technologies" element={<TechnologiesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const emptyText = stripTags(emptyHtml);
    expect(emptyText).toContain("未找到匹配当前检索词的技术路线");
    expect(emptyHtml).not.toContain("scene-mri-clinical");
  });

  it("ProductsPage 与 EnterprisesPage 默认前置轻量对比提示与代表实体快捷对比按钮，点击即展开对照面板", async () => {
    const qc = createTestQueryClient();
    const productsHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products"]}>
          <Routes>
            <Route path="/products" element={<ProductsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const productsText = stripTags(productsHtml);
    expect(productsText).toContain("对比 uMR Jupiter 与 uMR 880");
    expect(productsText).not.toContain("并排比较样板");

    const enterprisesHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises"]}>
          <Routes>
            <Route path="/enterprises" element={<EnterprisesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const enterprisesText = stripTags(enterprisesHtml);
    expect(enterprisesText).toContain("对比联影与迈瑞");
    expect(enterprisesText).not.toContain("加载 5 家影像龙头对标样本");

    // 交互核验：点击快捷对比按钮即刻打开对比面板
    const { container } = installInteractiveDomStub();
    const prodRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      prodRoot.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/products"]}>
            <Routes>
              <Route path="/products" element={<ProductsPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const quickProdBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAllText().includes("对比 uMR Jupiter 与 uMR 880"),
    )[0];
    expect(quickProdBtn).toBeDefined();
    await act(async () => {
      quickProdBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.findAll((n) => n.getAttribute("id") === "product-comparison-panel")).toHaveLength(1);
    await act(async () => {
      prodRoot.unmount();
    });

    const entRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      entRoot.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/enterprises"]}>
            <Routes>
              <Route path="/enterprises" element={<EnterprisesPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const quickEntBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAllText().includes("对比联影与迈瑞"),
    )[0];
    expect(quickEntBtn).toBeDefined();
    await act(async () => {
      quickEntBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.findAll((n) => n.getAttribute("id") === "enterprise-benchmark-panel")).toHaveLength(1);
    await act(async () => {
      entRoot.unmount();
    });
  });
});
