import { readdirSync } from "node:fs";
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
  REG_SEED_SPECIAL_REVIEWS,
  type RegSpecialReviewListResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
import RegistrationsQueryPage from "../src/pages/registrations";
import { buildMonthlyTrendWithGrowth } from "../src/pages/trade/trade-chart-options";
import { renderTradeReportChartsFromSnapshot } from "../src/pages/trade/trade-report-export";
import { LiveTradeView } from "../src/pages/trade/live-trade-view";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    setUserValue(v: string) {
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
    clientWidth = 520;
    clientHeight = 320;
    getBoundingClientRect() {
      return { width: 520, height: 320, top: 0, left: 0, right: 520, bottom: 320 };
    }
    getContext() {
      return {
        font: "",
        measureText: (t: string) => ({ width: String(t).length * 7 }),
      };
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

  const docListeners = new Map<string, Set<(e: unknown) => void>>();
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
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLSelectElement: StubNode,
    HTMLInputElement: StubNode,
    HTMLTextAreaElement: StubNode,
    HTMLButtonElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    Event: globalThis.Event,
    location: { href: "http://localhost/regulation/registrations", origin: "http://localhost", pathname: "/regulation/registrations", search: "", hash: "" },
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
    navigator: { clipboard: { writeText: vi.fn() } },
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

describe("PR #9 P1-2：全部通道检索有效常规/新导入注册证号不误跳旧证书目录", () => {
  it("无 tab 参数检索已收录的常规注册证号 国械注准20223061555 时停留在三通道工作台并命中记录", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="q=国械注准20223061555">
          <MemoryRouter initialEntries={["/regulation/registrations?q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061555"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    expect(html).toContain('data-testid="reg-channel-compare-table"');
    expect(text).toContain("内窥镜用超声诊断设备");
    expect(text).toContain("深圳开立");
    expect(text).toContain("共 1 条");
  });

  it("在默认全部通道工作台内检索任意有效注册证号（含非静态种子的新导入证号）时保留 tab=all 并请求工作台接口", async () => {
    const summaryResp = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);
    const requestedUrls: string[] = [];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(rawUrl);
      const url = new URL(rawUrl, "http://localhost");
      if (url.pathname === "/api/registrations/summary") {
        return new Response(JSON.stringify(summaryResp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const q = url.searchParams.get("q") ?? "";
        const resp: RegSpecialReviewListResponse = {
          items:
            q === "国械注准20263068888"
              ? [
                  {
                    id: "regular:国械注准20263068888",
                    channel_type: "regular",
                    v3_seq: "01",
                    indicator_id: "REG-012" as const,
                    acceptance_or_batch_no: "国械注准20263068888",
                    apply_year: 2026,
                    apply_or_publicity_date: "2026-06-15",
                    product_name: "新导入光子计数CT系统",
                    product_category: "医学影像",
                    applicant_name: "测试高端医疗股份有限公司",
                    enterprise_slug: null,
                    region: "上海",
                    review_stage: "approved",
                    approval_year: 2026,
                    approval_date: "2026-06-15",
                    reg_no: "国械注准20263068888",
                    reason_or_highlight: "新导入三类常规注册证。",
                    primary_doc_id: "doc:nmpa-reg:国械注准20263068888",
                    review_report_doc_id: null,
                    batch_id: null,
                    updated_at: "2026-06-15T00:00:00.000Z",
                    primary_doc_summary: {
                      doc_id: "doc:nmpa-reg:国械注准20263068888",
                      doc_type: "nmpa_reg_cert",
                      title: "测试批件",
                      source_org: "NMPA",
                      source_url: "https://www.nmpa.gov.cn/",
                      published_date: "2026-06-15",
                    },
                    review_report_summary: null,
                  },
                ]
              : [],
          total: q === "国械注准20263068888" ? 1 : 0,
          limit: 20,
          offset: 0,
          scope_notice: REG_SCOPE_NOTICE,
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ items: [], total: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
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
        await new Promise((r) => setTimeout(r, 40));
      });

      const searchInput = container.findAll(
        (n) => n.tagName === "INPUT" && (n.getAttribute("aria-label") ?? "").includes("按产品名"),
      )[0]!;
      expect(searchInput).toBeDefined();

      await act(async () => {
        searchInput.setUserValue("国械注准20263068888");
        searchInput.dispatchEvent({ type: "input", bubbles: true });
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 220));
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });

      // 仍停留在三通道工作台，没有误跳到旧证书目录
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-channel-compare-table")).toHaveLength(1);
      expect(container.getAllText()).toContain("新导入光子计数CT系统");
      expect(
        requestedUrls.some(
          (u) =>
            u.includes("/api/registrations/special-reviews?") &&
            u.includes(encodeURIComponent("国械注准20263068888")),
        ),
      ).toBe(true);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

function makeSyntheticApprovedItems(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const regNo = `国械注准2026306${String(n).padStart(4, "0")}`;
    return {
      id: `regular:${regNo}`,
      channel_type: "regular" as const,
      v3_seq: "01" as const,
      indicator_id: "REG-012" as const,
      acceptance_or_batch_no: regNo,
      apply_year: 2026,
      apply_or_publicity_date: "2026-06-01",
      product_name: `测试获批器械#${n}`,
      product_category: "医学影像",
      applicant_name: `测试企业${n}有限公司`,
      enterprise_slug: null,
      region: "上海",
      review_stage: "approved" as const,
      approval_year: 2026,
      approval_date: "2026-06-01",
      reg_no: regNo,
      reason_or_highlight: `常规第三类获批样本 #${n}`,
      primary_doc_id: `doc:nmpa-reg:${regNo}`,
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-06-01T00:00:00.000Z",
      primary_doc_summary: {
        doc_id: `doc:nmpa-reg:${regNo}`,
        doc_type: "nmpa_reg_cert" as const,
        title: `批件 #${n}`,
        source_org: "NMPA" as const,
        source_url: "https://www.nmpa.gov.cn/",
        published_date: "2026-06-01",
      },
      review_report_summary: null,
    };
  });
}

describe("PR #9 P1-1 & P2-3（导出部分）：筛选 CSV 与专题简报翻页取齐全部匹配记录", () => {
  it("筛选 stage=approved（共 26 条）在第 1 页与第 2 页点击导出 CSV，均必须导出全部 26 条而非仅当前页 20/6 条", async () => {
    const approved26 = makeSyntheticApprovedItems(26);
    const summaryResp = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);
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
        return new Response(JSON.stringify(summaryResp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const stage = url.searchParams.get("stage");
        const limit = Number(url.searchParams.get("limit") ?? "20");
        const offset = Number(url.searchParams.get("offset") ?? "0");
        const source = stage === "approved" ? approved26 : approved26;
        const resp: RegSpecialReviewListResponse = {
          items: source.slice(offset, offset + limit),
          total: source.length,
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

    // 验证第 2 页（仅显示 6 条）点击导出仍取齐全部 26 条
    const { container } = installInteractiveDomStub();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter hasMemory searchParams="stage=approved&page=2">
              <MemoryRouter initialEntries={["/regulation/registrations?stage=approved&page=2"]}>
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
      expect(csvBtn).toBeDefined();
      await act(async () => {
        csvBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 60));
      });

      expect(capturedBlobs).toHaveLength(1);
      const csvText = await capturedBlobs[0]!.text();
      expect(csvText).toContain("共 26 条");
      expect(csvText).toContain("测试获批器械#1,");
      expect(csvText).toContain("测试获批器械#26,");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("当通道总记录数超过 200 条（如 235 条）时，下载专题分析简报必须翻页拉齐全部 235 条", async () => {
    const all235 = makeSyntheticApprovedItems(235);
    const summaryResp = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);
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
        return new Response(JSON.stringify(summaryResp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const limit = Math.min(200, Number(url.searchParams.get("limit") ?? "20"));
        const offset = Number(url.searchParams.get("offset") ?? "0");
        const resp: RegSpecialReviewListResponse = {
          items: all235.slice(offset, offset + limit),
          total: all235.length,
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

      expect(capturedBlobs).toHaveLength(1);
      const htmlText = await capturedBlobs[0]!.text();
      expect(htmlText).toContain("测试获批器械#1");
      expect(htmlText).toContain("测试获批器械#235");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

describe("PR #9 P2-1：贸易月度总额同比优先使用后端同组可比口径 totalYoyPct", () => {
  it("后端提供同组可比 totalYoyPct=50 时不被全口径加权公式改算成 10；显式 null 保持 null；旧快照缺省字段保留回退", () => {
    const snap = {
      status: "published",
      period: "2025-03",
      source: "china_customs",
      dictVersion: "202601",
      releaseId: "00000000-0000-4000-8000-000000000001",
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2025-01", "2025-02", "2025-03"],
      coverage: {
        months: ["2025-01", "2025-02", "2025-03"],
        expectedMonths: 3,
        coveredMonths: 3,
        applicableHs8Count: 2,
        notApplicableHs8Count: 0,
      },
      totals: {
        importUsd: 100,
        exportUsd: 100,
        totalUsd: 200,
        balanceUsd: 0,
        importYoyPct: 0,
        exportYoyPct: 0,
        totalYoyPct: 0,
      },
      concentration: {
        import: { cr1: null, cr3: null, cr5: null, hhi: null, partnerCount: 0 },
        export: { cr1: null, cr3: null, cr5: null, hhi: null, partnerCount: 0 },
      },
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
      trend: [
        // 含新增不可比税号：可比总额同比为 50%，而非 deriveTotalYoyPct(200, 900, 100, 0) ≈ 10%
        {
          period: "2025-01",
          importUsd: 900,
          exportUsd: 200,
          balanceUsd: -700,
          importYoyPct: 0,
          exportYoyPct: 100,
          totalYoyPct: 50,
          isPartial: false,
        },
        // 后端显式返回 null 时不得被推导成非空值
        {
          period: "2025-02",
          importUsd: 100,
          exportUsd: 100,
          balanceUsd: 0,
          importYoyPct: 10,
          exportYoyPct: 20,
          totalYoyPct: null,
          isPartial: false,
        },
        // 旧快照未带 totalYoyPct（undefined）时保留兼容回退
        {
          period: "2025-03",
          importUsd: 100,
          exportUsd: 100,
          balanceUsd: 0,
          importYoyPct: 0,
          exportYoyPct: 0,
          isPartial: false,
        },
      ],
      annualTrend: [],
      sourceBatches: [],
    } as unknown as TradeOverviewPublished;

    const pts = buildMonthlyTrendWithGrowth(snap);
    expect(pts[0]?.totalYoyPct).toBe(50);
    expect(pts[1]?.totalYoyPct).toBeNull();
    expect(pts[2]?.totalYoyPct).toBe(0);
  });
});

describe("PR #9 P2-4：贸易专题分析简报遵循用户选中的月度增速指标（进口 / 总额）", () => {
  const sampleMonthlySnap = {
    status: "published",
    period: "2025-02",
    source: "china_customs",
    dictVersion: "202601",
    releaseId: "00000000-0000-4000-8000-000000000002",
    units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
    availablePeriods: ["2025-01", "2025-02"],
    coverage: {
      months: ["2025-01", "2025-02"],
      expectedMonths: 2,
      coveredMonths: 2,
      applicableHs8Count: 1,
      notApplicableHs8Count: 0,
    },
    totals: {
      importUsd: 20_000_000,
      exportUsd: 40_000_000,
      totalUsd: 60_000_000,
      balanceUsd: 20_000_000,
      importYoyPct: 12,
      exportYoyPct: 8,
      totalYoyPct: 9.3,
    },
    concentration: {
      import: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500, partnerCount: 5 },
      export: { cr1: 35, cr3: 75, cr5: 90, hhi: 2100, partnerCount: 5 },
    },
    categories: [
      {
        categoryId: "cat-1",
        category: "医学影像设备",
        importUsd: 20_000_000,
        exportUsd: 40_000_000,
        balanceUsd: 20_000_000,
        importSharePct: 100,
        exportSharePct: 100,
        importYoyPct: 12,
        exportYoyPct: 8,
        importConcentration: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500, partnerCount: 5 },
        exportConcentration: { cr1: 35, cr3: 75, cr5: 90, hhi: 2100, partnerCount: 5 },
        topImportPartners: ["美国"],
        topExportPartners: ["美国"],
      },
    ],
    partners: [
      {
        partnerCode: "US",
        partnerName: "美国",
        importUsd: 10_000_000,
        exportUsd: 15_000_000,
        importSharePct: 50,
        exportSharePct: 37.5,
      },
    ],
    regimes: [{ regimeCode: "10", regimeName: "一般贸易", importUsd: 20_000_000, exportUsd: 40_000_000, importSharePct: 100, exportSharePct: 100 }],
    regions: [{ regionCode: "4403", regionName: "广东深圳", importUsd: 20_000_000, exportUsd: 40_000_000, importSharePct: 100, exportSharePct: 100 }],
    hsItems: [],
    trend: [
      { period: "2025-01", importUsd: 18_000_000, exportUsd: 38_000_000, balanceUsd: 20_000_000, importYoyPct: 10, exportYoyPct: 6, totalYoyPct: 7.3, isPartial: false },
      { period: "2025-02", importUsd: 20_000_000, exportUsd: 40_000_000, balanceUsd: 20_000_000, importYoyPct: 12, exportYoyPct: 8, totalYoyPct: 9.3, isPartial: false },
    ],
    annualTrend: [],
    sourceBatches: [],
  } as unknown as TradeOverviewPublished;

  it("renderTradeReportChartsFromSnapshot 传入 growthMetric='import' 与 'total' 时输出对应图例而非默认出口", async () => {
    const importCharts = await renderTradeReportChartsFromSnapshot(sampleMonthlySnap, {
      trendMode: "monthly",
      growthMetric: "import",
    });
    expect(importCharts.trendSvg).toContain("进口同比(%)");
    expect(importCharts.trendSvg).not.toContain("出口同比(%)");

    const totalCharts = await renderTradeReportChartsFromSnapshot(sampleMonthlySnap, {
      trendMode: "monthly",
      growthMetric: "total",
    });
    expect(totalCharts.trendSvg).toContain("总额同比(%)");
    expect(totalCharts.trendSvg).not.toContain("出口同比(%)");
  }, 15_000);

  it("页面切换至「进口」增速后，页眉与研判区两个下载专题简报入口均导出进口增速折线", async () => {
    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlobs.push(obj as Blob);
      return "blob:mock-trade-report";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    const { container } = installInteractiveDomStub();
    const qc = createTestQueryClient();
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={["/trade?period=2025-02"]}>
              <LiveTradeView snap={sampleMonthlySnap} />
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });

      // 点击月度增速切换按钮「进口」
      const importMetricBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().trim() === "进口" && n.getAttribute("aria-pressed") !== null,
      )[0]!;
      expect(importMetricBtn).toBeDefined();
      await act(async () => {
        importMetricBtn.dispatchEvent({ type: "click", bubbles: true });
      });

      // 入口 1：页眉导出菜单 -> 下载专题分析简报
      const exportMenuBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-trade-export-menu")[0]!;
      await act(async () => {
        exportMenuBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      const topReportBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-export-trade-report")[0]!;
      await act(async () => {
        topReportBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 80));
      });

      // 入口 2：研判区下载简报菜单 -> 下载图文专题简报
      const briefMenuBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("下载简报"),
      )[0]!;
      expect(briefMenuBtn).toBeDefined();
      await act(async () => {
        briefMenuBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      const briefReportBtn = container.findAll((n) => n.getAttribute("data-testid") === "btn-download-briefing-report")[0]!;
      await act(async () => {
        briefReportBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 80));
      });

      expect(capturedBlobs).toHaveLength(2);
      const html1 = await capturedBlobs[0]!.text();
      const html2 = await capturedBlobs[1]!.text();
      expect(html1).toContain("进口同比(%)");
      expect(html1).not.toContain("出口同比(%)");
      expect(html2).toContain("进口同比(%)");
      expect(html2).not.toContain("出口同比(%)");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

describe("PR #9 P2-5：单文件离线演示脚本按实际 MIME 类型内联全部 PNG/JPG/WebP 产品图", () => {
  it("inlinePublicProductImages 覆盖 public/images/products 下全部 png/jpg/webp 图片且无遗漏路径", async () => {
    const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");
    const productFiles = readdirSync(path.join(publicDir, "images", "products"));
    expect(productFiles.some((f) => f.endsWith(".jpg"))).toBe(true);
    expect(productFiles.some((f) => f.endsWith(".webp"))).toBe(true);
    expect(productFiles.some((f) => f.endsWith(".png"))).toBe(true);

    const inlineDemoPath = "../scripts/inline-demo.mjs";
    const mod = (await import(/* @vite-ignore */ inlineDemoPath)) as {
      inlinePublicProductImages?: (code: string, baseDir?: string) => string;
    };
    expect(typeof mod.inlinePublicProductImages).toBe("function");

    const sampleBundle = productFiles.map((f) => `"/images/products/${f}"`).join(",");
    const inlined = mod.inlinePublicProductImages!(sampleBundle, publicDir);

    expect(inlined).not.toContain("/images/products/");
    expect(inlined).toContain("data:image/png;base64,");
    expect(inlined).toContain("data:image/jpeg;base64,");
    expect(inlined).toContain("data:image/webp;base64,");
  });
});
