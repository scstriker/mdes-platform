import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes, useLocation, type LoaderFunctionArgs, type RouteObject } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogDetailResponse,
  type CatalogPage,
  type Indicator,
  type Observation,
  type StatisticDetailResponse,
} from "@mdes/shared";
import {
  appRoutes,
  productsLegacyRedirectLoader,
  reportsLegacyRedirectLoader,
} from "../src/app/router";
import { queryKeys } from "../src/lib/api/queries";
import DesignPage from "../src/pages/design";
import { DataTab } from "../src/pages/indicator/data-tab";
import ProductsPage from "../src/pages/products";
import RegistrationsQueryPage from "../src/pages/registrations";
import ReportDetailPage from "../src/pages/report-detail";
import ReportsPage from "../src/pages/reports";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY, refetchOnWindowFocus: false },
    },
  });
}

function makeLoaderArgs(pathWithQuery: string): LoaderFunctionArgs {
  const fullUrl = `http://localhost${pathWithQuery}`;
  return {
    request: new Request(fullUrl),
    params: {},
    context: undefined,
    url: new URL(fullUrl),
    pattern: "",
  };
}

function installInteractiveDomStub(initialHash = "#/reports/mdes-2026q3-high-end-imaging-report") {
  const scrolledTargets: Array<{ id: string | null; options: unknown }> = [];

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
    selected = false;
    defaultSelected = false;

    constructor(tagName: string, ownerDoc: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDoc;
    }

    get value() {
      return this._value;
    }
    set value(v: string) {
      this._value = String(v);
    }
    get id() {
      return this.attributes.get("id") ?? "";
    }
    set id(v: string) {
      this.attributes.set("id", String(v));
    }
    get className() {
      return this.attributes.get("class") ?? "";
    }
    set className(v: string) {
      this.attributes.set("class", String(v));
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
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    getAttributeNames() {
      return Array.from(this.attributes.keys());
    }
    scrollIntoView(options?: unknown) {
      scrolledTargets.push({ id: this.getAttribute("id"), options });
    }
    focus() {
      (this.ownerDocument as Record<string, unknown>).activeElement = this;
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
    getElementById(id: string) {
      const root = doc.documentElement as StubNode | null;
      return root?.findAll((n) => n.getAttribute("id") === id)[0] ?? null;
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

  const locationObj = {
    href: `http://localhost/${initialHash}`,
    pathname: "/",
    search: "",
    hash: initialHash,
  };

  const win = {
    document: doc,
    location: locationObj,
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLSelectElement: StubNode,
    HTMLInputElement: StubNode,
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
  vi.stubGlobal("location", locationObj);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLFormElement", StubNode);
  vi.stubGlobal("HTMLSelectElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container, locationObj, scrolledTargets };
}

function collectLeafRoutes(nodes: RouteObject[]): RouteObject[] {
  const out: RouteObject[] = [];
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      out.push(...collectLeafRoutes(node.children));
    } else {
      out.push(node);
    }
  }
  return out;
}

describe("Batch 1 路由规范化、注册页衔接、HashRouter 锚点安全与后台链接收口", () => {
  it("productsLegacyRedirectLoader 将 channel=innov|reg|priority 规范化为 tab=innovation|cert|priority 并保留其余有效参数", () => {
    const innovRes = productsLegacyRedirectLoader(makeLoaderArgs("/products?channel=innov&q=%E8%81%94%E5%BD%B1")) as Response;
    expect(innovRes).toBeInstanceOf(Response);
    expect(innovRes.status).toBe(302);
    expect(innovRes.headers.get("Location")).toBe("/regulation/registrations?tab=innovation&q=%E8%81%94%E5%BD%B1");

    const regRes = productsLegacyRedirectLoader(
      makeLoaderArgs("/products?channel=reg&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141&region=%E4%B8%8A%E6%B5%B7"),
    ) as Response;
    expect(regRes).toBeInstanceOf(Response);
    expect(regRes.headers.get("Location")).toBe(
      "/regulation/registrations?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141&region=%E4%B8%8A%E6%B5%B7",
    );

    const priorityRes = productsLegacyRedirectLoader(
      makeLoaderArgs("/products?channel=priority&q=%E5%BF%83%E8%84%8F"),
    ) as Response;
    expect(priorityRes).toBeInstanceOf(Response);
    expect(priorityRes.headers.get("Location")).toBe("/regulation/registrations?tab=priority&q=%E5%BF%83%E8%84%8F");

    // ?channel=udi 仍留在 /products 展示磁共振 UDI-DI
    expect(productsLegacyRedirectLoader(makeLoaderArgs("/products?channel=udi&q=06971576830336"))).toBeNull();

    // 旧第三类首次注册查询词仍导向统计详情
    const statRes = productsLegacyRedirectLoader(
      makeLoaderArgs("/products?q=%E7%AC%AC%E4%B8%89%E7%B1%BB%E9%A6%96%E6%AC%A1%E6%B3%A8%E5%86%8C"),
    ) as Response;
    expect(statRes).toBeInstanceOf(Response);
    expect(statRes.headers.get("Location")).toBe("/statistics/STAT-REG-CLASS3-TREND");
  });

  it("reportsLegacyRedirectLoader 将 tab=guidelines 规范化为 /regulation/registrations?tab=guideline 并保留 q 等有效参数", () => {
    const gdRes = reportsLegacyRedirectLoader(
      makeLoaderArgs("/reports?tab=guidelines&q=%E7%A3%81%E5%85%B1%E6%8C%AF&region=%E5%85%A8%E5%9B%BD"),
    ) as Response;
    expect(gdRes).toBeInstanceOf(Response);
    expect(gdRes.status).toBe(302);
    expect(gdRes.headers.get("Location")).toBe(
      "/regulation/registrations?tab=guideline&q=%E7%A3%81%E5%85%B1%E6%8C%AF&region=%E5%85%A8%E5%9B%BD",
    );

    const gdBare = reportsLegacyRedirectLoader(makeLoaderArgs("/reports?tab=guidelines")) as Response;
    expect(gdBare.headers.get("Location")).toBe("/regulation/registrations?tab=guideline");

    const polRes = reportsLegacyRedirectLoader(makeLoaderArgs("/reports?tab=policies&q=%E5%88%9B%E6%96%B0")) as Response;
    expect(polRes.headers.get("Location")).toBe("/policies?q=%E5%88%9B%E6%96%B0");

    expect(reportsLegacyRedirectLoader(makeLoaderArgs("/reports?tab=standards"))).toBeNull();
  });

  it("所有 /admin/* 叶子路由均声明合理的 handle.title 且 /observations 保留重定向", () => {
    const publicRoot = appRoutes.find((r) => r.path === "/");
    const publicLeaves = collectLeafRoutes(publicRoot?.children ?? []);
    expect(publicLeaves.some((r) => r.path === "observations")).toBe(true);

    const adminRoot = appRoutes.find((r) => r.path === "/admin");
    expect(adminRoot).toBeDefined();
    const adminLeaves = collectLeafRoutes(adminRoot?.children ?? []);
    expect(adminLeaves.length).toBeGreaterThanOrEqual(7);
    for (const leaf of adminLeaves) {
      const title = (leaf.handle as { title?: string } | undefined)?.title;
      expect(typeof title).toBe("string");
      expect(title!.trim().length).toBeGreaterThan(0);
    }
  });

  it("ProductsPage 与 ReportsPage 组件级兜底重定向规范化为 tab= 并保留有效参数", async () => {
    const qc = createTestQueryClient();
    const { container } = installInteractiveDomStub("");
    let landedPath = "";
    function LocationProbe() {
      const loc = useLocation();
      landedPath = `${loc.pathname}${loc.search}`;
      return null;
    }
    const root = createRoot(container as unknown as HTMLElement);
    try {
      for (const [entry, expected] of [
        ["/products?channel=innov&q=联影", "/regulation/registrations?tab=innovation&q=%E8%81%94%E5%BD%B1"],
        ["/products?channel=reg&q=磁共振&region=上海", "/regulation/registrations?tab=cert&q=%E7%A3%81%E5%85%B1%E6%8C%AF&region=%E4%B8%8A%E6%B5%B7"],
        ["/products?channel=priority&q=心脏", "/regulation/registrations?tab=priority&q=%E5%BF%83%E8%84%8F"],
        ["/reports?tab=guidelines&q=磁共振", "/regulation/registrations?tab=guideline&q=%E7%A3%81%E5%85%B1%E6%8C%AF"],
      ] as const) {
        await act(async () => {
          root.render(
            <QueryClientProvider client={qc}>
              <MemoryRouter key={entry} initialEntries={[entry]}>
                <LocationProbe />
                <Routes>
                  <Route path="/products" element={<ProductsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/regulation/registrations" element={<div>LANDED_REG</div>} />
                </Routes>
              </MemoryRouter>
            </QueryClientProvider>,
          );
        });
        expect(landedPath).toBe(expected);
        expect(container.getAllText()).toContain("LANDED_REG");
      }
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("RegistrationsQueryPage 接入共享 resolveRegistrationTab，修复 id 前缀解析、highlighted 样式与遗留 channel=reg 误过滤", () => {
    const regSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "registration");

    // 1. ?id=reg-gd-mri-2024 默认展示指导原则「正在建设」门控；附 ?preview=1 命中底层指导原则并高亮匹配行
    const qcGd = createTestQueryClient();
    const gdDefaultHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcGd}>
        <NuqsTestingAdapter searchParams="id=reg-gd-mri-2024">
          <MemoryRouter initialEntries={["/regulation/registrations?id=reg-gd-mri-2024"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(gdDefaultHtml).toContain("注册审查指导原则正在建设中");

    const gdHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcGd}>
        <NuqsTestingAdapter searchParams="id=reg-gd-mri-2024">
          <MemoryRouter initialEntries={["/regulation/registrations?id=reg-gd-mri-2024&preview=1"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(gdHtml).toContain('data-testid="reg-directory-view"');
    expect(gdHtml).toContain('data-mode="guideline"');
    expect(gdHtml).toMatch(/<h1[^>]*>注册审查指导原则<\/h1>/);
    const focusedGdRow = gdHtml.match(/<li[^>]*data-testid="reg-row-reg-gd-mri-2024"[^>]*>/)?.[0] ?? "";
    const otherGdRow = gdHtml.match(/<li[^>]*data-testid="reg-row-reg-gd-robot-2023"[^>]*>/)?.[0] ?? "";
    expect(focusedGdRow).toContain("border-l-brand-navy");
    expect(focusedGdRow).toContain("bg-info-bg/30");
    expect(otherGdRow).not.toContain("border-l-brand-navy");

    // 2. ?tab=cert&id=nmpa-20223061141（按 slug 聚焦）同样高亮对应行
    const certSlugHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcGd}>
        <NuqsTestingAdapter searchParams="tab=cert&id=nmpa-20223061141">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=cert&id=nmpa-20223061141"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const focusedCertRow = certSlugHtml.match(/<li[^>]*data-testid="reg-row-reg-cert-20223061141"[^>]*>/)?.[0] ?? "";
    const otherCertRow = certSlugHtml.match(/<li[^>]*data-testid="reg-row-reg-cert-20213060700"[^>]*>/)?.[0] ?? "";
    expect(focusedCertRow).toContain("border-l-brand-navy");
    expect(otherCertRow).not.toContain("border-l-brand-navy");

    // 3. ?tab=guideline&channel=reg：切走 cert 后不得因遗留 channel=reg 过滤掉指导原则（种子与 API 双路径）
    const qcApi = createTestQueryClient();
    qcApi.setQueryData(
      queryKeys.catalog({ kind: "registration", q: undefined, region: undefined, subkind: "guideline", limit: 100 }),
      {
        items: regSeed.filter((r) => r.subkind === "guideline"),
        total: 2,
        limit: 100,
        offset: 0,
      } satisfies CatalogPage,
    );
    qcApi.setQueryData(
      queryKeys.catalog({ kind: "registration", q: undefined, region: undefined, subkind: undefined, limit: 100 }),
      {
        items: regSeed,
        total: regSeed.length,
        limit: 100,
        offset: 0,
      } satisfies CatalogPage,
    );

    for (const qc of [createTestQueryClient(), qcApi]) {
      const gdWithChannelHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <NuqsTestingAdapter searchParams="tab=guideline&channel=reg">
            <MemoryRouter initialEntries={["/regulation/registrations?tab=guideline&channel=reg&preview=1"]}>
              <RegistrationsQueryPage />
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
      expect(gdWithChannelHtml).toContain('data-testid="reg-directory-view"');
      expect(gdWithChannelHtml).toContain('data-mode="guideline"');
      expect(gdWithChannelHtml).toContain('data-testid="reg-row-reg-gd-mri-2024"');

      // 4. ?tab=cert&channel=reg：显式 tab=cert 时不误过滤创新证书 reg-cert-20223061141
      const certWithChannelHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <NuqsTestingAdapter searchParams="tab=cert&channel=reg">
            <MemoryRouter initialEntries={["/regulation/registrations?tab=cert&channel=reg"]}>
              <RegistrationsQueryPage />
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
      expect(certWithChannelHtml).toContain('data-testid="reg-row-reg-cert-20223061141"');
      expect(certWithChannelHtml).toContain('data-testid="reg-row-reg-cert-20213060700"');
    }
  });

  it("RegistrationsQueryPage resetFilters 一并清空 channel 与 subkind，同时保留当前注册证书页签并恢复创新证书", async () => {
    const regSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "registration");
    const qc = createTestQueryClient();
    qc.setQueryData(
      queryKeys.catalog({ kind: "registration", q: "联影", region: undefined, subkind: undefined, limit: 100 }),
      { items: regSeed, total: regSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    qc.setQueryData(
      queryKeys.catalog({ kind: "registration", q: undefined, region: undefined, subkind: undefined, limit: 100 }),
      { items: regSeed, total: regSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const { container } = installInteractiveDomStub("");
    const urlUpdates: UrlUpdateEvent[] = [];
    const root = createRoot(container as unknown as HTMLElement);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter
              searchParams="channel=reg&subkind=cert&q=%E8%81%94%E5%BD%B1"
              onUrlUpdate={(e) => urlUpdates.push(e)}
            >
              <MemoryRouter initialEntries={["/regulation/registrations?channel=reg&subkind=cert&q=%E8%81%94%E5%BD%B1"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });

      const resetBtn = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("重置条件"),
      )[0];
      expect(resetBtn).toBeDefined();

      await act(async () => {
        resetBtn!.dispatchEvent({ type: "click", bubbles: true });
      });

      const latest = urlUpdates.at(-1);
      expect(latest).toBeDefined();
      expect(latest!.searchParams.get("channel")).toBeNull();
      expect(latest!.searchParams.get("subkind")).toBeNull();
      expect(latest!.searchParams.get("q")).toBeNull();
      // 留在注册证书独立视图，同时可见常规与创新注册证
      const certView = container.findAll((n) => n.getAttribute("data-testid") === "reg-directory-view")[0];
      expect(certView?.getAttribute("data-mode")).toBe("cert");
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-row-reg-cert-20223061141")).toHaveLength(1);
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-row-reg-cert-20213060700")).toHaveLength(1);

      // 历史 ?channel=reg 书签进入时先仅展示常规证，点重置条件后释放创新证并清空 channel
      const channelOnlyUpdates: UrlUpdateEvent[] = [];
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter
              key="channel-reg-only"
              searchParams="channel=reg"
              onUrlUpdate={(e) => channelOnlyUpdates.push(e)}
            >
              <MemoryRouter initialEntries={["/regulation/registrations?channel=reg"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
      });
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-row-reg-cert-20213060700")).toHaveLength(1);
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-row-reg-cert-20223061141")).toHaveLength(0);

      const resetBtn2 = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAllText().includes("重置条件"),
      )[0];
      expect(resetBtn2).toBeDefined();
      await act(async () => {
        resetBtn2!.dispatchEvent({ type: "click", bubbles: true });
      });
      expect(channelOnlyUpdates.at(-1)?.searchParams.get("channel")).toBeNull();
      expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-row-reg-cert-20223061141")).toHaveLength(1);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("ReportDetailPage 章节目录使用 <button type='button'> 平滑滚动，点击不修改 location.hash", async () => {
    const reportRecord = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q3-high-end-imaging-report",
    )!;
    const qc = createTestQueryClient();
    qc.setQueryData(queryKeys.catalogDetail("report", reportRecord.slug), {
      record: reportRecord,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    for (const stat of V2_SEED_STATISTICS) {
      qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, stat.version), {
        statistic: stat,
        is_historical_version: false,
        latest_version: stat.version,
        related: [],
      } satisfies StatisticDetailResponse);
    }

    const initialHash = "#/reports/mdes-2026q3-high-end-imaging-report";
    const { container, locationObj, scrolledTargets } = installInteractiveDomStub(initialHash);
    const root = createRoot(container as unknown as HTMLElement);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={[`/reports/${reportRecord.slug}`]}>
              <Routes>
                <Route path="/reports/:slug" element={<ReportDetailPage />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });

      const nav = container.findAll((n) => n.tagName === "NAV" && n.getAttribute("aria-label") === "报告章节导航")[0];
      expect(nav).toBeDefined();

      // 不得出现裸 <a href="#ch-...">
      const anchorLinks = nav!.findAll((n) => n.tagName === "A");
      expect(anchorLinks).toHaveLength(0);

      const buttons = nav!.findAll((n) => n.tagName === "BUTTON");
      expect(buttons.length).toBeGreaterThanOrEqual(2);
      for (const btn of buttons) {
        expect(btn.getAttribute("type")).toBe("button");
      }

      await act(async () => {
        buttons[1]!.dispatchEvent({ type: "click", bubbles: true });
      });

      expect(locationObj.hash).toBe(initialHash);
      expect(scrolledTargets).toHaveLength(1);
      expect(scrolledTargets[0]!.id).toBe("ch-2");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("DataTab 批次直链指向 /admin/observations?batch_id= 而非旧路径 /observations", () => {
    const qc = createTestQueryClient();
    const indicator: Indicator = {
      id: "TRD-001",
      cluster_code: "TRD",
      name: "医疗器械进出口总额",
      phase: "phase1",
      update_freq: "月度",
      source_kind: "公开数据",
      phase_scope: "一期",
      obs_count: 1,
      latest_period: "2026-09",
      automation: "人工整理",
      spec_json: {},
    };
    const obs: Observation = {
      id: "obs-1",
      indicator_id: "TRD-001",
      period: "2026-09",
      geo: "CN",
      dims: {},
      value_num: 12.34,
      value_text: null,
      unit: "亿美元",
      batch_id: "batch-abcdef1234",
      created_at: "2026-10-01T00:00:00Z",
    };
    qc.setQueryData(["observations", "all", { indicator_id: "TRD-001" }], {
      items: [obs],
      total: 1,
      truncated: false,
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/indicators/TRD-001"]}>
          <DataTab indicator={indicator} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('href="/admin/observations?batch_id=batch-abcdef1234"');
    expect(html).not.toContain('href="/observations?batch_id=');
  });

  it("DesignPage（/__design）展示 NavDisclosure 与新版 9 槽 AppHeader，且全部后台示例路径均已更新为 /admin/*", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/__design?theme=light"]}>
          <DesignPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // 新版 9 槽 AppHeader 与 NavDisclosure 验收样例
    expect(html).toContain("NavDisclosure");
    for (const label of [
      "总览",
      "报告与统计",
      "注册准入",
      "产品与采购",
      "企业与机构",
      "政策监管",
      "知识产权",
      "进出口贸易",
      "SWG26 工作组",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('aria-label="打开全站导航菜单"');
    expect(html).toContain('aria-expanded="false"');

    // 旧路径 /indicators、/observations、/import 已更新为 /admin/*
    expect(html).toContain('href="/admin/indicators"');
    expect(html).toContain('href="/admin/indicators?cluster=TRD"');
    expect(html).toContain('href="/admin/observations"');
    expect(html).toContain('href="/admin/import"');
    expect(html).not.toMatch(/href="\/(?:indicators|observations|import)(?:[?"])/);
  });
});
