import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

await vi.hoisted(async () => {
  if (typeof globalThis.window === "undefined") {
    const doc = {
      oninput: null,
      onchange: null,
      createElement: () => ({ style: {} }),
    };
    (globalThis as Record<string, unknown>).window = { document: doc };
    (globalThis as Record<string, unknown>).document = doc;
    try {
      await import("react-dom/client");
    } finally {
      delete (globalThis as Record<string, unknown>).window;
      delete (globalThis as Record<string, unknown>).document;
    }
  }
});

import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import {
  computeReviewStageStats,
  REG_SCOPE_NOTICE,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V3_CLUSTER_SEQ_MAP,
  type GlobalSearchResult,
  type RegSpecialReview,
  type RegSpecialReviewListItem,
  type RegSpecialReviewListResponse,
  type RegSummaryResponse,
  type StatisticDetailResponse,
  type StatisticListPage,
  type StatisticVersionsResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { buildHomepageInsights } from "../src/content/issue";
import { LEVEL1_SECTIONS, SYSTEM_INDICATORS } from "../src/content/system-v3";
import { demoFetch } from "../src/demo/demo-api";
import { ClusterShowcase } from "../src/pages/overview/cluster-showcase";
import RegistrationsQueryPage from "../src/pages/registrations";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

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
    private _value = "";
    type = "";
    disabled = false;
    selected = false;
    defaultSelected = false;
    href = "";
    download = "";
    oninput = null;
    onchange = null;
    click() {}
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }

    constructor(tagName: string, ownerDoc: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDoc;
    }

    get nodeName() {
      return this.tagName;
    }
    get value() {
      return this._value;
    }
    set value(v: string) {
      this._value = String(v);
    }
    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === "disabled") this.disabled = true;
      if (k === "type") this.type = String(v);
    }
    setAttributeNS(_ns: string | null, k: string, v: string) {
      this.setAttribute(k, v);
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
      if (k === "disabled") this.disabled = false;
    }
    removeAttributeNS(_ns: string | null, k: string) {
      this.removeAttribute(k);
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
    dispatchEvent(event: { type: string; target?: unknown; bubbles?: boolean; key?: string }) {
      const evt = {
        ...event,
        target: event.target ?? this,
        currentTarget: this,
        defaultPrevented: false,
        nativeEvent: { isComposing: false },
        preventDefault() {
          this.defaultPrevented = true;
        },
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
      const walk = (n: StubNode) => {
        if (pred(n)) out.push(n);
        for (const c of n.children) {
          if (c instanceof StubNode) walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  class StubTextNode {
    nodeType = 3;
    nodeName = "#text";
    nodeValue: string;
    parentNode: StubNode | null = null;
    constructor(text: string) {
      this.nodeValue = text;
    }
    get textContent() {
      return this.nodeValue;
    }
    set textContent(v: string) {
      this.nodeValue = String(v);
    }
  }

  class StubIFrame extends StubNode {}

  const doc: Record<string, unknown> = {
    nodeType: 9,
    documentElement: null as unknown,
    body: null as unknown,
    activeElement: null as unknown,
    defaultView: null as unknown,
    oninput: null,
    onchange: null,
    createElement(tag: string) {
      return new StubNode(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new StubNode(tag, doc);
    },
    createTextNode(text: string) {
      return new StubTextNode(text);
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
    HTMLSelectElement: StubNode,
    HTMLInputElement: StubNode,
    HTMLTextAreaElement: StubNode,
    HTMLButtonElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    Event: globalThis.Event,
    location: {
      href: "http://localhost/regulation/registrations",
      origin: "http://localhost",
      pathname: "/regulation/registrations",
      search: "",
      hash: "",
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    getComputedStyle: () => ({ animationName: "none", getPropertyValue: () => "" }),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(16);
      return 1;
    },
    cancelAnimationFrame: () => {},
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      matches: false,
      media: "",
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
    }),
  };
  doc.defaultView = win;

  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("location", win.location);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLFormElement", StubNode);
  vi.stubGlobal("HTMLSelectElement", StubNode);
  vi.stubGlobal("HTMLTextAreaElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);
  vi.stubGlobal("Node", StubNode);
  vi.stubGlobal("Element", StubNode);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container, doc, win };
}

function makeLargeRegDataset(total: number): {
  rawReviews: RegSpecialReview[];
  listItems: RegSpecialReviewListItem[];
  summary: RegSummaryResponse;
} {
  const rawReviews: RegSpecialReview[] = Array.from({ length: total }, (_, idx) => {
    const n = idx + 1;
    const isTail = n > 200;
    const regNo = `国械注准2026306${String(n).padStart(4, "0")}`;
    return {
      id: `regular:${regNo}`,
      channel_type: "regular",
      v3_seq: "01",
      indicator_id: isTail && n > 225 ? "REG-013" : "REG-012",
      acceptance_or_batch_no: regNo,
      apply_year: 2026,
      apply_or_publicity_date: "2026-06-01",
      product_name: `全量聚合测试器械#${n}`,
      product_category: isTail ? "手术机器人" : "医学影像",
      applicant_name: `全量聚合企业${n}有限公司`,
      enterprise_slug: null,
      region: isTail ? (n > 225 ? "进口（德国）" : "安徽") : "上海",
      review_stage: "approved",
      approval_year: 2026,
      approval_date: "2026-06-01",
      reg_no: regNo,
      reason_or_highlight: `常规第三类获批样本 #${n}`,
      primary_doc_id: `doc:nmpa-reg:${regNo}`,
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-06-01T00:00:00.000Z",
    };
  });

  const listItems: RegSpecialReviewListItem[] = rawReviews.map((r, idx) => ({
    ...r,
    primary_doc_summary: {
      doc_id: r.primary_doc_id,
      doc_type: "nmpa_reg_cert",
      title: `批件 #${idx + 1}`,
      source_org: "NMPA",
      source_url: "https://www.nmpa.gov.cn/",
      published_date: "2026-06-01",
    },
    review_report_summary: null,
  }));

  const summary = computeReviewStageStats(rawReviews, REG_SEED_MRI_UDI);
  return { rawReviews, listItems, summary };
}

function makeSeedListItems(count = 3): RegSpecialReviewListItem[] {
  const docMap = new Map(REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]));
  return REG_SEED_SPECIAL_REVIEWS.slice(0, count).map((r) => {
    const primary = docMap.get(r.primary_doc_id);
    return {
      ...r,
      primary_doc_summary: {
        doc_id: primary?.doc_id ?? r.primary_doc_id,
        doc_type: primary?.doc_type ?? "cmde_publicity",
        title: primary?.title ?? r.product_name,
        source_org: primary?.source_org ?? "CMDE",
        source_url: primary?.source_url ?? "https://www.cmde.org.cn/",
        published_date: primary?.published_date ?? r.apply_or_publicity_date,
      },
      review_report_summary: null,
    };
  });
}

function makeTradeSnapWithTrend(
  period: string,
  trend: TradeOverviewPublished["trend"],
): TradeOverviewPublished {
  return {
    status: "published",
    period,
    source: "china_customs",
    dictVersion: "202601",
    releaseId: "20bd2985-105c-4927-982a-cbd68a71562b",
    trendReleaseId: "20bd2985-105c-4927-982a-cbd68a71562b",
    trendAnchorPeriod: period,
    units: {
      amount: "USD",
      displayAmount: "100M_USD",
      share: "PCT",
      cr: "PCT",
      hhi: "0_10000",
    },
    availablePeriods: trend.map((p) => p.period),
    coverage: {
      months: trend.map((p) => p.period),
      expectedMonths: trend.length,
      coveredMonths: trend.length,
      applicableHs8Count: 164,
      coveredHs8Count: 164,
      notApplicableHs8Count: 0,
    },
    sourceBatches: [],
    totals: {
      importUsd: 4_000_000_000,
      exportUsd: 6_000_000_000,
      totalUsd: 10_000_000_000,
      balanceUsd: 2_000_000_000,
      importYoyPct: 1.5,
      exportYoyPct: 4.2,
      totalYoyPct: 3.1,
    },
    groupingTotals: {
      product: { importUsd: 4_000_000_000, exportUsd: 6_000_000_000 },
      partner: { importUsd: 4_000_000_000, exportUsd: 6_000_000_000, count: 150 },
      regime: { importUsd: 4_000_000_000, exportUsd: 6_000_000_000, count: 10 },
      region: { importUsd: 4_000_000_000, exportUsd: 6_000_000_000, count: 31 },
    },
    concentration: {
      import: { cr1: 28, cr3: 60, cr5: 75, hhi: 1500, partnerCount: 120 },
      export: { cr1: 22, cr3: 45, cr5: 55, hhi: 950, partnerCount: 180 },
    },
    trend,
    annualTrend: [],
    sameWindowTrend: null,
    narrativeSummary: {
      headline: "测试快照",
      scaleParagraph: "测试快照",
      multiYearParagraph: "测试快照",
      structureParagraph: "测试快照",
      concentrationAlert: "测试快照",
    },
    categories: [],
    partners: [],
    regimes: [],
    regions: [],
    hsItems: [],
  };
}

function listFilesRecursively(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFilesRecursively(full) : [full];
  });
}

describe("PR #9 Round 2 任务 1：注册工作台全量服务端聚合分面 + 导出 Fail-Closed", () => {
  it("超过 200 条（235 条）时直接消费服务端 summary 全量分面，不再发 limit=200 拉取，第 201–235 条的品类与省市准确展示", async () => {
    const { listItems, summary } = makeLargeRegDataset(235);
    const requestedUrls: string[] = [];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(rawUrl);
      const url = new URL(rawUrl, "http://localhost");
      if (url.pathname === "/api/registrations/summary") {
        return new Response(JSON.stringify(summary), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const limit = Number(url.searchParams.get("limit") ?? "20");
        const offset = Number(url.searchParams.get("offset") ?? "0");
        const resp: RegSpecialReviewListResponse = {
          items: listItems.slice(offset, offset + limit),
          total: listItems.length,
          limit,
          offset,
          scope_notice: REG_SCOPE_NOTICE,
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const { container } = installInteractiveDomStub();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter hasMemory searchParams="">
              <MemoryRouter initialEntries={["/regulation/registrations"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });

      // 绝不再发送 limit=200 的伪全量请求
      expect(
        requestedUrls.some((u) => u.includes("/api/registrations/special-reviews") && u.includes("limit=200")),
      ).toBe(false);

      const text = container.getAllText();
      // 分面芯片全部显示 235，且第 201–235 条独有的「手术机器人 35」不会因 200 条截断丢失
      expect(text).toContain("手术机器人");
      expect(text).toContain("35");
      // 02 统计综述来自 summary.all 全量统计（235 项 / 235 家 / 境内 225 项 / 进口 10 项）
      const narrative = container.findAll((n) => n.getAttribute("data-testid") === "reg-narrative-summary")[0]!;
      expect(narrative.getAllText()).toContain("235 项");
      expect(narrative.getAllText()).toContain("235 家");
      expect(narrative.getAllText()).toContain("境内医疗器械 225 项");
      expect(narrative.getAllText()).toContain("进口医疗器械 10 项");
      expect(narrative.getAllText()).toContain("安徽省");

      // 切换分面维度到「按省市来源」，显示第 201–225 条的「安徽 25」与「进口（德国） 10」
      const regionToggle = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().trim() === "按省市来源",
      )[0]!;
      await act(async () => {
        regionToggle.dispatchEvent({ type: "click", bubbles: true });
      });
      const textAfterRegion = container.getAllText();
      expect(textAfterRegion).toContain("安徽");
      expect(textAfterRegion).toContain("进口（德国）");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("导出 CSV 在翻页拉取第 2 页失败时 Fail-Closed：绝不下载残缺文件，页面以 role=alert 明确报错", async () => {
    const { listItems, summary } = makeLargeRegDataset(235);
    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlobs.push(obj as Blob);
      return "blob:mock-export";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const url = new URL(rawUrl, "http://localhost");
      if (url.pathname === "/api/registrations/summary") {
        return new Response(JSON.stringify(summary), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const limit = Number(url.searchParams.get("limit") ?? "20");
        const offset = Number(url.searchParams.get("offset") ?? "0");
        // 导出翻页第 2 页（offset=200）模拟服务端 500 失败
        if (offset >= 200) {
          return new Response(JSON.stringify({ error: { code: "INTERNAL_ERROR" } }), { status: 500 });
        }
        const resp: RegSpecialReviewListResponse = {
          items: listItems.slice(offset, offset + limit),
          total: listItems.length,
          limit,
          offset,
          scope_notice: REG_SCOPE_NOTICE,
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const { container } = installInteractiveDomStub();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter hasMemory searchParams="tab=regular">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=regular"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });

      const exportMenuBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-reg-export-menu")[0]!;
      await act(async () => {
        exportMenuBtn.dispatchEvent({ type: "click", bubbles: true });
      });

      const csvBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-export-reg-items-csv")[0]!;
      await act(async () => {
        csvBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 80));
      });

      // 绝不静默下载残缺 CSV
      expect(capturedBlobs).toHaveLength(0);

      // 页面出现 role="alert" 明确提示已获取 200/235 条
      const alerts = container.findAll((n) => n.getAttribute("role") === "alert");
      expect(alerts.length).toBeGreaterThanOrEqual(1);
      const alertText = alerts.map((a) => a.getAllText()).join(" ");
      expect(alertText).toContain("导出中止：数据拉取不完整（已获取 200/235 条），请重试或缩小筛选范围");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("导出专题 HTML 简报遇到提前返回空页（200 < 235）时 Fail-Closed：绝不生成残缺 HTML 并展示 role=alert", async () => {
    const { listItems, summary } = makeLargeRegDataset(235);
    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlobs.push(obj as Blob);
      return "blob:mock-report";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const url = new URL(rawUrl, "http://localhost");
      if (url.pathname === "/api/registrations/summary") {
        return new Response(JSON.stringify(summary), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const limit = Number(url.searchParams.get("limit") ?? "20");
        const offset = Number(url.searchParams.get("offset") ?? "0");
        // 第 2 页提前返回 0 条但 total 仍为 235
        const resp: RegSpecialReviewListResponse = {
          items: offset >= 200 ? [] : listItems.slice(offset, offset + limit),
          total: listItems.length,
          limit,
          offset,
          scope_notice: REG_SCOPE_NOTICE,
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const { container } = installInteractiveDomStub();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter hasMemory searchParams="tab=regular">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=regular"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });

      const exportMenuBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-reg-export-menu")[0]!;
      await act(async () => {
        exportMenuBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      const reportBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-export-reg-report")[0]!;
      await act(async () => {
        reportBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 80));
      });

      expect(capturedBlobs).toHaveLength(0);
      const alerts = container.findAll((n) => n.getAttribute("role") === "alert");
      expect(alerts.length).toBeGreaterThanOrEqual(1);
      expect(alerts.map((a) => a.getAllText()).join(" ")).toContain(
        "导出中止：数据拉取不完整（已获取 200/235 条），请重试或缩小筛选范围",
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

describe("PR #9 Round 2 任务 2：首页全量注册聚合 + 缺月数据不标连续期间累计", () => {
  it("ClusterShowcase 遇到缺月 [2026-01, 2026-03] 时不标注 1—3 月或 1—3 月累计，改为客观标注 1、3 月合计", () => {
    const gapSnap = makeTradeSnapWithTrend("2026-03", [
      {
        period: "2026-01",
        importUsd: 3_500_000_000,
        exportUsd: 5_200_000_000,
        balanceUsd: 1_700_000_000,
        importYoyPct: 1.0,
        exportYoyPct: 3.0,
        isPartial: false,
      },
      {
        period: "2026-03",
        importUsd: 4_000_000_000,
        exportUsd: 6_000_000_000,
        balanceUsd: 2_000_000_000,
        importYoyPct: 1.5,
        exportYoyPct: 4.2,
        isPartial: false,
      },
    ]);
    const summary = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ClusterShowcase tradeSnap={gapSnap} tradeLoading={false} regSummary={summary} regItems={makeSeedListItems()} />
      </MemoryRouter>,
    );
    const text = stripTags(html);

    expect(text).not.toContain("1—3 月");
    expect(text).not.toContain("1—3 月累计");
    expect(text).toContain("2026 年 1、3 月医疗器械进出口走势");
    expect(text).toContain("2026 年 1、3 月合计进出口总额");
  });

  it("ClusterShowcase 遇到起始月非 1 月的连续月份 [2026-03, 2026-04] 时不标 1—4 月累计；从 1 月连续 [2026-01, 2026-02, 2026-03] 保持 1—3 月累计", () => {
    const summary = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);
    const nonJanSnap = makeTradeSnapWithTrend("2026-04", [
      {
        period: "2026-03",
        importUsd: 3_000_000_000,
        exportUsd: 4_000_000_000,
        balanceUsd: 1_000_000_000,
        importYoyPct: null,
        exportYoyPct: null,
        isPartial: false,
      },
      {
        period: "2026-04",
        importUsd: 3_200_000_000,
        exportUsd: 4_500_000_000,
        balanceUsd: 1_300_000_000,
        importYoyPct: null,
        exportYoyPct: null,
        isPartial: false,
      },
    ]);
    const nonJanText = stripTags(
      renderToStaticMarkup(
        <MemoryRouter>
          <ClusterShowcase
            tradeSnap={nonJanSnap}
            tradeLoading={false}
            regSummary={summary}
            regItems={makeSeedListItems()}
          />
        </MemoryRouter>,
      ),
    );
    expect(nonJanText).not.toContain("1—4 月");
    expect(nonJanText).toContain("2026 年 3—4 月");
    expect(nonJanText).toContain("合计进出口总额");

    const continuousSnap = makeTradeSnapWithTrend("2026-03", [
      {
        period: "2026-01",
        importUsd: 3_000_000_000,
        exportUsd: 4_000_000_000,
        balanceUsd: 1_000_000_000,
        importYoyPct: null,
        exportYoyPct: null,
        isPartial: false,
      },
      {
        period: "2026-02",
        importUsd: 3_100_000_000,
        exportUsd: 4_200_000_000,
        balanceUsd: 1_100_000_000,
        importYoyPct: null,
        exportYoyPct: null,
        isPartial: false,
      },
      {
        period: "2026-03",
        importUsd: 3_200_000_000,
        exportUsd: 4_500_000_000,
        balanceUsd: 1_300_000_000,
        importYoyPct: null,
        exportYoyPct: null,
        isPartial: false,
      },
    ]);
    const contText = stripTags(
      renderToStaticMarkup(
        <MemoryRouter>
          <ClusterShowcase
            tradeSnap={continuousSnap}
            tradeLoading={false}
            regSummary={summary}
            regItems={makeSeedListItems()}
          />
        </MemoryRouter>,
      ),
    );
    expect(contText).toContain("2026 年 1—3 月医疗器械月度进出口走势");
    expect(contText).toContain("2026 年 1—3 月累计进出口总额");
  });

  it("buildHomepageInsights 与 ClusterShowcase 注册统计全部来自 regSummary.all，不受 3 条卡片取样 regItems 限制", async () => {
    const { summary } = makeLargeRegDataset(235);
    const insights = buildHomepageInsights(null, summary);
    const regInsight = insights.find((i) => i.id === "ins-reg-structure")!;
    expect(regInsight.title).toContain("235 项");
    expect(regInsight.title).toContain("235 家企业");
    expect(regInsight.title).toContain("医学影像（200 项）与手术机器人（35 项）");

    // ClusterShowcase 仅传入 3 条 regItems，但切换到「一、注册准入」后统计仍全量读取 regSummary.all
    const { container } = installInteractiveDomStub();
    const root = createRoot(container as unknown as Element);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter>
            <ClusterShowcase
              tradeSnap={null}
              tradeLoading={false}
              regSummary={summary}
              regItems={makeSeedListItems(3)}
            />
          </MemoryRouter>,
        );
      });

      const regTabBtn = container.findAll((n) => n.getAttribute("id") === "home-cluster-tab-registration")[0]!;
      await act(async () => {
        regTabBtn.dispatchEvent({ type: "click", bubbles: true });
      });

      const text = container.getAllText();
      expect(text).toContain("235 项");
      expect(text).toContain("235 家企业");
      expect(text).toContain("境内 225 项、进口 10 项");
      expect(text).toContain("医学影像与手术机器人数量居前");
      expect(text).toContain("上海市、安徽省等地");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

describe("PR #9 Round 2 任务 3：离线 demo-api 同构升级（r1/r2/r3/r4、月报版本隔离、退库搜索过滤、summary.all）", () => {
  it("海关月报仅列 r4/r3 版本且拒绝 r1/r2 历史回放；YoY 历史回放仅支持 r4/r3；退库统计从 /api/search 彻底剔除并保留直链归档", async () => {
    // 1. 月报版本列表不含 r1/r2，仅列 r4/r3
    const briefVerRes = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING/versions");
    expect(briefVerRes.status).toBe(200);
    const briefVers = (await briefVerRes.json()) as StatisticVersionsResponse;
    expect(briefVers.latest_version).toBe("2026-10.20bd2985.r4");
    expect(briefVers.items.map((v) => v.version)).toEqual([
      "2026-10.20bd2985.r4",
      "2026-10.20bd2985.r3",
      "2025-12.11111111.r4",
      "2025-12.11111111.r3",
    ]);

    // 列表接口中月报的 versions 同样不含 r1/r2
    const listRes = await demoFetch("/api/statistics?form=briefing");
    const listPage = (await listRes.json()) as StatisticListPage;
    const briefListItem = listPage.items.find((i) => i.statistic_id === "STAT-TRD-MONTHLY-BRIEFING");
    expect(briefListItem?.versions?.map((v) => v.version)).toEqual([
      "2026-10.20bd2985.r4",
      "2026-10.20bd2985.r3",
      "2025-12.11111111.r4",
      "2025-12.11111111.r3",
    ]);

    // 月报请求 r4/r3 历史快照成功且内容独立，请求 r1/r2 返回 404
    const briefHistR4 = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=2025-12.11111111.r4");
    expect(briefHistR4.status).toBe(200);
    const briefHistR4Body = (await briefHistR4.json()) as StatisticDetailResponse;
    expect(briefHistR4Body.is_historical_version).toBe(true);
    expect(briefHistR4Body.statistic.version).toBe("2025-12.11111111.r4");
    expect(briefHistR4Body.statistic.title).toBe("2025 年 12 月医疗器械进出口简报");
    expect(briefHistR4Body.statistic.subtitle).toBe("");

    const briefHistR3 = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=2025-12.11111111.r3");
    expect(briefHistR3.status).toBe(200);
    const briefHistBody = (await briefHistR3.json()) as StatisticDetailResponse;
    expect(briefHistBody.is_historical_version).toBe(true);
    expect(briefHistBody.statistic.version).toBe("2025-12.11111111.r3");
    expect(briefHistBody.statistic.title).toBe("2025 年 12 月中国医疗器械海关进出口运行监测简报");
    expect(briefHistBody.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号月度统计汇总");

    const briefR2 = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=2026-10.20bd2985.r2");
    expect(briefR2.status).toBe(404);
    const briefR1 = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=2026-10.20bd2985");
    expect(briefR1.status).toBe(404);

    // 2. YoY 历史 ?v= 回放区分 r4/r3（200）与 r1/r2（404）
    const yoyR4 = await demoFetch("/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=2026-10.20bd2985.r4");
    expect(yoyR4.status).toBe(200);
    const yoyR3 = await demoFetch("/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=2026-10.20bd2985.r3");
    expect(yoyR3.status).toBe(200);
    const yoyR3Body = (await yoyR3.json()) as StatisticDetailResponse;
    expect(yoyR3Body.statistic.title).toBe("中国医疗器械海关出口额年度同比增速走势");
    expect(yoyR3Body.statistic.subtitle).toBe("完整年度同口径医疗器械海关出口额同比增速 · 单位：%");
    const yoyR2 = await demoFetch("/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=2026-10.20bd2985.r2");
    expect(yoyR2.status).toBe(404);
    const yoyR1 = await demoFetch("/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=2026-10.20bd2985");
    expect(yoyR1.status).toBe(404);

    // 3. /api/search 彻底屏蔽退库统计（精确 ID、slug 与完整标题均不命中）
    const retiredMri = V2_RETIRED_STATISTIC_SNAPSHOTS.find(
      (s) => s.statistic_id === "STAT-MKT-MRI-PROCUREMENT",
    )!;
    expect(retiredMri).toBeDefined();

    for (const q of [retiredMri.statistic_id, retiredMri.slug, retiredMri.title]) {
      const sRes = await demoFetch(`/api/search?q=${encodeURIComponent(q)}&limit=30`);
      expect(sRes.status).toBe(200);
      const sBody = (await sRes.json()) as GlobalSearchResult;
      expect(sBody.v2_hits?.some((h) => h.id === "STAT-MKT-MRI-PROCUREMENT")).toBe(false);
    }

    // 保留只读归档直链
    const archiveRes = await demoFetch("/api/statistics/STAT-MKT-MRI-PROCUREMENT");
    expect(archiveRes.status).toBe(200);
    const archiveBody = (await archiveRes.json()) as StatisticDetailResponse;
    expect(archiveBody.is_retired_archive).toBe(true);

    // 4. /api/registrations/summary 返回 all 与全量分面字段
    const regSumRes = await demoFetch("/api/registrations/summary");
    expect(regSumRes.status).toBe(200);
    const regSum = (await regSumRes.json()) as RegSummaryResponse;
    expect(regSum.all.total).toBe(REG_SEED_SPECIAL_REVIEWS.length);
    expect(regSum.all.unique_applicants).toBeGreaterThan(0);
    expect(regSum.all.domestic_count + regSum.all.import_count).toBe(regSum.all.total);
    expect(regSum.all.by_category.length).toBeGreaterThan(0);
    expect(regSum.all.by_region.length).toBeGreaterThan(0);
  }, 15_000);
});

describe("PR #9 Round 2 任务 4：inline-demo.mjs 全量内联 /images/enterprises/ 地图与 SVG", () => {
  it("inlinePublicProductImages 同步内联 world-map-base.jpg、big100/*.svg 与 cn-listed/* 为 data URI", async () => {
    const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");
    const enterpriseDir = path.join(publicDir, "images", "enterprises");
    const enterpriseFiles = listFilesRecursively(enterpriseDir).map((full) =>
      path.relative(publicDir, full).replace(/\\/g, "/"),
    );

    expect(enterpriseFiles).toContain("images/enterprises/world-map-base.jpg");
    expect(enterpriseFiles.some((f) => f.startsWith("images/enterprises/big100/") && f.endsWith(".svg"))).toBe(true);
    expect(enterpriseFiles.some((f) => f.startsWith("images/enterprises/cn-listed/"))).toBe(true);

    const inlineDemoPath = "../scripts/inline-demo.mjs";
    const mod = (await import(/* @vite-ignore */ inlineDemoPath)) as {
      inlinePublicProductImages: (code: string, baseDir?: string) => string;
    };

    const sampleBundle = enterpriseFiles.map((f) => `"/${f}"`).join(",");
    const inlined = mod.inlinePublicProductImages(sampleBundle, publicDir);

    expect(inlined).not.toContain("/images/enterprises/");
    expect(inlined).toContain("data:image/jpeg;base64,");
    expect(inlined).toContain("data:image/svg+xml;base64,");
  });
});

describe("PR #9 Round 2 任务 5：V3_CLUSTER_SEQ_MAP 与 SYSTEM_INDICATORS 全覆盖交叉校验", () => {
  it("SYSTEM_INDICATORS 全部 33 项三级指标均落在 V3_CLUSTER_SEQ_MAP 对应一级簇内（含 21 / 22 / 32）", () => {
    const sectionIdByName = new Map(LEVEL1_SECTIONS.map((s) => [s.name, s.id]));

    expect(V3_CLUSTER_SEQ_MAP["l1-ent"]).toContain("21");
    expect(V3_CLUSTER_SEQ_MAP["l1-ent"]).toContain("22");
    expect(V3_CLUSTER_SEQ_MAP["l1-pol"]).toContain("32");

    for (const ind of SYSTEM_INDICATORS) {
      const clusterId = sectionIdByName.get(ind.level1);
      expect(clusterId, `未找到 ${ind.seq} 对应的一级簇 ${ind.level1}`).toBeDefined();
      const seqs = V3_CLUSTER_SEQ_MAP[clusterId!] ?? [];
      expect(seqs, `${ind.seq}（${ind.name}）缺失于 V3_CLUSTER_SEQ_MAP[${clusterId}]`).toContain(ind.seq);
    }
  });
});
