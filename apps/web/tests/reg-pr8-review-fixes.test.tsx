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
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
  type RegSpecialReviewListResponse,
} from "@mdes/shared";
import { queryKeys } from "../src/lib/api/queries";
import { getMapper } from "../src/lib/import-mappers";
import {
  parseRegImportJsonText,
  RegJsonImportFlow,
} from "../src/pages/admin/reg-json-import";
import RegistrationsQueryPage from "../src/pages/registrations";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
    disabled = false;
    selected = false;
    defaultSelected = false;
    oninput = null;
    onchange = null;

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
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
      if (k === "disabled") this.disabled = false;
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
        defaultPrevented: false,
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
    HTMLSelectElement: StubNode,
    HTMLInputElement: StubNode,
    HTMLTextAreaElement: StubNode,
    HTMLButtonElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    Event: globalThis.Event,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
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
  vi.stubGlobal("location", {
    href: "http://localhost/admin/import",
    pathname: "/admin/import",
    search: "",
    hash: "",
  });
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLFormElement", StubNode);
  vi.stubGlobal("HTMLSelectElement", StubNode);
  vi.stubGlobal("HTMLTextAreaElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container };
}

describe("Goal C1：RegJsonImportFlow 禁止静默丢弃非法分段字段", () => {
  it("当 bundle JSON 中 source_docs 非数组时明确报错且不返回删减后的 payload", () => {
    const raw = JSON.stringify({
      target: "bundle",
      source_docs: { doc_id: "x" },
      udi_items: [REG_SEED_MRI_UDI[0]!],
    });
    const res = parseRegImportJsonText(raw, "special_reviews", "fallback.json");
    expect(res.ok).toBe(false);
    expect(res.payload).toBeNull();
    expect(res.error).toContain("source_docs");
  });

  it("当 special_reviews、udi_items 或 target 非法时逐一拒绝并指出具体字段", () => {
    const badReviews = parseRegImportJsonText(
      JSON.stringify({ target: "special_reviews", special_reviews: "bad" }),
      "special_reviews",
      "f.json",
    );
    expect(badReviews.ok).toBe(false);
    expect(badReviews.payload).toBeNull();
    expect(badReviews.error).toContain("special_reviews");

    const badUdi = parseRegImportJsonText(
      JSON.stringify({ target: "udi", udi_items: 123 }),
      "udi",
      "f.json",
    );
    expect(badUdi.ok).toBe(false);
    expect(badUdi.payload).toBeNull();
    expect(badUdi.error).toContain("udi_items");

    const badTarget = parseRegImportJsonText(
      JSON.stringify({ target: "unknown_target", udi_items: [REG_SEED_MRI_UDI[0]!] }),
      "udi",
      "f.json",
    );
    expect(badTarget.ok).toBe(false);
    expect(badTarget.payload).toBeNull();
    expect(badTarget.error).toContain("target");

    const multiBad = parseRegImportJsonText(
      JSON.stringify({ target: "bundle", source_docs: null, udi_items: { bad: true } }),
      "bundle",
      "f.json",
    );
    expect(multiBad.ok).toBe(false);
    expect(multiBad.payload).toBeNull();
    expect(multiBad.error).toContain("source_docs");
    expect(multiBad.error).toContain("udi_items");
  });

  it("合法的 bundle、special_reviews 与 udi JSON 仍正常解析且保留全部分段", () => {
    const bundleRes = parseRegImportJsonText(
      JSON.stringify({
        target: "bundle",
        filename: "bundle_ok.json",
        source_docs: [REG_SEED_SOURCE_DOCS[0]!],
        special_reviews: [REG_SEED_SPECIAL_REVIEWS[0]!],
        udi_items: [REG_SEED_MRI_UDI[0]!],
      }),
      "special_reviews",
      "fallback.json",
    );
    expect(bundleRes.ok).toBe(true);
    expect(bundleRes.payload?.target).toBe("bundle");
    expect(bundleRes.payload?.filename).toBe("bundle_ok.json");
    expect(bundleRes.payload?.source_docs).toHaveLength(1);
    expect(bundleRes.payload?.special_reviews).toHaveLength(1);
    expect(bundleRes.payload?.udi_items).toHaveLength(1);

    const reviewsRes = parseRegImportJsonText(
      JSON.stringify({
        target: "special_reviews",
        source_docs: [REG_SEED_SOURCE_DOCS[0]!],
        special_reviews: [REG_SEED_SPECIAL_REVIEWS[0]!],
      }),
      "special_reviews",
      "fallback_reviews.json",
    );
    expect(reviewsRes.ok).toBe(true);
    expect(reviewsRes.payload?.target).toBe("special_reviews");
    expect(reviewsRes.payload?.filename).toBe("fallback_reviews.json");
    expect(reviewsRes.payload?.udi_items).toBeUndefined();

    const udiRes = parseRegImportJsonText(
      JSON.stringify({
        udi_items: [REG_SEED_MRI_UDI[0]!],
      }),
      "udi",
      "fallback_udi.json",
    );
    expect(udiRes.ok).toBe(true);
    expect(udiRes.payload?.target).toBe("udi");
    expect(udiRes.payload?.udi_items).toHaveLength(1);
  });

  it("表单输入含非法 source_docs 的 bundle JSON 时在 UI 展示错误提示并同时禁用 dry_run 与原子写入", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { container } = installInteractiveDomStub();
    const qc = createTestQueryClient();
    const mapper = getMapper("02")!;
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={["/admin/import?seq=02"]}>
              <RegJsonImportFlow mapper={mapper} step={1} setStep={() => {}} onReset={() => {}} />
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });

      const textarea = container.findAll(
        (n) => n.tagName === "TEXTAREA" && n.getAttribute("aria-label") === "解析 JSON 内容",
      )[0]!;
      expect(textarea).toBeDefined();

      const malformedJson = JSON.stringify({
        target: "bundle",
        source_docs: { bad: true },
        udi_items: [REG_SEED_MRI_UDI[0]!],
      });

      await act(async () => {
        const valueSetter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(textarea), "value")?.set;
        if (valueSetter) {
          valueSetter.call(textarea, malformedJson);
        } else {
          textarea.value = malformedJson;
        }
        textarea.dispatchEvent({ type: "input", bubbles: true });
        textarea.dispatchEvent({ type: "change", bubbles: true });
      });

      const text = container.getAllText();
      expect(text).toContain("source_docs");

      const dryRunBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("预检校验（dry_run）"),
      )[0]!;
      const commitBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("确认原子写入"),
      )[0]!;

      expect(dryRunBtn.disabled).toBe(true);
      expect(commitBtn.disabled).toBe(true);

      // 即使尝试派发 click，也绝不触发网络请求
      await act(async () => {
        dryRunBtn.dispatchEvent({ type: "click", bubbles: true });
        commitBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function makeSyntheticPriorityItems(count: number): RegSpecialReviewListItem[] {
  const base = REG_SEED_SPECIAL_REVIEWS.find((r) => r.channel_type === "priority")!;
  const baseDoc = REG_SEED_SOURCE_DOCS.find((d) => d.doc_id === base.primary_doc_id)!;
  return Array.from({ length: count }, (_, idx) => {
    const seq = String(idx + 1).padStart(4, "0");
    return {
      ...base,
      id: `priority:CQZ25${seq}`,
      acceptance_or_batch_no: `CQZ25${seq}`,
      product_name: `优先审批合成器械 #${idx + 1}`,
      applicant_name: `测试医疗企业 ${idx + 1}`,
      reg_no: idx % 3 === 0 ? `国械注准2025306${seq}` : null,
      review_stage: idx % 3 === 0 ? "approved" : idx % 3 === 1 ? "under_review" : "publicized",
      approval_year: idx % 3 === 0 ? 2025 : null,
      approval_date: idx % 3 === 0 ? "2025-09-01" : null,
      primary_doc_summary: {
        doc_id: baseDoc.doc_id,
        doc_type: baseDoc.doc_type,
        title: baseDoc.title,
        source_org: baseDoc.source_org,
        source_url: baseDoc.source_url,
        published_date: baseDoc.published_date,
      },
      review_report_summary: null,
    };
  });
}

function makeOffPageFocusDetail(): RegSpecialReviewDetail {
  const base = REG_SEED_SPECIAL_REVIEWS.find((r) => r.channel_type === "priority")!;
  const primaryDoc = REG_SEED_SOURCE_DOCS.find((d) => d.doc_id === base.primary_doc_id)!;
  const reportDoc = REG_SEED_SOURCE_DOCS.find((d) => d.doc_type === "cmde_review_report_pdf")!;
  return {
    item: {
      ...base,
      id: "priority:CQZ9999999",
      acceptance_or_batch_no: "CQZ9999999",
      product_name: "第105条深链高场磁共振介入导航系统",
      applicant_name: "深链测试医疗科技有限公司",
      enterprise_slug: null,
      region: "浙江",
      review_stage: "approved",
      approval_year: 2026,
      approval_date: "2026-08-18",
      reg_no: "国械注准20263069999",
      reason_or_highlight: "列入国家科技重大专项且位于第 3 页第 105 行，用于验证跨页深链独立拉取。",
      primary_doc_id: primaryDoc.doc_id,
      review_report_doc_id: reportDoc.doc_id,
    },
    primary_doc: primaryDoc,
    review_report_doc: reportDoc,
    linked_udi: [],
  };
}

describe("Goal C2：RegistrationsQueryPage 真实服务端 total/offset 分页与跨页深链独立加载", () => {
  it("当 API 返回 total=125（当前页 50 条）且 ?id 指向第 105 条不在当前页的记录时，准确展示 125 条总数、第 1 / 3 页分页与深链详情面板", () => {
    const qc = createTestQueryClient();
    const page1Items = makeSyntheticPriorityItems(50);
    const focusDetail = makeOffPageFocusDetail();

    const page1Resp: RegSpecialReviewListResponse = {
      items: page1Items,
      total: 125,
      limit: 50,
      offset: 0,
      scope_notice: REG_SCOPE_NOTICE,
    };

    qc.setQueryData(
      queryKeys.regSpecialReviews({
        channel: "priority",
        limit: 50,
        offset: 0,
      }),
      page1Resp,
    );
    qc.setQueryData(queryKeys.regSpecialReviewDetail("priority:CQZ9999999"), focusDetail);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="tab=priority&id=priority:CQZ9999999">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=priority&id=priority%3ACQZ9999999"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 1. 匹配总数必须显示 API 的真实 total=125，而非当前页 50
    expect(text).toContain("匹配 125 条记录");
    expect(text).not.toContain("匹配 50 条记录");

    // 2. 分页导航显示 第 1 / 3 页 与 上一页 / 下一页
    expect(html).toContain('data-testid="special-reviews-pagination"');
    expect(text).toContain("第 1 / 3 页");
    expect(text).toContain("共 125 条");
    expect(text).toContain("下一页");

    // 3. 第 105 条深链记录虽不在当前 50 条列表中，仍独立渲染完整详情面板（含标题、受理号、申报企业、地区、审评报告与原件链接）
    expect(html).toContain('data-testid="focused-special-review-panel"');
    expect(html).toContain('data-testid="special-review-detail-priority:CQZ9999999"');
    expect(text).toContain("第105条深链高场磁共振介入导航系统");
    expect(text).toContain("CQZ9999999");
    expect(text).toContain("深链测试医疗科技有限公司");
    expect(text).toContain("浙江");
    expect(text).toContain("列入国家科技重大专项且位于第 3 页第 105 行");
    expect(text).toContain("打开审评报告 PDF");
    expect(text).toContain("查看官方原件");
  });

  it("点击下一页使用真实 offset=50 请求第 2 页，切换筛选后重置回第 1 页，且可关闭跨页深链定位面板", async () => {
    const all125 = makeSyntheticPriorityItems(125);
    const focusDetail = makeOffPageFocusDetail();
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
      if (url.pathname === "/api/registrations/special-reviews/priority%3ACQZ9999999") {
        return new Response(JSON.stringify(focusDetail), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname === "/api/registrations/special-reviews") {
        const stage = url.searchParams.get("stage");
        const limit = Number(url.searchParams.get("limit") ?? "50");
        const offset = Number(url.searchParams.get("offset") ?? "0");
        const filtered = stage ? all125.filter((i) => i.review_stage === stage) : all125;
        const resp: RegSpecialReviewListResponse = {
          items: filtered.slice(offset, offset + limit),
          total: filtered.length,
          limit,
          offset,
          scope_notice: REG_SCOPE_NOTICE,
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), { status: 404 });
    });

    vi.stubGlobal("fetch", mockFetch);

    const { container } = installInteractiveDomStub();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const root = createRoot(container as unknown as Element);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter hasMemory searchParams="tab=priority&id=priority:CQZ9999999">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=priority&id=priority%3ACQZ9999999"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });

      // 初始第 1 页：请求 limit=50&offset=0，并渲染跨页深链面板
      expect(requestedUrls.some((u) => u.includes("/api/registrations/special-reviews?") && u.includes("limit=50") && u.includes("offset=0"))).toBe(true);
      expect(requestedUrls.some((u) => u.includes("/api/registrations/special-reviews/priority%3ACQZ9999999"))).toBe(true);
      expect(container.getAllText()).toContain("第 1 / 3 页");
      expect(container.getAllText()).toContain("第105条深链高场磁共振介入导航系统");
      expect(container.getAllText()).toContain("优先审批合成器械 #1");
      expect(container.getAllText()).not.toContain("优先审批合成器械 #51");

      // 点击「关闭定位」清除跨页深链面板
      const closeFocusBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("关闭定位"),
      )[0]!;
      expect(closeFocusBtn).toBeDefined();
      await act(async () => {
        closeFocusBtn.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 40));
      });
      expect(
        container.findAll((n) => n.getAttribute("data-testid") === "focused-special-review-panel"),
      ).toHaveLength(0);

      // 点击「下一页」拉取 offset=50
      const nextPageBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("下一页"),
      )[0]!;
      expect(nextPageBtn).toBeDefined();
      await act(async () => {
        nextPageBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(requestedUrls.some((u) => u.includes("/api/registrations/special-reviews?") && u.includes("limit=50") && u.includes("offset=50"))).toBe(true);
      expect(container.getAllText()).toContain("第 2 / 3 页");
      expect(container.getAllText()).toContain("优先审批合成器械 #51");
      expect(container.getAllText()).not.toContain("优先审批合成器械 #1 ");

      // 在第 2 页点击「公示中」筛选，page 必须自动重置回第 1 页（offset=0）
      const publicizedBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-pressed") !== null && n.getAllText().includes("公示中"),
      )[0]!;
      expect(publicizedBtn).toBeDefined();
      await act(async () => {
        publicizedBtn.dispatchEvent({ type: "click", bubbles: true });
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(
        requestedUrls.some(
          (u) => u.includes("stage=publicized") && u.includes("offset=0"),
        ),
      ).toBe(true);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});
