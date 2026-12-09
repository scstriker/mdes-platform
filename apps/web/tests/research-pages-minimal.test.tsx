import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { V2_SEED_CATALOG_RECORDS, type TradeOverviewPublished } from "@mdes/shared";
import { buildHeroSlides, buildHomepageInsights, ISSUE, SEED_REG_SUMMARY } from "../src/content/issue";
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
  it("OverviewPage 呈现去 AI Slop 三段式首页：7:5 真源轮播 + 六大指标簇联动实景橱窗 + 7:5 去混排研判与权威发布双栏", async () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/"]}>
          <OverviewPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 三段式结构（首屏轮播 + 六大指标簇联动监测 + 研判观点与权威发布）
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

    // 第 2 段：六大指标簇联动实景橱窗（零大字 KPI 卡片，默认选中六、进出口贸易）
    expect(html).toContain('aria-label="核心指标簇监测"');
    expect(html).toContain('aria-label="指标簇切换"');
    expect(html).not.toContain("numeral-lg");
    expect(text).toContain("一、注册准入");
    expect(text).toContain("二、产品");
    expect(text).toContain("三、企业机构");
    expect(text).toContain("四、政策监管");
    expect(text).toContain("五、知识产权");
    expect(text).toContain("六、进出口贸易");
    expect(html).toContain('id="home-cluster-tab-trade"');
    expect(html).toContain('id="home-cluster-panel-trade"');
    expect(html).toContain('href="/trade"');

    // 第 3 段：7:5 双栏（ITEI 研判 5 条严格指向第二层 /statistics/:id + 权威发布 4 篇深度报告与专题）
    expect(html).toContain('aria-label="研判观点与权威发布"');
    expect(text).toContain("ITEI 研判");
    expect(text).toContain("进入统计成果库");
    expect(html).toContain('href="/statistics"');
    expect(text).toContain("权威发布");
    expect(text).toContain("41 项");
    expect(text).toContain("34 家企业");
    expect(html).toContain('href="/statistics/STAT-TRD-MRI-HS8"');
    expect(html).toContain('href="/statistics/STAT-GROWTH-MEDTECH-YOY"');
    expect(html).toContain('href="/statistics/STAT-REG-CHANNELS-MATRIX"');
    expect(html).toContain('href="/statistics/STAT-PRD-5T-MRI-SPEC"');
    expect(html).toContain('href="/statistics/STAT-ENT-BENCHMARK-POOL"');
    expect(html).toContain('href="/reports/mdes-topic-5t-mri-clinical-chain"');
    expect(html).toContain('href="/reports/mdes-topic-equipment-renewal-policy"');
    expect(html).toContain('href="/reports/mdes-2026q2-customs-supply-chain-briefing"');

    // 禁用模拟数、创投黑话与旧错数核查
    expect(text).not.toContain("2,814");
    expect(text).not.toContain("2,402");
    expect(text).not.toContain("78.7%");
    expect(text).not.toContain("56 件");
    expect(text).not.toContain("312.6");
    expect(text).not.toContain("268.4");
    expect(text).not.toContain("苏粤京沪");
    expect(text).not.toContain("62.4%");
    expect(text).not.toContain("赛道");
    expect(text).not.toContain("穿透");
    expect(text).not.toContain("跃迁");
    expect(text).not.toContain("R&D");
    expect(text).not.toContain("STAT-");
    expect(html).not.toContain("ScopedSearchBar");

    // 交互验证：轮播切换 + 第 2 段六大指标簇切换（进出口 ↔ 注册准入 ↔ 正在建设）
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

    // 1. 点击第 2 枚缩略图切换至第 2 期零部件供应链报告（权威发布）
    const thumb2 = container.findAll(
      (n) =>
        n.tagName === "BUTTON" &&
        (n.getAttribute("aria-label") ?? "").includes("第 2 帧：第 2 期零部件供应链报告"),
    )[0];
    expect(thumb2).toBeDefined();
    await act(async () => {
      thumb2!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("中国医疗装备关键零部件进口集中度与供应链韧性评估");
    expect(thumb2!.getAttribute("aria-pressed")).toBe("true");
    // 封面已移除顶部期号行 kicker
    expect(container.getAllText()).not.toContain("ITEI · 2026 年第 3 期");

    // 2. 点击「下一帧」切至第 3 帧（5.0T 超导磁共振技术原理与全流程临床监测专题）
    const nextBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "下一帧",
    )[0];
    expect(nextBtn).toBeDefined();
    await act(async () => {
      nextBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("5.0T 超导磁共振技术原理与全流程临床监测专题");

    // 3. 点击「上一帧」回到第 2 帧
    const prevBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "上一帧",
    )[0];
    expect(prevBtn).toBeDefined();
    await act(async () => {
      prevBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("中国医疗装备关键零部件进口集中度与供应链韧性评估");

    // 4. 点击第 4 枚分页指示按钮切换至医疗设备更新政策专题
    const dot4 = container.findAll(
      (n) => n.tagName === "BUTTON" && (n.getAttribute("aria-label") ?? "").includes("切换到第 4 帧"),
    )[0];
    expect(dot4).toBeDefined();
    await act(async () => {
      dot4!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getHeading()).toContain("医疗卫生装备大规模设备更新与重点攻关任务政策专题");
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

    // 6. 第 2 段状态标签已极简化为「已上线 / 正在建设」，点击「一、注册准入」验证三行联动无框实拍图条
    const regTabBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("id") === "home-cluster-tab-registration",
    )[0];
    expect(regTabBtn).toBeDefined();
    expect(regTabBtn!.getAllText()).toContain("已上线");
    expect(regTabBtn!.getAllText()).not.toContain("三通道实采");
    const tradeTabBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("id") === "home-cluster-tab-trade",
    )[0];
    expect(tradeTabBtn!.getAllText()).toContain("已上线");
    expect(tradeTabBtn!.getAllText()).not.toContain("海关月度实采");

    await act(async () => {
      regTabBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(regTabBtn!.getAttribute("aria-selected")).toBe("true");
    const regPanelText = container.getAllText();
    expect(regPanelText).toContain("常规注册");
    expect(regPanelText).toContain("创新审批");
    expect(regPanelText).toContain("优先审批");
    expect(regPanelText).toContain("已批准上市 26 个");
    // 去掉「创新已获批 · 企业名」第二行副字，默认展示创新审批 3 款代表装备
    expect(regPanelText).not.toContain("创新已获批");
    expect(regPanelText).toContain("5.0T 全身临床超导磁共振成像系统");
    const innovImgs = container.findAll(
      (n) => n.tagName === "IMG" && (n.getAttribute("src") ?? "").startsWith("/images/products/innov-"),
    );
    expect(innovImgs).toHaveLength(3);

    // 6b. 点击顶部分段按钮「优先审批 3 个」，联动切换为优先审批 3 款大幅实拍图 + 名称
    const priorityRowBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAllText().includes("优先审批") && n.getAllText().includes("3"),
    )[0];
    expect(priorityRowBtn).toBeDefined();
    await act(async () => {
      priorityRowBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(priorityRowBtn!.getAttribute("aria-pressed")).toBe("true");
    const priImgs = container.findAll(
      (n) => n.tagName === "IMG" && (n.getAttribute("src") ?? "").startsWith("/images/products/pri-"),
    );
    expect(priImgs).toHaveLength(3);
    expect(container.getAllText()).toContain("经导管人工主动脉瓣膜系统");

    // 6c. 点击顶部分段按钮「常规注册 14 个」，联动切换为常规注册 3 款大幅实拍图 + 名称
    const regularRowBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAllText().includes("常规注册") && n.getAllText().includes("14"),
    )[0];
    expect(regularRowBtn).toBeDefined();
    await act(async () => {
      regularRowBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(regularRowBtn!.getAttribute("aria-pressed")).toBe("true");
    const regChannelImgs = container.findAll(
      (n) => n.tagName === "IMG" && (n.getAttribute("src") ?? "").startsWith("/images/products/reg-"),
    );
    expect(regChannelImgs).toHaveLength(3);
    expect(container.getAllText()).toContain("基因测序仪");

    // 7. 第 2 段点击「二、产品」展示诚实「正在建设」态（不造假数）
    const productTabBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("id") === "home-cluster-tab-product",
    )[0];
    expect(productTabBtn).toBeDefined();
    await act(async () => {
      productTabBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.getAllText()).toContain("二、产品 · 正在建设");

    await act(async () => {
      root.unmount();
    });
  });

  it("阶段 3 真源契约：buildHeroSlides 与 buildHomepageInsights 严格派生自真实海关快照、三通道 41 项样本与 V2 核验报告", () => {
    const q3Report = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q3-high-end-imaging-report",
    )!;
    const q2Report = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q2-customs-supply-chain-briefing",
    )!;

    // 1. 权威发布严格对齐 V2 种子 4 篇深度研究报告与专题且不含模拟 CR3 断言
    expect(ISSUE.homepageBriefings).toHaveLength(4);
    expect(ISSUE.homepageBriefings.map((b) => b.href)).toEqual([
      "/reports/mdes-topic-5t-mri-clinical-chain",
      `/reports/${q3Report.slug}`,
      "/reports/mdes-topic-equipment-renewal-policy",
      `/reports/${q2Report.slug}`,
    ]);
    const q3Briefing = ISSUE.homepageBriefings.find((b) => b.id === q3Report.id)!;
    const q2Briefing = ISSUE.homepageBriefings.find((b) => b.id === q2Report.id)!;
    expect(q3Briefing.title).toBe(q3Report.title);
    expect(q3Briefing.date).toBe(String(q3Report.detail.published_date));
    expect(q2Briefing.title).toBe(q2Report.title);
    expect(q2Briefing.date).toBe(String(q2Report.detail.published_date));
    expect(q2Briefing.takeaway).not.toContain("四大品类");

    // 2. 注入真实海关快照时，轮播第 4 帧与研判 1/2 严格同步 2 位小数不加千分位真值
    const liveTradeSnap = {
      status: "published",
      period: "2026-10",
      totals: {
        importUsd: 4_022_000_000,
        exportUsd: 6_464_000_000,
        totalUsd: 10_486_000_000,
        balanceUsd: 2_442_000_000,
        importYoyPct: -6.0,
        exportYoyPct: 23.2,
        totalYoyPct: 10.1,
      },
      annualTrend: [
        {
          period: "2022",
          year: 2022,
          coveredMonths: 12,
          importUsd: 52_053_930_331,
          exportUsd: 76_227_066_983,
          totalUsd: 128_280_997_314,
          balanceUsd: 24_173_136_652,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
          isPartial: false,
        },
        {
          period: "2025",
          year: 2025,
          coveredMonths: 12,
          importUsd: 50_594_594_096,
          exportUsd: 67_373_643_850,
          totalUsd: 117_968_237_946,
          balanceUsd: 16_779_049_754,
          importYoyPct: -1.8,
          exportYoyPct: 2.3,
          totalYoyPct: 0.5,
          isPartial: false,
        },
      ],
      categories: [
        {
          categoryId: "ivd",
          category: "体外诊断",
          order: 1,
          hs8Count: 18,
          hsRange: "3002-9027",
          importUsd: 1_200_000_000,
          exportUsd: 1_822_000_000,
          balanceUsd: 622_000_000,
          importYoyPct: null,
          exportYoyPct: null,
          importConcentration: { cr1: 30, cr3: 55, cr5: 70, hhi: 1200 },
          exportConcentration: { cr1: 20, cr3: 40, cr5: 55, hhi: 800 },
          topImportPartners: ["美国", "德国", "日本"],
          topExportPartners: ["美国", "德国", "荷兰"],
        },
      ],
    } as unknown as TradeOverviewPublished;

    const slides = buildHeroSlides();
    expect(slides).toHaveLength(4);
    expect(slides.every((s) => s.href.startsWith("/reports/"))).toBe(true);
    expect(slides[0]!.kind).toBe("report-q3");
    expect(slides[1]!.kind).toBe("report-q2");
    expect(slides[2]!.kind).toBe("topic-mri");
    expect(slides[2]!.posterLines).toHaveLength(2);
    expect(slides[3]!.kind).toBe("topic-policy");
    expect(slides[3]!.posterLines).toHaveLength(2);
    expect(slides[3]!.href).toBe("/reports/mdes-topic-equipment-renewal-policy");

    const insights = buildHomepageInsights(liveTradeSnap, SEED_REG_SUMMARY);
    expect(insights).toHaveLength(5);
    expect(insights.every((ins) => ins.href.startsWith("/statistics/"))).toBe(true);
    expect(insights[0]!.href).toBe("/statistics/STAT-TRD-OVERALL-ANNUAL");
    expect(insights[0]!.title).toContain("1179.68 亿美元");
    expect(insights[1]!.title).toContain("104.86 亿美元");
    expect(insights[1]!.title).toContain("体外诊断");
    expect(insights[2]!.title).toContain("41 项");

    // 3. 全对象零模拟数、零禁用量词与零百分号前空格
    const serialized = JSON.stringify({ slides, insights, briefings: ISSUE.homepageBriefings });
    expect(serialized).not.toContain("312.6");
    expect(serialized).not.toContain("268.4");
    expect(serialized).not.toContain("2,402");
    expect(serialized).not.toContain("56 件");
    expect(serialized).not.toContain("62.4%");
    expect(serialized).not.toContain("78.7%");
    expect(serialized).not.toContain("赛道");
    expect(serialized).not.toMatch(/\d\s+%/);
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
