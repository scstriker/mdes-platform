import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTopStructureRankingByFlow,
  type TradeOverviewEmpty,
  type TradeOverviewPublished,
  type TradeSameWindowTrend,
} from "@mdes/shared";
import { api, ApiError } from "../src/lib/api";
import { queryKeys } from "../src/lib/api/queries";
import type { ChartTheme } from "../src/lib/charts/theme";
import TradePage from "../src/pages/trade";
import {
  buildAnnualTrendOption,
  buildCategoryShareBarOption,
  buildSameWindowTrendOption,
  buildStructureRankingOption,
  filterAnnualTrendByYearRange,
  LiveTradeView,
} from "../src/pages/trade/live-trade-view";
import {
  buildFilteredTradeCsv,
  generateTradeReportHtmlFromSnapshot,
} from "../src/pages/trade/trade-report-export";

const MOCK_THEME: ChartTheme = {
  series: ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"],
  emphasis: "var(--chart-3)",
  brandNavy: "var(--brand-navy)",
  brandSky: "var(--brand-sky)",
  brandRed: "var(--brand-red)",
  infoBg: "var(--info-bg)",
  surfaceSunken: "var(--surface-sunken)",
  ink: "var(--ink)",
  muted: "var(--ink-muted)",
  border: "var(--border)",
  borderStrong: "var(--border-strong)",
  surface: "var(--surface-raised)",
  fontFamily: "sans-serif",
};

const SAMPLE_SAME_WINDOW: TradeSameWindowTrend = {
  months: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
  windowLabel: "1–10月",
  anchorYear: 2026,
  points: [
    {
      period: "2024-YTD-10",
      year: 2024,
      coveredMonths: 9,
      coveredWindowMonths: ["01", "03", "04", "05", "06", "07", "08", "09", "10"],
      missingMonths: ["02"],
      importUsd: 16_000_000,
      exportUsd: 70_000_000,
      totalUsd: 86_000_000,
      balanceUsd: 54_000_000,
      importYoyPct: null,
      exportYoyPct: null,
      totalYoyPct: null,
      isPartial: true,
    },
    {
      period: "2025-YTD-10",
      year: 2025,
      coveredMonths: 10,
      coveredWindowMonths: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
      missingMonths: [],
      importUsd: 17_800_000,
      exportUsd: 78_900_000,
      totalUsd: 96_700_000,
      balanceUsd: 61_100_000,
      importYoyPct: null,
      exportYoyPct: null,
      totalYoyPct: null,
      isPartial: false,
    },
    {
      period: "2026-YTD-10",
      year: 2026,
      coveredMonths: 10,
      coveredWindowMonths: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
      missingMonths: [],
      importUsd: 18_900_000,
      exportUsd: 84_000_000,
      totalUsd: 102_900_000,
      balanceUsd: 65_100_000,
      importYoyPct: 6.18,
      exportYoyPct: 6.46,
      totalYoyPct: 6.41,
      isPartial: false,
    },
  ],
};

const SAMPLE_G9_SNAP: TradeOverviewPublished = {
  status: "published",
  period: "2024",
  source: "china_customs",
  dictVersion: "202601",
  releaseId: "99999999-8888-7777-6666-555555555555",
  trendReleaseId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  trendAnchorPeriod: "2026-10",
  units: {
    amount: "USD",
    displayAmount: "100M_USD",
    share: "PCT",
    cr: "PCT",
    hhi: "0_10000",
  },
  availablePeriods: ["2022", "2023", "2024-01", "2024", "2025", "2026-YTD-10"],
  coverage: {
    months: [
      "2024-01", "2024-02", "2024-03", "2024-04", "2024-05", "2024-06",
      "2024-07", "2024-08", "2024-09", "2024-10", "2024-11", "2024-12",
    ],
    expectedMonths: 12,
    coveredMonths: 12,
    applicableHs8Count: 164,
    coveredHs8Count: 164,
    notApplicableHs8Count: 0,
  },
  sourceBatches: [],
  totals: {
    importUsd: 20_375_226,
    exportUsd: 89_723_246,
    totalUsd: 110_098_472,
    balanceUsd: 69_348_020,
    importYoyPct: 4.2,
    exportYoyPct: 1.06,
    totalYoyPct: 1.63,
  },
  groupingTotals: {
    product: { importUsd: 20_375_226, exportUsd: 89_723_246 },
    partner: { importUsd: 20_375_226, exportUsd: 89_723_246, count: 2 },
    regime: { importUsd: 20_375_226, exportUsd: 89_723_246, count: 1 },
    region: { importUsd: 20_375_226, exportUsd: 89_723_246, count: 2 },
  },
  concentration: {
    import: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
    export: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
  },
  trend: [
    {
      period: "2024-01",
      importUsd: 1_800_000,
      exportUsd: 7_200_000,
      balanceUsd: 5_400_000,
      importYoyPct: 3.5,
      exportYoyPct: 2.1,
      isPartial: false,
    },
  ],
  annualTrend: [
    { period: "2022", year: 2022, coveredMonths: 12, importUsd: 18_000_000, exportUsd: 80_000_000, totalUsd: 98_000_000, balanceUsd: 62_000_000, importYoyPct: null, exportYoyPct: null, totalYoyPct: null, isPartial: false },
    { period: "2023", year: 2023, coveredMonths: 12, importUsd: 19_553_125, exportUsd: 88_783_590, totalUsd: 108_336_715, balanceUsd: 69_230_465, importYoyPct: 8.63, exportYoyPct: 10.98, totalYoyPct: 10.55, isPartial: false },
    { period: "2024", year: 2024, coveredMonths: 12, importUsd: 20_375_226, exportUsd: 89_723_246, totalUsd: 110_098_472, balanceUsd: 69_348_020, importYoyPct: 4.2, exportYoyPct: 1.06, totalYoyPct: 1.63, isPartial: false },
    { period: "2025", year: 2025, coveredMonths: 12, importUsd: 21_500_000, exportUsd: 95_000_000, totalUsd: 116_500_000, balanceUsd: 73_500_000, importYoyPct: 5.52, exportYoyPct: 5.88, totalYoyPct: 5.81, isPartial: false },
    { period: "2026-YTD-10", year: 2026, coveredMonths: 10, importUsd: 18_900_000, exportUsd: 84_000_000, totalUsd: 102_900_000, balanceUsd: 65_100_000, importYoyPct: 6.1, exportYoyPct: 6.4, totalYoyPct: 6.3, isPartial: true },
  ],
  sameWindowTrend: SAMPLE_SAME_WINDOW,
  narrativeSummary: {
    headline: "2024 医疗器械进出口态势研判摘要",
    scaleParagraph: "2024 我国医疗器械进出口总额 1.1010 亿美元（同比增长 1.63%）。",
    multiYearParagraph: "跨年序列显示，2022—2025 年完整年度进出口总额累计区间增长 18.88%。",
    structureParagraph: "结构分布上，第一大品类为「医用诊断装备」；国内首位收发货人注册地为「上海市」。",
    concentrationAlert: "全行业进口伙伴 CR3 为 100.0%，处于高集中度区间。",
  },
  categories: [
    {
      categoryId: "cat-02",
      category: "低值医用耗材",
      order: 2,
      hs8Count: 15,
      hsRange: "901831 / 901832",
      importUsd: 5_000_000,
      exportUsd: 20_000_000,
      balanceUsd: 15_000_000,
      importYoyPct: 1.1,
      exportYoyPct: 2.2,
      importConcentration: { cr1: 40, cr3: 75, cr5: 90, hhi: 3100, partnerCount: 2 },
      exportConcentration: { cr1: 35, cr3: 70, cr5: 88, hhi: 2900, partnerCount: 2 },
      topImportPartners: ["美国", "德国"],
      topExportPartners: ["美国", "德国"],
    },
    {
      categoryId: "cat-01",
      category: "医用诊断装备",
      order: 1,
      hs8Count: 27,
      hsRange: "9018 / 9022",
      importUsd: 15_375_226,
      exportUsd: 69_723_246,
      balanceUsd: 54_348_020,
      importYoyPct: 4.2,
      exportYoyPct: 1.06,
      importConcentration: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
      exportConcentration: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
      topImportPartners: ["美国", "德国"],
      topExportPartners: ["美国", "德国"],
    },
  ],
  partners: [
    {
      partnerCode: "502",
      partnerName: "美国",
      importUsd: 12_225_135,
      exportUsd: 53_833_947,
      balanceUsd: 41_608_812,
      importSharePct: 60,
      exportSharePct: 60,
      topCategory: "医用诊断装备",
    },
  ],
  regimes: [
    {
      regimeCode: "0110",
      regimeName: "一般贸易",
      importUsd: 20_375_226,
      exportUsd: 89_723_246,
      importSharePct: 100,
      exportSharePct: 100,
    },
  ],
  regions: [
    {
      regionCode: "3100",
      regionName: "上海市",
      importUsd: 12_000_000,
      exportUsd: 50_000_000,
      importSharePct: 58.89,
      exportSharePct: 55.73,
    },
    {
      regionCode: "4403",
      regionName: "广东深圳",
      importUsd: 8_375_226,
      exportUsd: 39_723_246,
      importSharePct: 41.11,
      exportSharePct: 44.27,
    },
  ],
  hsItems: [
    {
      hs8: "90181100",
      hs6: "901811",
      itemName: "心电图记录仪",
      category: "医用诊断装备",
      importUsd: 20_375_226,
      exportUsd: 89_723_246,
      balanceUsd: 69_348_020,
      importYoyPct: 4.2,
      exportYoyPct: 1.06,
      importQty1: { value: 191_363_479, unit: "台" },
      importQty2: { value: 123_540, unit: "千克" },
      importQty1YoyPct: 25,
      exportQty1: { value: 167_167_363, unit: "台" },
      exportQty2: { value: 384_210, unit: "千克" },
      exportQty1YoyPct: 2.59,
      importConcentration: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
      exportConcentration: { cr1: 60, cr3: 100, cr5: 100, hhi: 5200, partnerCount: 2 },
      topImportPartners: ["美国", "德国"],
      topExportPartners: ["美国", "德国"],
    },
  ],
};

const EMPTY_TRADE_RESPONSE: TradeOverviewEmpty = {
  status: "empty",
  period: null,
  source: "china_customs",
  dictVersion: "202601",
  releaseId: null,
  units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
  availablePeriods: [],
  coverage: null,
  sourceBatches: [],
  totals: null,
  groupingTotals: null,
  concentration: null,
  trend: [],
  annualTrend: [],
  sameWindowTrend: null,
  narrativeSummary: null,
  categories: [],
  partners: [],
  regimes: [],
  regions: [],
  hsItems: [],
};

function installMinimalDom() {
  class StubElement {
    nodeType = 1;
    tagName: string;
    namespaceURI = "http://www.w3.org/1999/xhtml";
    children: StubElement[] = [];
    parentNode: StubElement | null = null;
    ownerDocument: unknown;
    textContent = "";
    style: Record<string, unknown> = {};
    attrs = new Map<string, string>();
    listeners = new Map<string, Array<(e: unknown) => void>>();
    open = false;

    constructor(tagName: string, ownerDocument: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
    }
    get nodeName() {
      return this.tagName;
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    appendChild(child: StubElement) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child: StubElement) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }
    insertBefore(child: StubElement, ref: StubElement | null) {
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }
    setAttribute(k: string, v: string) {
      this.attrs.set(k, String(v));
    }
    setAttributeNS(_ns: string | null, k: string, v: string) {
      this.attrs.set(k, String(v));
    }
    getAttribute(k: string) {
      return this.attrs.get(k) ?? null;
    }
    removeAttribute(k: string) {
      this.attrs.delete(k);
    }
    removeAttributeNS(_ns: string | null, k: string) {
      this.attrs.delete(k);
    }
    addEventListener(type: string, fn: (e: unknown) => void) {
      const arr = this.listeners.get(type) ?? [];
      arr.push(fn);
      this.listeners.set(type, arr);
    }
    removeEventListener(type: string, fn: (e: unknown) => void) {
      const arr = this.listeners.get(type) ?? [];
      this.listeners.set(type, arr.filter((f) => f !== fn));
    }
    dispatchEvent(evt: { type: string; bubbles?: boolean; target?: unknown }) {
      let cur: StubElement | null = this;
      const e = { ...evt, target: evt.target ?? this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
      while (cur) {
        const fns = cur.listeners.get(evt.type) ?? [];
        for (const fn of fns) fn(e);
        if (!evt.bubbles) break;
        cur = cur.parentNode;
      }
      return true;
    }
    contains(other: StubElement | null): boolean {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    findAll(pred: (el: StubElement) => boolean): StubElement[] {
      const out: StubElement[] = [];
      if (pred(this)) out.push(this);
      for (const c of this.children) {
        out.push(...c.findAll(pred));
      }
      return out;
    }
    getAllText(): string {
      if (this.nodeType === 3) return this.textContent;
      return this.children.map((c) => c.getAllText()).join("");
    }
  }

  class StubIFrame extends StubElement {}

  const doc = {
    nodeType: 9,
    documentElement: null as unknown as StubElement,
    body: null as unknown as StubElement,
    activeElement: null as unknown as StubElement,
    defaultView: null as unknown,
    createElement(tag: string) {
      return new StubElement(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new StubElement(tag, doc);
    },
    createTextNode(text: string) {
      const n = new StubElement("#text", doc);
      n.nodeType = 3;
      n.textContent = text;
      return n;
    },
    createComment() {
      const n = new StubElement("#comment", doc);
      n.nodeType = 8;
      return n;
    },
    getElementById(id: string) {
      return doc.body.findAll((el) => el.getAttribute("id") === id)[0] ?? null;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = new StubElement("HTML", doc);
  doc.body = new StubElement("BODY", doc);
  doc.activeElement = doc.body;
  doc.documentElement.appendChild(doc.body);
  const container = new StubElement("DIV", doc);
  doc.body.appendChild(container);

  const win = {
    document: doc,
    HTMLElement: StubElement,
    HTMLIFrameElement: StubIFrame,
    HTMLDetailsElement: StubElement,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = win;

  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", StubElement);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("HTMLDetailsElement", StubElement);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  return { container };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Batch 3 / ADR-008：/trade 贸易研究工作台、单快照不变量、三模式趋势、六态隔离与离屏报告导出", () => {
  it("图 2 改用 11 大类降序横向条形图，图 1 完整自然年脱离非完整当年且历年同期支持空心断连与缺月提示", () => {
    // 1. 11 大类降序横向条形图（取代饼图）
    const shareBarOpt = buildCategoryShareBarOption(
      MOCK_THEME,
      SAMPLE_G9_SNAP.categories,
      "import",
      SAMPLE_G9_SNAP.totals.importUsd,
    );
    expect(Array.isArray(shareBarOpt.series)).toBe(true);
    const firstSeries = (shareBarOpt.series as Array<{ type?: string }>)[0];
    expect(firstSeries?.type).toBe("bar");
    expect((shareBarOpt.yAxis as { data: string[] }).data).toEqual(["医用诊断装备", "低值医用耗材"]);

    // 2. 完整自然年折线仅连 isPartial === false 点，2026-YTD-10 脱离折线
    const annualOpt = buildAnnualTrendOption(MOCK_THEME, SAMPLE_G9_SNAP.annualTrend);
    expect((annualOpt.xAxis as { data: string[] }).data).toEqual(["2022", "2023", "2024", "2025"]);
    expect((annualOpt.xAxis as { data: string[] }).data).not.toContain("2026-YTD-10");

    // 3. 历年同期：缺月点在折线中置 null 断连，并单独生成空心圆点与缺月悬停提示
    const swOpt = buildSameWindowTrendOption(MOCK_THEME, SAMPLE_SAME_WINDOW);
    const swSeries = swOpt.series as Array<{
      type?: string;
      connectNulls?: boolean;
      symbol?: string;
      data?: Array<number | null>;
    }>;
    const lineExport = swSeries.find((s) => s.type === "line");
    const scatterExport = swSeries.find((s) => s.type === "scatter");
    expect(lineExport?.connectNulls).toBe(false);
    expect(lineExport?.data?.[0]).toBeNull();
    expect(lineExport?.data?.[1]).toBeTypeOf("number");
    expect(scatterExport?.symbol).toBe("emptyCircle");
    expect(scatterExport?.data?.[0]).toBeTypeOf("number");
    expect(scatterExport?.data?.[1]).toBeNull();

    const tooltipFormatter = (swOpt.tooltip as { formatter?: (p: unknown) => string })?.formatter;
    expect(tooltipFormatter).toBeTypeOf("function");
    const missingTooltip = tooltipFormatter!([
      { dataIndex: 0, seriesName: "出口额(亿美元)", value: 0.7, marker: "•" },
    ]);
    expect(missingTooltip).toContain("缺 2024-02");

    // 4. 结构排名与年份过滤保持正确
    const regionOpt = buildStructureRankingOption(MOCK_THEME, SAMPLE_G9_SNAP, "regions", "export");
    expect(JSON.stringify(regionOpt)).toContain("上海市");
    const filtered = filterAnnualTrendByYearRange(SAMPLE_G9_SNAP.annualTrend, 2023, 2025);
    expect(filtered.map((p) => p.period)).toEqual(["2023", "2024", "2025"]);
  });

  it("单快照硬不变量、跨阈值 KPI 精度（56.64/48.22/104.86/+8.4231）、新阅读顺序与默认折叠溯源区", () => {
    const crossThresholdSnap: TradeOverviewPublished = {
      ...SAMPLE_G9_SNAP,
      totals: {
        importUsd: 4_821_845_000,
        exportUsd: 5_664_155_000,
        totalUsd: 10_486_000_000,
        balanceUsd: 842_310_000,
        importYoyPct: 3.1,
        exportYoyPct: 6.8,
        totalYoyPct: 5.0,
      },
    };

    // 校验单快照数学硬不变量
    const maxHsImp = Math.max(...crossThresholdSnap.hsItems.map((h) => h.importUsd));
    const maxHsExp = Math.max(...crossThresholdSnap.hsItems.map((h) => h.exportUsd));
    expect(maxHsImp).toBeLessThanOrEqual(crossThresholdSnap.totals.importUsd);
    expect(maxHsExp).toBeLessThanOrEqual(crossThresholdSnap.totals.exportUsd);
    expect(crossThresholdSnap.totals.totalUsd).toBe(
      crossThresholdSnap.totals.importUsd + crossThresholdSnap.totals.exportUsd,
    );
    expect(crossThresholdSnap.totals.balanceUsd).toBe(
      crossThresholdSnap.totals.exportUsd - crossThresholdSnap.totals.importUsd,
    );

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/trade?period=2024"]}>
        <LiveTradeView snap={crossThresholdSnap} isLockedRelease />
      </MemoryRouter>,
    );

    // 跨阈值 KPI 精度与历史锁定版本标签
    expect(html).toContain("104.86");
    expect(html).toContain("56.64");
    expect(html).toContain("48.22");
    expect(html).toContain("+8.4231");
    expect(html).toContain("历史锁定版本");
    expect(html).toContain('data-testid="btn-trade-export-menu"');
    // 390px 窄屏响应：核心观察与页内锚点小屏上下堆叠，宽屏同行并排
    expect(html).toContain("flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between");

    // 阅读顺序：查询台 (#trade-query) → 四维图表 (#trade-figures) → 态势研判 (#trade-analysis) → 折叠溯源 (#trade-source)
    const idxQuery = html.indexOf('id="trade-query"');
    const idxFigures = html.indexOf('id="trade-figures"');
    const idxAnalysis = html.indexOf('id="trade-analysis"');
    const idxSource = html.indexOf('id="trade-source"');
    expect(idxQuery).toBeGreaterThan(-1);
    expect(idxFigures).toBeGreaterThan(idxQuery);
    expect(idxAnalysis).toBeGreaterThan(idxFigures);
    expect(idxSource).toBeGreaterThan(idxAnalysis);

    // 默认激活 hs 8 位海关税号页签，图表含 #fig-trade-category-share（已移除 donut）
    expect(html).toContain('id="trade-dir-tab-hs"');
    expect(html).toContain('id="trade-dir-panel-hs"');
    expect(html).toContain('id="fig-trade-trend"');
    expect(html).toContain('id="fig-trade-category-share"');
    expect(html).not.toContain('id="fig-trade-category-donut"');
    expect(html).toContain('id="fig-trade-structure-ranking"');
    expect(html).toContain('id="fig-trade-concentration"');

    // 三模式趋势按钮与非完整当年独立信息条
    expect(html).toContain("完整自然年");
    expect(html).toContain("历年同期（1–10月）");
    expect(html).toContain("期内月度");
    expect(html).toContain('data-testid="trade-partial-year-strip"');
    expect(html).toContain("2026-YTD-10");

    // 溯源区默认折叠且承载 releaseId / trendReleaseId / trendAnchorPeriod
    expect(html).toMatch(/<details id="trade-source"[^>]*>/);
    expect(html).not.toMatch(/<details id="trade-source"[^>]*\bopen(?:=""|\b)/);
    expect(html).toContain(SAMPLE_G9_SNAP.releaseId);
    expect(html).toContain(SAMPLE_G9_SNAP.trendReleaseId!);
    expect(html).toContain(SAMPLE_G9_SNAP.trendAnchorPeriod!);

    // 搜索关键词期间四维图表保持挂载不卸载
    const filteredHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/trade?period=2024&q=90181100"]}>
        <LiveTradeView snap={SAMPLE_G9_SNAP} />
      </MemoryRouter>,
    );
    expect(filteredHtml).toContain('id="fig-trade-trend"');
    expect(filteredHtml).toContain('id="fig-trade-category-share"');
    expect(filteredHtml).toContain("90181100");
    expect(filteredHtml).toContain("+25.0%");
  });

  it("旧快照缺 sameWindowTrend 或不足 2 点时自动隐藏「历年同期」；锁版空 hsItems 诚实提示绝不借静态基准填充", () => {
    const legacySnap: TradeOverviewPublished = {
      ...SAMPLE_G9_SNAP,
      sameWindowTrend: null,
      hsItems: [],
    };
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/trade?period=2024"]}>
        <LiveTradeView snap={legacySnap} isLockedRelease />
      </MemoryRouter>,
    );
    expect(html).not.toContain("历年同期");
    expect(html).toContain("完整自然年");
    expect(html).toContain("期内月度");
    expect(html).toContain("绝不混入静态基准数据");
    expect(html).not.toContain("9022.3000");
    expect(html).not.toContain("CT 球管");
  });

  it("单月所选 snap.trend 文案准确区分 M > 1 逐月走势（含缺月注）与 M === 1 单月读数", () => {
    const ytdMaySnap: TradeOverviewPublished = {
      ...SAMPLE_G9_SNAP,
      period: "2024-05",
      annualTrend: [],
      sameWindowTrend: null,
      trend: [
        { period: "2024-01", importUsd: 1_000_000, exportUsd: 2_000_000, balanceUsd: 1_000_000, importYoyPct: null, exportYoyPct: null, isPartial: false },
        { period: "2024-02", importUsd: 1_100_000, exportUsd: 2_100_000, balanceUsd: 1_000_000, importYoyPct: null, exportYoyPct: null, isPartial: false },
        { period: "2024-04", importUsd: 1_300_000, exportUsd: 2_300_000, balanceUsd: 1_000_000, importYoyPct: null, exportYoyPct: null, isPartial: false },
        { period: "2024-05", importUsd: 1_400_000, exportUsd: 2_400_000, balanceUsd: 1_000_000, importYoyPct: null, exportYoyPct: null, isPartial: false },
      ],
    };
    const mayHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/trade?period=2024-05"]}>
        <LiveTradeView snap={ytdMaySnap} />
      </MemoryRouter>,
    );
    expect(mayHtml).toContain("2024 年 1–5 月逐月走势");
    expect(mayHtml).toContain("缺 2024-03");

    const janSnap: TradeOverviewPublished = {
      ...SAMPLE_G9_SNAP,
      period: "2024-01",
      annualTrend: [],
      sameWindowTrend: null,
      trend: [
        { period: "2024-01", importUsd: 1_800_000, exportUsd: 7_200_000, balanceUsd: 5_400_000, importYoyPct: null, exportYoyPct: null, isPartial: false },
      ],
    };
    const janHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/trade?period=2024-01"]}>
        <LiveTradeView snap={janSnap} />
      </MemoryRouter>,
    );
    expect(janHtml).toContain("2024 年 1 月单月读数");
  });

  it("分页前全量筛选明细 CSV（buildFilteredTradeCsv）导出超过每页 12 条的全部命中，仅第 0 字节含唯一 UTF-8 BOM 并附 # 溯源首部", () => {
    const manyHsItems = Array.from({ length: 15 }, (_, idx) => ({
      ...SAMPLE_G9_SNAP.hsItems[0]!,
      hs8: `9018${String(1000 + idx)}`,
      itemName: `监护设备-${idx + 1}`,
      importUsd: (idx + 1) * 1_000_000,
      exportUsd: (idx + 1) * 2_000_000,
    }));
    const csv = buildFilteredTradeCsv(
      SAMPLE_G9_SNAP,
      { tab: "hs", rows: manyHsItems },
      { query: "监护", flow: "import" },
    );

    // 第 0 字节为唯一 UTF-8 BOM
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.slice(1).includes("\uFEFF")).toBe(false);

    // 首部 # 溯源注释与全量 15 条记录（不因 12 条分页截断）
    expect(csv).toContain("# 统计期间=2024");
    expect(csv).toContain("# 页签=8 位海关税号明细");
    expect(csv).toContain("# 筛选词=监护");
    expect(csv).toContain("# 字典版本=202601");
    expect(csv).toContain(`# 发布版本=${SAMPLE_G9_SNAP.releaseId}`);
    expect(csv).toContain("监护设备-1");
    expect(csv).toContain("监护设备-15");
    expect(csv).toContain("15000000");
  });

  it("贸易页六态隔离（加载骨架/已发布锁版/空库基准+离线演示/404可用期间三子态与参数保留/请求失败重试）", async () => {
    // 1. 加载态：严禁闪现静态基准数字
    const loadingQc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const loadingHtml = renderToStaticMarkup(
      <QueryClientProvider client={loadingQc}>
        <MemoryRouter initialEntries={["/trade"]}>
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(loadingHtml).toContain('data-testid="trade-loading-skeleton"');
    expect(loadingHtml).toContain('aria-busy="true"');
    expect(loadingHtml).not.toContain('data-testid="trade-empty-status"');
    expect(loadingHtml).not.toContain("9022.3000");
    loadingQc.clear();

    // 2. 已发布锁版态：读取 URL releaseId 与 dictVersion 键并展示「历史锁定版本」
    const pubQc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    pubQc.setQueryData(
      queryKeys.tradeOverview("2024", "202601", SAMPLE_G9_SNAP.releaseId),
      SAMPLE_G9_SNAP,
    );
    const pubHtml = renderToStaticMarkup(
      <QueryClientProvider client={pubQc}>
        <MemoryRouter
          initialEntries={[`/trade?period=2024&dictVersion=202601&releaseId=${SAMPLE_G9_SNAP.releaseId}`]}
        >
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(pubHtml).toContain("历史锁定版本");
    expect(pubHtml).toContain('data-testid="trade-release-meta"');
    pubQc.clear();

    // 3. 明确空库态 + 离线演示态
    const emptyQc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    emptyQc.setQueryData(queryKeys.tradeOverview("", "", ""), EMPTY_TRADE_RESPONSE);
    const emptyHtml = renderToStaticMarkup(
      <QueryClientProvider client={emptyQc}>
        <MemoryRouter initialEntries={["/trade"]}>
          <TradePage demoModeOverride={false} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(emptyHtml).toContain('data-testid="trade-empty-status"');
    expect(emptyHtml).toContain("不可正式引用");
    expect(emptyHtml).not.toContain('data-testid="trade-demo-banner"');

    const demoHtml = renderToStaticMarkup(
      <QueryClientProvider client={emptyQc}>
        <MemoryRouter initialEntries={["/trade"]}>
          <TradePage demoModeOverride />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(demoHtml).toContain('data-testid="trade-demo-banner"');
    expect(demoHtml).toContain('data-testid="trade-empty-status"');
    emptyQc.clear();

    // 4. 指定期间 404 的三子态（useTradePeriods 加载中 / 请求失败含重试 / 确认空数组）
    const make404Qc = async () => {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
      await qc
        .fetchQuery({
          queryKey: queryKeys.tradeOverview("2024", "", ""),
          queryFn: async () => {
            throw new ApiError({ status: 404, code: "NOT_FOUND" });
          },
          retry: false,
        })
        .catch(() => undefined);
      return qc;
    };

    // 4a. periods 加载中
    const qc404Loading = await make404Qc();
    const html404Loading = renderToStaticMarkup(
      <QueryClientProvider client={qc404Loading}>
        <MemoryRouter initialEntries={["/trade?period=2024&q=90181100&tab=hs&flow=export"]}>
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html404Loading).toContain('data-testid="trade-unpublished-period"');
    expect(html404Loading).toContain('data-testid="trade-periods-loading"');
    expect(html404Loading).not.toContain("当前库中尚无任何已发布期间");
    qc404Loading.clear();

    // 4b. periods 请求失败
    const qc404Err = await make404Qc();
    await qc404Err
      .fetchQuery({
        queryKey: queryKeys.tradePeriods(""),
        queryFn: async () => {
          throw new ApiError({ status: 500, code: "INTERNAL_ERROR" });
        },
        retry: false,
      })
      .catch(() => undefined);
    const html404Err = renderToStaticMarkup(
      <QueryClientProvider client={qc404Err}>
        <MemoryRouter initialEntries={["/trade?period=2024"]}>
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html404Err).toContain('data-testid="trade-periods-error"');
    expect(html404Err).toContain("重试加载可用期间");
    expect(html404Err).not.toContain("当前库中尚无任何已发布期间");
    qc404Err.clear();

    // 4c. periods 确认空数组
    const qc404Empty = await make404Qc();
    qc404Empty.setQueryData(queryKeys.tradePeriods(""), {
      dictVersion: "202601",
      releaseId: null,
      publishedMonths: [],
      availablePeriods: [],
    });
    const html404Empty = renderToStaticMarkup(
      <QueryClientProvider client={qc404Empty}>
        <MemoryRouter initialEntries={["/trade?period=2024"]}>
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html404Empty).toContain('data-testid="trade-periods-empty"');
    expect(html404Empty).toContain("当前库中尚无任何已发布期间");
    qc404Empty.clear();

    // 4d. 404 点击可用期间保留 q / tab / flow 并清除失效 releaseId
    const { container } = installMinimalDom();
    let lastLoc = "";
    function LocSpy() {
      const loc = useLocation();
      lastLoc = `${loc.pathname}${loc.search}`;
      return null;
    }
    vi.spyOn(api, "tradeOverview").mockImplementation(async (params) => {
      if (params?.period === "2024") {
        throw new ApiError({ status: 404, code: "NOT_FOUND" });
      }
      return SAMPLE_G9_SNAP;
    });
    vi.spyOn(api, "tradePeriods").mockResolvedValue({
      dictVersion: "202601",
      releaseId: SAMPLE_G9_SNAP.releaseId,
      publishedMonths: ["2024-01"],
      availablePeriods: ["2024-01"],
    });
    const qcClick = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const root = createRoot(container as unknown as HTMLElement);
    try {
      await act(async () => {
        root.render(
          createElement(
            QueryClientProvider,
            { client: qcClick },
            createElement(
              MemoryRouter,
              { initialEntries: ["/trade?period=2024&releaseId=dead-rel&q=90181100&tab=hs&flow=export"] },
              createElement(LocSpy),
              createElement(
                Routes,
                null,
                createElement(Route, { path: "/trade", element: createElement(TradePage) }),
              ),
            ),
          ),
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
      const btn202401 = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("查看 2024-01"),
      )[0];
      expect(btn202401).toBeDefined();
      await act(async () => {
        btn202401!.dispatchEvent({ type: "click", bubbles: true });
      });
      expect(lastLoc).toContain("period=2024-01");
      expect(lastLoc).toContain("q=90181100");
      expect(lastLoc).toContain("tab=hs");
      expect(lastLoc).toContain("flow=export");
      expect(lastLoc).not.toContain("releaseId=dead-rel");
    } finally {
      await qcClick.cancelQueries();
      await act(async () => {
        root.unmount();
      });
      qcClick.clear();
      // 在 window 仍存续时排空 TanStack Query notifyManager 的 setTimeout(..., 0) 队列，
      // 防止 afterEach 执行 vi.unstubAllGlobals() 后 Timeout._onTimeout 抛出 window is not defined
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }

    // 5. 请求失败态（非 404）展示 QueryError，不闪现静态基准
    const qc500 = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
    await qc500
      .fetchQuery({
        queryKey: queryKeys.tradeOverview("", "", ""),
        queryFn: async () => {
          throw new ApiError({ status: 500, code: "INTERNAL_ERROR" });
        },
        retry: false,
      })
      .catch(() => undefined);
    const html500 = renderToStaticMarkup(
      <QueryClientProvider client={qc500}>
        <MemoryRouter initialEntries={["/trade"]}>
          <TradePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html500).toContain("重试");
    expect(html500).not.toContain('data-testid="trade-empty-status"');
    expect(html500).not.toContain("9022.3000");
    qc500.clear();
  });

  it("[P2-8] 无 DOM / 未滚动懒加载图表时，仍可直接基于快照离屏生成含全部 4 张 SVG（含第 2 张横条图）及双版本中文溯源的 A4 报告", async () => {
    const html = await generateTradeReportHtmlFromSnapshot(SAMPLE_G9_SNAP, {
      flow: "import",
      rankingDimension: "partners",
      trendMode: "annual",
      startYear: 2022,
      endYear: 2025,
      theme: MOCK_THEME,
    });

    const svgMatches = html.match(/<svg\b/g) ?? [];
    expect(svgMatches).toHaveLength(4);
    expect(html).toContain("图 1 · 跨年/月度进出口规模走势");
    expect(html).toContain("图 2 · 11大类医疗器械进口构成结构");
    expect(html).toContain("图 3 · 前十大贸易伙伴（进口侧）");
    expect(html).toContain("图 4 · 一级类别进口来源 CR3 集中度");
    // 双版本中文溯源
    expect(html).toContain(SAMPLE_G9_SNAP.releaseId);
    expect(html).toContain(`跨年趋势版本：${SAMPLE_G9_SNAP.trendReleaseId}`);
    expect(html).toContain(`趋势锚点期间：${SAMPLE_G9_SNAP.trendAnchorPeriod}`);
    expect(html).not.toContain("releaseId");
    expect(html).not.toContain("dictVersion=");
  }, 20_000);

  it("[P2-9] 单边排名与双边排名不同时，图 3、配套表格与 A4 导出共用按当前流向排序的 Top 10", async () => {
    const exportOnlyPartners = Array.from({ length: 10 }, (_, idx) => ({
      partnerCode: `E${String(idx + 1).padStart(2, "0")}`,
      partnerName: `出口国${idx + 1}`,
      importUsd: 0,
      exportUsd: (20 - idx) * 10_000_000,
      balanceUsd: (20 - idx) * 10_000_000,
      importSharePct: 0,
      exportSharePct: 10,
      topCategory: "医用诊断装备",
    }));
    const importOnlyPartners = [
      {
        partnerCode: "I01",
        partnerName: "头号进口国甲",
        importUsd: 80_000_000,
        exportUsd: 0,
        balanceUsd: -80_000_000,
        importSharePct: 80,
        exportSharePct: 0,
        topCategory: "医用诊断装备",
      },
      {
        partnerCode: "I02",
        partnerName: "次席进口国乙",
        importUsd: 20_000_000,
        exportUsd: 0,
        balanceUsd: -20_000_000,
        importSharePct: 20,
        exportSharePct: 0,
        topCategory: "医用诊断装备",
      },
    ];
    const asymSnap: TradeOverviewPublished = {
      ...SAMPLE_G9_SNAP,
      partners: [...exportOnlyPartners, ...importOnlyPartners],
    };

    const impTop = getTopStructureRankingByFlow(asymSnap, "partners", "import", 10);
    expect(impTop.map((x) => x.name)).toEqual(["头号进口国甲", "次席进口国乙"]);

    const impChartOpt = buildStructureRankingOption(MOCK_THEME, asymSnap, "partners", "import");
    expect((impChartOpt.yAxis as { data: string[] }).data).toEqual(["头号进口国甲", "次席进口国乙"]);

    const impReportHtml = await generateTradeReportHtmlFromSnapshot(asymSnap, {
      flow: "import",
      rankingDimension: "partners",
      theme: MOCK_THEME,
    });
    expect(impReportHtml).toContain("头号进口国甲 (I01)");
    expect(impReportHtml).toContain("次席进口国乙 (I02)");
    expect(impReportHtml).not.toContain("出口国1 (E01)");

    const expTop = getTopStructureRankingByFlow(asymSnap, "partners", "export", 10);
    expect(expTop).toHaveLength(10);
    expect(expTop[0].name).toBe("出口国1");
    expect(expTop.some((x) => x.code === "I01")).toBe(false);

    const expChartOpt = buildStructureRankingOption(MOCK_THEME, asymSnap, "partners", "export");
    expect((expChartOpt.yAxis as { data: string[] }).data[0]).toBe("出口国1");

    const expReportHtml = await generateTradeReportHtmlFromSnapshot(asymSnap, {
      flow: "export",
      rankingDimension: "partners",
      theme: MOCK_THEME,
    });
    expect(expReportHtml).toContain("出口国1 (E01)");
    expect(expReportHtml).not.toContain("头号进口国甲 (I01)");
  }, 20_000);
});
