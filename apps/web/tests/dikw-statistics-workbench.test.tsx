import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildEnterprisePoolOutput,
  buildMriSpecificationOutput,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
  STATISTIC_OUTPUT_FORM_LABEL,
  toStatisticListItem,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_STATISTICS,
  type Statistic,
  type StatisticCitedByReport,
  type StatisticDetailResponse,
  type StatisticListPage,
  type StatisticVersionsResponse,
} from "@mdes/shared";
import { demoFetch } from "../src/demo/demo-api";
import { queryKeys } from "../src/lib/api/queries";
import StatisticDetailPage from "../src/pages/statistic-detail";
import StatisticsIndexPage from "../src/pages/statistics";
import { EnterpriseTop10Map } from "../src/pages/statistics/enterprise-top10-map";
import { StatisticHoverPreviewCard } from "../src/pages/statistics/hover-preview-card";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function buildDetailQueryClient(
  stat: Statistic,
  opts: {
    isRetired?: boolean;
    citedByReports?: StatisticCitedByReport[];
    related?: Statistic[];
  } = {},
): QueryClient {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } },
  });
  const detail: StatisticDetailResponse = {
    statistic: stat,
    latest_version: stat.version,
    is_historical_version: false,
    is_retired_archive: opts.isRetired ?? false,
    related: (opts.related ?? V2_SEED_STATISTICS.filter((s) => s.statistic_id !== stat.statistic_id).slice(0, 3)).map(
      (s) => toStatisticListItem(s, s.version),
    ),
    cited_by_reports: opts.citedByReports ?? [],
  };
  const versions: StatisticVersionsResponse = {
    statistic_id: stat.statistic_id,
    latest_version: stat.version,
    items: [
      {
        version: stat.version,
        content_hash: stat.content_hash,
        published_at: stat.published_at,
      },
    ],
  };

  qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, undefined), detail);
  qc.setQueryData(queryKeys.statisticVersions(stat.statistic_id), versions);
  return qc;
}

function renderDetail(
  stat: Statistic,
  opts: {
    isRetired?: boolean;
    citedByReports?: StatisticCitedByReport[];
    related?: Statistic[];
  } = {},
): string {
  const qc = buildDetailQueryClient(stat, opts);

  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <NuqsTestingAdapter searchParams="">
        <MemoryRouter initialEntries={[`/statistics/${stat.statistic_id}`]}>
          <Routes>
            <Route path="/statistics/:id" element={<StatisticDetailPage />} />
          </Routes>
        </MemoryRouter>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}

/** 轻量交互 DOM 桩，用于验证 Disclosure 导出菜单、仅看差异项筛选及企业名录视图切换 */
function installInteractiveDomStub() {
  const docListeners = new Map<string, Set<(e: unknown) => void>>();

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
    captureListeners = new Map<string, Set<(e: unknown) => void>>();
    textContent = "";
    checked = false;
    disabled = false;
    type = "";

    get value(): string {
      return this.attributes.get("value") ?? "";
    }
    set value(v: string) {
      this.attributes.set("value", String(v));
    }

    constructor(tagName: string, ownerDoc: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDoc;
    }

    get nodeName() {
      return this.tagName;
    }
    get parentElement() {
      return this.parentNode;
    }
    get childNodes() {
      return this.children;
    }
    get className() {
      return this.attributes.get("class") ?? "";
    }
    set className(v: string) {
      this.attributes.set("class", v);
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === "type") this.type = String(v);
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    getAttributeNames() {
      return [...this.attributes.keys()];
    }
    closest(selector: string): StubNode | null {
      const targetTag = selector.trim().toUpperCase();
      let cur: StubNode | null = this;
      while (cur) {
        if (cur.tagName === targetTag) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    matches(selector: string) {
      return this.tagName === selector.trim().toUpperCase();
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
    remove() {
      this.parentNode?.removeChild(this);
    }
    addEventListener(type: string, cb: (e: unknown) => void, options?: boolean | { capture?: boolean }) {
      const isCapture = typeof options === "boolean" ? options : Boolean(options?.capture);
      const map = isCapture ? this.captureListeners : this.listeners;
      if (!map.has(type)) map.set(type, new Set());
      map.get(type)!.add(cb);
    }
    removeEventListener(type: string, cb: (e: unknown) => void, options?: boolean | { capture?: boolean }) {
      const isCapture = typeof options === "boolean" ? options : Boolean(options?.capture);
      const map = isCapture ? this.captureListeners : this.listeners;
      map.get(type)?.delete(cb);
    }
    dispatchEvent(event: Record<string, unknown> & { type: string }) {
      let prevented = Boolean(event.defaultPrevented);
      let stopped = false;
      const evt = {
        ...event,
        target: event.target ?? this,
        currentTarget: this as StubNode,
        get defaultPrevented() {
          return prevented;
        },
        preventDefault: () => {
          prevented = true;
        },
        stopPropagation: () => {
          stopped = true;
        },
      };
      const path: StubNode[] = [];
      let cur: StubNode | null = this;
      while (cur) {
        path.push(cur);
        cur = cur.parentNode;
      }
      // Capture phase (top-down)
      for (let i = path.length - 1; i >= 0 && !stopped; i -= 1) {
        const node = path[i]!;
        evt.currentTarget = node;
        for (const cb of [...(node.captureListeners.get(event.type) ?? [])]) {
          cb(evt);
        }
      }
      // Bubble phase (bottom-up)
      for (let i = 0; i < path.length && !stopped; i += 1) {
        const node = path[i]!;
        evt.currentTarget = node;
        for (const cb of [...(node.listeners.get(event.type) ?? [])]) {
          cb(evt);
        }
        if (event.bubbles === false) break;
      }
      if (!stopped && event.bubbles !== false) {
        for (const cb of [...(docListeners.get(event.type) ?? [])]) {
          cb(evt);
        }
      }
      return !prevented;
    }
    focus() {
      const owner = this.ownerDocument as { activeElement: StubNode | null } | null;
      if (owner) owner.activeElement = this;
    }
    getBoundingClientRect() {
      return { left: 144, right: 480, top: 260, bottom: 288, width: 336, height: 28 };
    }
    contains(other: StubNode | null): boolean {
      if (!other) return false;
      if (other === this) return true;
      return this.children.some((c) => c instanceof StubNode && c.contains(other));
    }
    getAllText(): string {
      const parts: string[] = [];
      if (this.textContent) parts.push(this.textContent);
      for (const ch of this.children) {
        if (ch instanceof StubNode) parts.push(ch.getAllText());
        else if (typeof (ch as unknown as { nodeValue?: string }).nodeValue === "string") {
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
  class StubSelectElement extends StubNode {
    override get value(): string {
      return this.attributes.get("value") ?? "";
    }
    override set value(v: string) {
      this.attributes.set("value", String(v));
    }
  }
  class StubFormElement extends StubNode {}

  const doc = {
    nodeType: 9,
    documentElement: null as unknown as StubNode,
    body: null as unknown as StubNode,
    activeElement: null as StubNode | null,
    defaultView: null as unknown,
    title: "",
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
    getElementById(id: string) {
      return doc.documentElement.findAll((n) => n.getAttribute("id") === id)[0] ?? null;
    },
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      docListeners.get(type)?.delete(cb);
    },
  };

  const docEl = new StubNode("html", doc);
  const bodyEl = new StubNode("body", doc);
  doc.documentElement = docEl;
  doc.body = bodyEl;
  doc.activeElement = bodyEl;
  docEl.appendChild(bodyEl);

  const win = {
    document: doc,
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    HTMLSelectElement: StubSelectElement,
    HTMLFormElement: StubFormElement,
    location: {
      href: "https://mdes-web.pages.dev/statistics/test",
      origin: "https://mdes-web.pages.dev",
      pathname: "/statistics/test",
      search: "",
      hash: "",
    },
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(16);
      return 1;
    },
    cancelAnimationFrame: () => {},
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = win;

  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("location", win.location);
  vi.stubGlobal("Node", StubNode);
  vi.stubGlobal("Element", StubNode);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("HTMLSelectElement", StubSelectElement);
  vi.stubGlobal("HTMLFormElement", StubFormElement);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { doc, container };
}

describe("Phase 4 统计成果库极简公报骨架（零卡片 · 零复述 · 1200px 齐平）", () => {
  it("StatisticsIndexPage 呈现政务公报三线目录表、6 种形态切换、使用 max-w-content 且无 container-itei 残留", () => {
    const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } },
  });
    const listPage: StatisticListPage = {
      items: V2_SEED_STATISTICS.map((s) => toStatisticListItem(s, s.version)),
      total: V2_SEED_STATISTICS.length,
      limit: 50,
      offset: 0,
    };
    qc.setQueryData(
      queryKeys.statistics({
        q: undefined,
        form: undefined,
        cluster: undefined,
        v3_seq: undefined,
        topic: undefined,
        entity: undefined,
        limit: 50,
      }),
      listPage,
    );

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/statistics"]}>
            <Routes>
              <Route path="/statistics" element={<StatisticsIndexPage />} />
            </Routes>
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    expect(html).toContain("max-w-content");
    expect(html).not.toContain("container-itei");
    expect(html).toContain("md:border-l");
    expect(text).toContain("统计成果库");
    for (const label of [
      "全部",
      STATISTIC_OUTPUT_FORM_LABEL.chart,
      STATISTIC_OUTPUT_FORM_LABEL.briefing,
      STATISTIC_OUTPUT_FORM_LABEL.product_gallery,
      STATISTIC_OUTPUT_FORM_LABEL.specification,
      STATISTIC_OUTPUT_FORM_LABEL.matrix_table,
      STATISTIC_OUTPUT_FORM_LABEL.enterprise_pool,
    ]) {
      expect(text).toContain(label);
    }
    expect(html).toContain("<table");
    expect(text).toContain("成果名称");
    expect(text).toContain("成果类型");
    expect(text).toContain("主要数据");
    expect(text).toContain("所属领域");
    expect(text).toContain("发布版本");
    expect(text).toContain("统计报表");
    expect(text).not.toContain("成果名称与数据来源");
    expect(text).not.toContain("核心读数");
    expect(text).not.toContain("溯源指标");
    expect(text).not.toContain("统计对照表");
    expect(text).not.toContain("09–16");
    expect(text).toContain("企业机构");
    expect(html).toContain('href="/system/38"');
    expect(html).toContain('href="/system/01"');
    expect(text).not.toContain("DIKW");
    expect(text).not.toContain("知识层");
    expect(text).not.toContain("2026-YTD-10");
    expect(text).not.toContain("STAT-");
  });

  it("EnterpriseTop10Map 与 StatisticHoverPreviewCard 渲染纯平世界地图 + Top 10 真实无损 Logo 正交引线预览", () => {
    const mapHtml = renderToStaticMarkup(<EnterpriseTop10Map />);
    expect(mapHtml).toContain("/images/enterprises/world-map-base.jpg");
    expect(mapHtml).toContain("/images/enterprises/big100/001.svg");
    expect(mapHtml).toContain("/images/enterprises/big100/004.svg");
    expect(mapHtml).toContain("/images/enterprises/big100/010.svg");
    expect(mapHtml).toContain("<polyline");

    const poolStat = buildEnterprisePoolOutput();
    const previewHtml = renderToStaticMarkup(
      <MemoryRouter>
        <StatisticHoverPreviewCard
          item={toStatisticListItem(poolStat, poolStat.version)}
          liveStat={poolStat}
          position={{ left: 320, top: 120 }}
          onClose={() => {}}
        />
      </MemoryRouter>,
    );
    const asideTag = previewHtml.match(/<aside[^>]*data-testid="stat-hover-preview"[^>]*>/)?.[0] ?? "";
    expect(asideTag).toContain('data-testid="stat-hover-preview"');
    expect(asideTag).not.toContain("pointer-events-none");
    expect(previewHtml).toContain('aria-label="关闭预览"');
    expect(previewHtml).toContain("查看详情 →");
    expect(previewHtml).toContain('data-testid="enterprise-top10-map"');
    expect(previewHtml).toContain("100 家");
    expect(previewHtml).toContain("139 家");
    expect(previewHtml).toContain("36 家");
  });

  it("demoFetch /api/statistics 返回全部 25 项活跃真源成果（含 15 项 2025 年度报告 @2026.12.2 锁版成果），且屏蔽 7 项已下线旧原型", async () => {
    const res = await demoFetch("/api/statistics?limit=100");
    expect(res.status).toBe(200);
    const body = (await res.json()) as StatisticListPage;
    const ids = body.items.map((i) => i.statistic_id);
    expect(ids).toHaveLength(25);
    expect(ids).toContain("STAT-REG-2025-NMPA-OVERVIEW");
    expect(ids).toContain("STAT-TRD-2025-ANNUAL-BALANCE");
    expect(ids).toContain("STAT-TRD-2025-MRI-PARTS");
    expect(ids).toContain("STAT-REG-2025-INNOV-SPECTRUM");
    expect(ids).toContain("STAT-REG-2025-STANDARDS-SYSTEM");
    expect(ids).toContain("STAT-TRD-2025-TRADE-BARRIERS");
    expect(ids).toContain("STAT-TRD-2025-LEADING-FIRMS-OVERSEAS");
    expect(ids).toContain("STAT-TRD-OVERALL-ANNUAL");
    expect(ids).toContain("STAT-TRD-MONTHLY-BRIEFING");
    expect(ids).toContain("STAT-REG-CHANNELS-MATRIX");
    expect(ids).toContain("STAT-REG-INNOV-GALLERY");
    expect(ids).toContain("STAT-PRD-5T-MRI-SPEC");
    expect(ids).toContain("STAT-ENT-BENCHMARK-POOL");
    expect(ids).not.toContain("STAT-REG-CLASS3-TREND");
    expect(ids).not.toContain("STAT-MKT-MRI-PROCUREMENT");

    // 校验新增 4 项 @2026.12.3 统计报表成果均已注册为 matrix_table 且可完整读取详情与渲染三线矩阵表
    for (const newStatId of [
      "STAT-REG-2025-INNOV-SPECTRUM",
      "STAT-REG-2025-STANDARDS-SYSTEM",
      "STAT-TRD-2025-TRADE-BARRIERS",
      "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
    ]) {
      const listEntry = body.items.find((i) => i.statistic_id === newStatId);
      expect(listEntry, `${newStatId} 应出现在目录列表中`).toBeDefined();
      expect(listEntry?.version).toBe("2026.12.3");
      expect(listEntry?.subtitle).toBe("");
      expect(listEntry?.output_form).toBe("matrix_table");

      const detailRes = await demoFetch(`/api/statistics/${newStatId}`);
      expect(detailRes.status).toBe(200);
      const detail = (await detailRes.json()) as StatisticDetailResponse;
      expect(detail.statistic.output_form).toBe("matrix_table");
      expect(detail.statistic.artifact_payload?.kind).toBe("matrix_table");
      const renderedHtml = renderDetail(detail.statistic, { citedByReports: detail.cited_by_reports });
      expect(renderedHtml, `${newStatId} 应正常渲染 matrix_table 表格`).toContain("<table");
      expect(renderedHtml).not.toContain("container-itei");
      expect(renderedHtml).toContain("引用报告：");
    }

    const briefRes = await demoFetch("/api/statistics?form=briefing");
    const briefPage = (await briefRes.json()) as StatisticListPage;
    expect(briefPage.items.map((i) => i.statistic_id)).toEqual(["STAT-TRD-MONTHLY-BRIEFING"]);

    // 反向引用白名单校验：公开年度旗舰报告正常透出，已退居直链归档的旧草稿报告不再泄露至 cited_by_reports
    const annualBalRes = await demoFetch("/api/statistics/STAT-TRD-2025-ANNUAL-BALANCE");
    const annualBalDetail = (await annualBalRes.json()) as StatisticDetailResponse;
    expect(annualBalDetail.is_retired_archive).toBe(false);
    expect(
      annualBalDetail.cited_by_reports?.some((r) => r.slug === "mdes-2025-medical-device-trade-report"),
    ).toBe(true);

    const uihDetailRes = await demoFetch("/api/statistics/STAT-ENT-UIH-RD-RATIO");
    const uihDetail = (await uihDetailRes.json()) as StatisticDetailResponse;
    expect(uihDetail.is_retired_archive).toBe(false);
    expect(uihDetail.cited_by_reports ?? []).toEqual([]);
  });

  it("StatisticDetailPage 全 6 种形态严格遵守零卡片、零复述、无 container-itei 与极简公报骨架", async () => {
    // 1. chart + cited_by_reports（公开年度旗舰报告显示「引用报告：」，退居归档旧报告自动过滤不泄露）
    const uihStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;
    const chartHtml = renderDetail(uihStat, {
      citedByReports: [
        {
          slug: "mdes-2025-medical-device-trade-report",
          title: "2025医疗器械进出口分析报告",
          issue_label: "2025 年度进出口报告",
          pinned_version: "2026.12.2",
        },
        {
          slug: "mdes-2026q3-high-end-imaging-report",
          title: "中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）",
          issue_label: "2026 年第 3 期",
          pinned_version: "2026.12.1",
        },
        {
          slug: "mdes-topic-equipment-renewal-policy",
          title: "医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版）",
          issue_label: "2026 政策专题",
          pinned_version: "2026.12.1",
        },
      ],
    });
    expect(chartHtml).toContain("max-w-content");
    expect(chartHtml).not.toContain("container-itei");
    expect(chartHtml).toContain('data-slot="figure-canvas"');
    expect(chartHtml).toContain('data-testid="stat-indicator-traceability"');
    expect(chartHtml).toContain("关联信息");
    expect(chartHtml).toContain("统计说明");
    expect(chartHtml).toContain("所属领域：");
    expect(chartHtml).toContain("对应指标：");
    expect(chartHtml).toContain("引用报告：");
    expect(chartHtml).toContain("统计口径：");
    expect(chartHtml).toContain("使用提示：");
    expect(chartHtml).not.toContain("指标溯源");
    expect(chartHtml).not.toContain("所属指标簇");
    expect(chartHtml).not.toContain("对应 V3.0 指标");
    expect(chartHtml).not.toContain("被深度报告引用");
    expect(chartHtml).not.toContain("覆盖范围：");
    expect(chartHtml).not.toContain("统计口径与说明");
    expect(chartHtml).toContain('href="/reports/mdes-2025-medical-device-trade-report"');
    expect(chartHtml).not.toContain('href="/reports/mdes-2026q3-high-end-imaging-report"');
    expect(chartHtml).not.toContain('href="/reports/mdes-topic-equipment-renewal-policy"');
    expect(chartHtml).not.toContain("企业档案（uih）");
    expect(chartHtml).not.toContain("复制供 AI 使用");

    // 1b. 出口增速页：校验页尾不重复渲染首个主明细入口、不含工程/内规泄露词
    const growthStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-GROWTH-MEDTECH-YOY")!;
    const growthHtml = renderDetail(growthStat);
    expect(growthHtml).toContain("关联信息");
    expect(growthHtml).toContain("统计说明");
    expect(growthHtml).not.toContain("更多明细：");
    expect(growthHtml).not.toContain("进入进出口贸易工作台");
    expect(growthHtml).not.toContain("严禁将正负增长渲染为证券涨跌红绿色");
    expect(growthHtml).not.toContain("月度实采归档台账");

    // 2. briefing（4 列细线数字带，零复述导语与重复统计期间）
    const briefDetailRes = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING");
    const briefDetail = (await briefDetailRes.json()) as StatisticDetailResponse;
    const briefHtml = renderDetail(briefDetail.statistic);
    const briefText = stripTags(briefHtml);
    expect(briefHtml).not.toContain("container-itei");
    expect(briefText).toContain("监测简报");
    expect(briefHtml).toContain('aria-label="当月主要指标"');
    expect(briefText).not.toContain("当期运行核心核算");
    expect(briefText).toContain("导出与引文");
    expect(briefText).not.toContain("暂未被第三层深度专题报告锁版引用");

    // 3. matrix_table（短标签 tablist、合计行、表 2/表 3 并排、彻底删除「点击首列名称…」提示）
    const matrixStat = buildRegChannelsMatrixOutput();
    const matrixHtml = renderDetail(matrixStat);
    const matrixText = stripTags(matrixHtml);
    expect(matrixHtml).not.toContain("container-itei");
    expect(matrixText).toContain("全部（3）");
    expect(matrixText).toContain("按审批通道");
    expect(matrixText).toContain("按产品领域");
    expect(matrixText).toContain("按属地分布");
    expect(matrixText).toContain("合计");
    expect(matrixHtml).toContain("lg:grid-cols-2");
    expect(matrixText).not.toContain("点击首列名称可直达对应工作台筛选视图");
    expect(matrixText).not.toContain(matrixStat.insight);
    expect(matrixHtml).toContain('href="/regulation/registrations"');

    // 4. product_gallery
    const galleryHtml = renderDetail(buildRegProductGalleryOutput());
    const galleryText = stripTags(galleryHtml);
    expect(galleryHtml).not.toContain("container-itei");
    expect(galleryText).toContain("产品图鉴");
    expect(galleryText).toContain("32 款");
    expect(galleryHtml).toContain("/images/products/");

    // 5. specification（机型图/名/获批日直嵌 thead 且不重复证号、无主机型/对照机型、带仅看差异项）
    const specStat = buildMriSpecificationOutput();
    const specHtml = renderDetail(specStat);
    const specText = stripTags(specHtml);
    expect(specHtml).not.toContain("container-itei");
    expect(specText).toContain("技术规格");
    expect(specText).toContain("对照项目");
    expect(specText).toContain("信息来源");
    expect(specText).toContain("仅看差异项");
    expect(specText).not.toContain("主机型");
    expect(specText).not.toContain("对照机型");
    expect(specText).not.toContain(specStat.insight);
    const theadMatch = specHtml.match(/<thead[\s\S]*?<\/thead>/);
    expect(theadMatch).not.toBeNull();
    expect(theadMatch![0]).toContain("uMR Jupiter");
    expect(theadMatch![0]).toContain("uMR 880");
    expect(theadMatch![0]).not.toContain("国械注准20223061141");
    expect(specText).toContain("国械注准20223061141");

    // 6. enterprise_pool（极简页头零导语复述、标识格仅留 Logo+单行简称、无深色底板、带标识/名录双视图）
    const poolStat = buildEnterprisePoolOutput();
    const poolHtml = renderDetail(poolStat);
    const poolText = stripTags(poolHtml);
    expect(poolHtml).not.toContain("container-itei");
    expect(poolText).toContain("企业名录");
    expect(poolText).toContain("275");
    expect(poolText).toContain("全球百强");
    expect(poolText).toContain("标识");
    expect(poolText).toContain("名录");
    expect(poolText).toContain("展开其余");
    expect(poolHtml).toContain("/images/enterprises/");
    expect(poolText).not.toContain(poolStat.insight);
    expect(poolText).not.toContain("#001");
    expect(poolText).not.toContain("爱尔兰/美国");
    expect(poolText).not.toContain("深色底板");
    expect(poolText).not.toContain("浅色底板");

    // 7. 已下线历史快照只读提示
    const retiredStat = V2_RETIRED_STATISTIC_SNAPSHOTS.find((s) => s.statistic_id === "STAT-REG-CLASS3-TREND")!;
    const retiredHtml = renderDetail(retiredStat, { isRetired: true });
    expect(stripTags(retiredHtml)).toContain("已从现行发布目录归档下线");
  });

  it("交互防退化：导出与引文 Disclosure 面板含 GB/T 7714 引文与动态文案，MRI 差异项筛选与企业名录标识/名录切换正常", async () => {
    const { doc, container } = installInteractiveDomStub();
    const root = createRoot(container as unknown as HTMLElement);

    // 1. MRI 技术规格：动态 document.title + 导出菜单展开含 GB/T 7714 与「下载规格表」+ 「仅看差异项」过滤一致行
    const specStat = buildMriSpecificationOutput();
    const specQc = buildDetailQueryClient(specStat);
    await act(async () => {
      root.render(
        <QueryClientProvider client={specQc}>
          <NuqsTestingAdapter searchParams="">
            <MemoryRouter initialEntries={[`/statistics/${specStat.statistic_id}`]}>
              <Routes>
                <Route path="/statistics/:id" element={<StatisticDetailPage />} />
              </Routes>
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
    });

    expect(doc.title).toBe(`${specStat.title} · ITEI 医疗器械产业数据平台`);

    const exportBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-stat-export-menu")[0]!;
    expect(exportBtn).toBeDefined();
    expect(exportBtn.getAttribute("aria-expanded")).toBe("false");

    await act(async () => {
      exportBtn.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(exportBtn.getAttribute("aria-expanded")).toBe("true");
    const menuPanel = container.findAll((n) => n.getAttribute("data-slot") === "stat-export-menu")[0]!;
    expect(menuPanel).toBeDefined();
    const menuText = menuPanel.getAllText();
    expect(menuText).toContain("下载规格表");
    expect(menuText).toContain("下载演示文稿");
    expect(menuText).toContain("复制标准引文（GB/T 7714）");
    expect(menuText).toContain("复制来源标注");
    expect(menuText).toContain("复制页面链接");

    // 按 Escape 关闭并归还焦点
    await act(async () => {
      exportBtn.dispatchEvent({ type: "keydown", key: "Escape", bubbles: true });
    });
    expect(exportBtn.getAttribute("aria-expanded")).toBe("false");

    // 勾选「仅看差异项」：过滤掉相同的「分类编码与管理类别」，保留差异项「主磁场强度」
    expect(container.getAllText()).toContain("分类编码与管理类别");
    const diffCheckbox = container.findAll((n) => n.getAttribute("role") === "checkbox")[0]!;
    expect(diffCheckbox).toBeDefined();
    await act(async () => {
      diffCheckbox.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.getAllText()).not.toContain("分类编码与管理类别");
    expect(container.getAllText()).toContain("主磁场强度");

    // 2. 企业名录：「标识 / 名录」切换渲染标准表格，且无深色底板按钮
    const poolStat = buildEnterprisePoolOutput();
    const poolQc = buildDetailQueryClient(poolStat);
    await act(async () => {
      root.render(
        <QueryClientProvider key={poolStat.statistic_id} client={poolQc}>
          <NuqsTestingAdapter searchParams="">
            <MemoryRouter initialEntries={[`/statistics/${poolStat.statistic_id}`]}>
              <Routes>
                <Route path="/statistics/:id" element={<StatisticDetailPage />} />
              </Routes>
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
    });

    expect(container.getAllText()).not.toContain("深色底板");
    expect(container.findAll((n) => n.tagName === "TABLE")).toHaveLength(0);

    const tableToggleBtn = container.findAll((n) => n.tagName === "BUTTON" && n.getAllText().trim() === "名录")[0]!;
    expect(tableToggleBtn).toBeDefined();
    await act(async () => {
      tableToggleBtn.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.findAll((n) => n.tagName === "TABLE")).toHaveLength(1);
    expect(container.getAllText()).toContain("排名 / 代码");
    expect(container.getAllText()).toContain("市场板块");

    await act(async () => {
      root.unmount();
    });
  });

  it("悬停预览浮窗交互：移出名称 350ms 宽限期内移入浮窗持续驻留，点击关闭按钮立即收起", async () => {
    const { container } = installInteractiveDomStub();
    const listPage: StatisticListPage = {
      items: V2_SEED_STATISTICS.map((s) => toStatisticListItem(s, s.version)),
      total: V2_SEED_STATISTICS.length,
      limit: 50,
      offset: 0,
    };
    const poolStat = buildEnterprisePoolOutput();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(
      queryKeys.statistics({
        q: undefined,
        form: undefined,
        cluster: undefined,
        v3_seq: undefined,
        topic: undefined,
        entity: undefined,
        limit: 50,
      }),
      listPage,
    );
    qc.setQueryData(queryKeys.statisticDetail(poolStat.statistic_id, undefined), {
      statistic: poolStat,
      latest_version: poolStat.version,
      is_historical_version: false,
      related: [],
      cited_by_reports: [],
    });
    const root = createRoot(container as unknown as HTMLElement);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <NuqsTestingAdapter searchParams="">
            <MemoryRouter initialEntries={["/statistics"]}>
              <StatisticsIndexPage />
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
    });

    const targetLink = container.findAll(
      (n) => n.tagName === "A" && n.getAttribute("href") === "/statistics/STAT-ENT-BENCHMARK-POOL",
    )[0]!;
    expect(targetLink).toBeDefined();

    // focusin 触发 React onFocus，立即展示预览浮窗
    await act(async () => {
      targetLink.dispatchEvent({ type: "focusin", bubbles: true });
    });
    const preview = container.findAll((n) => n.getAttribute("data-testid") === "stat-hover-preview")[0]!;
    expect(preview).toBeDefined();

    // 模拟移出链接后在 350ms 内移入浮窗：120ms 后移入浮窗，再过 400ms 浮窗仍驻留
    await act(async () => {
      targetLink.dispatchEvent({ type: "mouseout", bubbles: true });
      await new Promise((r) => setTimeout(r, 120));
      preview.dispatchEvent({ type: "mouseover", bubbles: true });
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(container.findAll((n) => n.getAttribute("data-testid") === "stat-hover-preview")).toHaveLength(1);

    // 点击右上角关闭按钮立即收起
    const closeBtn = container.findAll((n) => n.getAttribute("aria-label") === "关闭预览")[0]!;
    expect(closeBtn).toBeDefined();
    await act(async () => {
      closeBtn.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(container.findAll((n) => n.getAttribute("data-testid") === "stat-hover-preview")).toHaveLength(0);

    await act(async () => {
      root.unmount();
    });
    qc.clear();
  });

  it("版本选择器交互：详情页标题区展开切换历史版本且页尾无重复版本排，列表页第 5 列区分多版本下拉与单版本纯文本", async () => {
    const { container } = installInteractiveDomStub();
    const listRes = await demoFetch("/api/statistics");
    const listData = (await listRes.json()) as StatisticListPage;

    // 确认 demo-api 列表接口直接附带 versions 清单（2026.12.3 活跃版 + 2026.12.2 历史归档均 >= 2 版）
    const growthItem = listData.items.find((it) => it.statistic_id === "STAT-GROWTH-MEDTECH-YOY");
    const poolItem = listData.items.find((it) => it.statistic_id === "STAT-ENT-BENCHMARK-POOL");
    expect(growthItem?.versions?.length).toBeGreaterThanOrEqual(2);
    expect(poolItem?.versions?.length).toBeGreaterThanOrEqual(2);

    // 构造一条单版本列表项以同时覆盖列表页第 5 列「多版本下拉 vs 单版本纯文本」双分支渲染契约
    const listDataForTableBranch: StatisticListPage = {
      ...listData,
      items: listData.items.map((it) =>
        it.statistic_id === "STAT-ENT-BENCHMARK-POOL" ? { ...it, versions: it.versions?.slice(0, 1) } : it,
      ),
    };

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(
      queryKeys.statistics({
        q: undefined,
        form: undefined,
        cluster: undefined,
        v3_seq: undefined,
        topic: undefined,
        entity: undefined,
        limit: 50,
      }),
      listDataForTableBranch,
    );
    const root = createRoot(container as unknown as HTMLElement);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <NuqsTestingAdapter searchParams="">
            <MemoryRouter initialEntries={["/statistics"]}>
              <StatisticsIndexPage />
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
    });

    const growthRow = container.findAll((n) => n.getAttribute("data-testid") === "stat-row-STAT-GROWTH-MEDTECH-YOY")[0]!;
    const poolRow = container.findAll((n) => n.getAttribute("data-testid") === "stat-row-STAT-ENT-BENCHMARK-POOL")[0]!;
    expect(growthRow.findAll((n) => n.getAttribute("data-testid") === "btn-row-version-picker")).toHaveLength(1);
    expect(poolRow.findAll((n) => n.getAttribute("data-testid") === "btn-row-version-picker")).toHaveLength(0);
    expect(poolRow.findAll((n) => n.getAttribute("data-testid") === "stat-version-single")).toHaveLength(1);

    // 详情页：多版本在标题右侧渲染 h-8 版本选择器，点击展开列出历史版本，页尾不再重复出现「发布版本：」
    const growthStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-GROWTH-MEDTECH-YOY")!;
    const detailQc = buildDetailQueryClient(growthStat);
    detailQc.setQueryData(queryKeys.statisticVersions(growthStat.statistic_id), {
      statistic_id: growthStat.statistic_id,
      latest_version: growthStat.version,
      items: growthItem!.versions!,
    });

    await act(async () => {
      root.render(
        <QueryClientProvider key="detail-version" client={detailQc}>
          <NuqsTestingAdapter searchParams="view=table">
            <MemoryRouter initialEntries={[`/statistics/${growthStat.statistic_id}?view=table`]}>
              <Routes>
                <Route path="/statistics/:id" element={<StatisticDetailPage />} />
              </Routes>
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
    });

    expect(container.getAllText()).not.toContain("发布版本：");
    const headerPicker = container.findAll((n) => n.getAttribute("data-testid") === "btn-stat-version-picker")[0]!;
    expect(headerPicker).toBeDefined();
    expect(headerPicker.getAllText()).toContain("现行");

    await act(async () => {
      headerPicker.dispatchEvent({ type: "click", bubbles: true });
    });
    const menu = container.findAll((n) => n.getAttribute("data-slot") === "stat-version-menu")[0]!;
    expect(menu).toBeDefined();
    expect(menu.getAllText()).toContain("历史");

    await act(async () => {
      root.unmount();
    });
    qc.clear();
    detailQc.clear();
  });
});
