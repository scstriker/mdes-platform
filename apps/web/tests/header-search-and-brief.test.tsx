import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

// 在导入 router.tsx 之前预先以 document 存在态加载 @radix-ui/react-use-layout-effect，
// 使 Radix Dialog Portal 绑定真实 React.useLayoutEffect，随后立即清理占位 document 以免影响 SSR 与 router 懒初始化。
await vi.hoisted(async () => {
  if (typeof globalThis.document === "undefined") {
    (globalThis as Record<string, unknown>).document = {};
    try {
      await import("radix-ui");
    } finally {
      delete (globalThis as Record<string, unknown>).document;
    }
  }
});
import {
  describeMethodologyComparability,
  toStatisticListItem,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_STATISTICS,
  type StatisticDetailResponse,
  type StatisticVersionsResponse,
} from "@mdes/shared";
import { AppShell } from "../src/app/app-shell";
import { resolveActiveNavKey, TOP_NAV_SLOTS } from "../src/app/nav";
import { PublicShellWithRedirects, resolveLegacyHashRedirect } from "../src/app/router";
import { AppHeader } from "../src/components/itei/app-header";
import HeaderSearchDialog, {
  HeaderSearchPanel,
  submitHeaderSearch,
} from "../src/components/layout/header-search-dialog";
import { PageHead } from "../src/components/layout/page-head";
import { ScopedSearchBar } from "../src/components/layout/scoped-search-bar";
import { queryKeys } from "../src/lib/api/queries";
import { ADMIN_SCOPES } from "../src/lib/search/search-scopes";
import { preloadPublicSearchModules } from "../src/lib/search/use-public-search";
import GlobalSearchPage from "../src/pages/search";
import StatisticDetailPage from "../src/pages/statistic-detail";

const ALL_TEST_STATS = [...V2_SEED_STATISTICS, ...V2_RETIRED_STATISTIC_SNAPSHOTS];
const UIH_STAT = ALL_TEST_STATS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;
const MRI_STAT = ALL_TEST_STATS.find((s) => s.statistic_id === "STAT-MKT-MRI-PROCUREMENT")!;
const CLASS3_STAT = ALL_TEST_STATS.find((s) => s.statistic_id === "STAT-REG-CLASS3-TREND")!;
const UIH_SEGMENTS_STAT = ALL_TEST_STATS.find((s) => s.statistic_id === "STAT-ENT-UIH-SEGMENTS")!;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderStatisticDetail(opts: {
  statisticId: string;
  searchParams?: string;
  isHistorical?: boolean;
  latestVersion?: string;
}): string {
  const stat = ALL_TEST_STATS.find((s) => s.statistic_id === opts.statisticId)!;
  const related = V2_SEED_STATISTICS.filter((s) => s.statistic_id !== stat.statistic_id)
    .slice(0, 4)
    .map((s) => toStatisticListItem(s, s.version));

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const vParam = new URLSearchParams(opts.searchParams ?? "").get("v") ?? "";
  qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, vParam), {
    statistic: stat,
    latest_version: opts.latestVersion ?? stat.version,
    is_historical_version: opts.isHistorical ?? false,
    related,
  } satisfies StatisticDetailResponse);
  qc.setQueryData(queryKeys.statisticVersions(stat.statistic_id), {
    statistic_id: stat.statistic_id,
    latest_version: opts.latestVersion ?? stat.version,
    items: [
      {
        version: stat.version,
        content_hash: stat.content_hash,
        published_at: stat.published_at,
      },
    ],
  } satisfies StatisticVersionsResponse);

  const path = opts.searchParams
    ? `/statistics/${stat.statistic_id}?${opts.searchParams}`
    : `/statistics/${stat.statistic_id}`;

  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <NuqsTestingAdapter searchParams={opts.searchParams ?? ""}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/statistics/:id" element={<StatisticDetailPage />} />
          </Routes>
        </MemoryRouter>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}

/** 极简事件 DOM 桩：用于验证 AppHeader 搜索按钮点击、Radix Dialog 焦点恢复与 HeaderSearchPanel 真实导航交互 */
function installInteractiveDomStub() {
  const windowListeners = new Map<string, Set<(e: unknown) => void>>();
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
    value = "";
    textContent = "";
    selected = false;
    defaultSelected = false;
    disabled = false;
    tabIndex = 0;
    clientWidth = 1440;
    clientHeight = 900;
    type = "";
    name = "";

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

    get isConnected(): boolean {
      const root = (this.ownerDocument as { documentElement?: StubNode } | null)?.documentElement;
      let cur: StubNode | null = this;
      while (cur) {
        if (cur === root) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }

    get firstChild() {
      return this.children[0] ?? null;
    }
    get firstElementChild(): StubNode | null {
      return this.children.find((c) => c instanceof StubNode) ?? null;
    }
    get lastElementChild(): StubNode | null {
      for (let i = this.children.length - 1; i >= 0; i -= 1) {
        if (this.children[i] instanceof StubNode) return this.children[i]!;
      }
      return null;
    }
    insertAdjacentElement(position: string, el: StubNode) {
      if (position === "afterbegin") {
        this.insertBefore(el, this.firstChild);
      } else {
        this.appendChild(el);
      }
      return el;
    }
    remove() {
      this.parentNode?.removeChild(this);
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === "name") this.name = String(v);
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
    matches() {
      return false;
    }
    querySelectorAll() {
      return [];
    }
    getBoundingClientRect() {
      return { top: 0, left: 0, right: 100, bottom: 32, width: 100, height: 32 };
    }
    appendChild<T extends StubNode>(child: T): T {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild<T extends StubNode>(child: T): T {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      const owner = this.ownerDocument as { activeElement?: StubNode; body?: StubNode } | null;
      if (owner?.activeElement && child.contains(owner.activeElement)) {
        owner.activeElement = owner.body;
      }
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
    attachEvent() {}
    detachEvent() {}
    dispatchEvent(
      event:
        | Event
        | {
            type: string;
            target?: unknown;
            currentTarget?: unknown;
            bubbles?: boolean;
            defaultPrevented?: boolean;
            preventDefault?: () => void;
          },
    ) {
      if (typeof Event !== "undefined" && event instanceof Event) {
        let node: StubNode | null = this;
        while (node) {
          for (const cb of [...(node.listeners.get(event.type) ?? [])]) {
            cb(event);
          }
          if (!event.bubbles) break;
          node = node.parentNode;
        }
        return !event.defaultPrevented;
      }
      let prevented = Boolean(event.defaultPrevented);
      const evt = {
        ...event,
        target: event.target ?? this,
        currentTarget: this,
        get defaultPrevented() {
          return prevented;
        },
        preventDefault: () => {
          prevented = true;
          event.preventDefault?.();
        },
        stopPropagation: () => {},
      };
      let node: StubNode | null = this;
      while (node) {
        for (const cb of [...(node.listeners.get(event.type) ?? [])]) {
          cb(evt);
        }
        if (event.bubbles === false) break;
        node = node.parentNode;
      }
      return !prevented;
    }
    focus() {
      const owner = this.ownerDocument as { activeElement: unknown } | null;
      if (owner) {
        owner.activeElement = this;
      }
    }
    blur() {
      const owner = this.ownerDocument as { activeElement: unknown; body: unknown } | null;
      if (owner && owner.activeElement === this) {
        owner.activeElement = owner.body;
      }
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
    head: null as unknown,
    body: null as unknown,
    activeElement: null as unknown,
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
    getElementsByTagName(tag: string) {
      const upper = tag.toUpperCase();
      return (doc.documentElement as StubNode).findAll((n) => n.tagName === upper);
    },
    getElementById(id: string) {
      return (doc.documentElement as StubNode).findAll((n) => n.getAttribute("id") === id)[0] ?? null;
    },
    createTreeWalker(root: StubNode) {
      const flat = root.findAll(() => true).slice(1);
      let idx = -1;
      return {
        currentNode: root as StubNode | null,
        nextNode() {
          idx += 1;
          const next = flat[idx] ?? null;
          this.currentNode = next;
          return next;
        },
      };
    },
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      docListeners.get(type)?.delete(cb);
    },
    dispatchEvent(event: Event | { type: string; defaultPrevented?: boolean }) {
      for (const cb of [...(docListeners.get(event.type) ?? [])]) {
        cb(event);
      }
      return !event.defaultPrevented;
    },
    querySelectorAll() {
      return [];
    },
    dispatchDocumentKey(key: string) {
      let prevented = false;
      const evt = {
        type: "keydown",
        key,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: doc.activeElement ?? doc.body,
        get defaultPrevented() {
          return prevented;
        },
        preventDefault: () => {
          prevented = true;
        },
        stopPropagation: () => {},
      };
      for (const cb of [...(docListeners.get("keydown") ?? [])]) {
        cb(evt);
      }
      return prevented;
    },
  };

  const docEl = new StubNode("html", doc);
  const headEl = new StubNode("head", doc);
  const bodyEl = new StubNode("body", doc);
  doc.documentElement = docEl;
  doc.head = headEl;
  doc.body = bodyEl;
  doc.activeElement = bodyEl;
  docEl.appendChild(headEl);
  docEl.appendChild(bodyEl);

  const win = {
    document: doc,
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    CustomEvent: globalThis.CustomEvent,
    Event: globalThis.Event,
    innerWidth: 1440,
    innerHeight: 900,
    history: { scrollRestoration: "auto" },
    scrollTo: () => {},
    scrollY: 0,
    sessionStorage: { getItem: () => null, setItem: () => {} },
    localStorage: { getItem: () => null, setItem: () => {} },
    getSelection: () => ({ anchorNode: null, anchorOffset: 0, focusNode: null, focusOffset: 0 }),
    getComputedStyle: () => ({
      visibility: "visible",
      animationName: "none",
      paddingRight: "0px",
      marginRight: "0px",
      paddingLeft: "0px",
      marginLeft: "0px",
      paddingTop: "0px",
      marginTop: "0px",
      getPropertyValue: () => "",
    }),
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      windowListeners.get(type)?.delete(cb);
    },
    dispatchWindowKey(key: string, opts: { tagName?: string; metaKey?: boolean; ctrlKey?: boolean; target?: unknown } = {}) {
      let prevented = false;
      const evt = {
        key,
        metaKey: Boolean(opts.metaKey),
        ctrlKey: Boolean(opts.ctrlKey),
        altKey: false,
        target: opts.target ?? { tagName: opts.tagName ?? "BODY", isContentEditable: false },
        preventDefault: () => {
          prevented = true;
        },
      };
      for (const cb of [...(windowListeners.get("keydown") ?? [])]) {
        cb(evt);
      }
      return prevented;
    },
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
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  doc.defaultView = win;

  class StubMutationObserver {
    observe() {}
    disconnect() {}
  }

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("MutationObserver", StubMutationObserver);
  vi.stubGlobal("sessionStorage", win.sessionStorage);
  vi.stubGlobal("localStorage", win.localStorage);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container, bodyEl, doc, win };
}

describe("Batch 2：统一页头 PageHead、页眉按需搜索弹层、公共外框、旧锚点重定向与单栏统计简报", () => {
  it("PageHead 仅输出精简 <h1>、可选右侧平实链接与深层详情面包屑，不含眉标、导语与徽章", () => {
    const simpleHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PageHead title="品类市场" link={{ label: "全部统计成果", to: "/statistics" }} />
      </MemoryRouter>,
    );

    expect(simpleHtml).toContain("<h1");
    expect(simpleHtml).toContain("品类市场");
    expect(simpleHtml).toContain('href="/statistics"');
    expect(simpleHtml).toContain("全部统计成果");
    expect(simpleHtml).not.toContain('aria-label="位置"');
    expect(simpleHtml).not.toContain('data-slot="card"');
    expect(simpleHtml).not.toContain("rounded-pill");

    const detailHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PageHead
          title="联影医疗"
          breadcrumbs={[
            { label: "产业总览", href: "/" },
            { label: "企业", href: "/enterprises" },
            { label: "联影医疗" },
          ]}
        />
      </MemoryRouter>,
    );
    expect(detailHtml).toContain('aria-label="位置"');
    expect(detailHtml).toContain('href="/enterprises"');
    expect(detailHtml).toContain("<h1");
  });

  it("AppShell 移除常驻搜索条与底部声明块，保留 AppFooter；/search 页顶直接展平 ScopedSearchBar", () => {
    const nonSearchRouter = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [{ path: "markets", element: <section><h1>品类市场</h1></section> }],
        },
      ],
      { initialEntries: ["/markets"] },
    );
    const shellHtml = renderToStaticMarkup(<RouterProvider router={nonSearchRouter} />);
    expect(shellHtml).toContain("<footer");
    expect(shellHtml).toContain("机械工业仪器仪表综合技术经济研究所（ITEI）");
    expect(shellHtml).toContain('aria-label="全站搜索"');
    expect(shellHtml).not.toContain('role="search"');
    expect(shellHtml).not.toContain("数据编制与口径说明");

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const searchPageHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/search?q=磁共振"]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(searchPageHtml).toContain('role="search"');
    expect(searchPageHtml).not.toContain('id="system-indicator-search"');
    const searchLabelMatch = /<label[^>]*for="([^"]+)"[^>]*>检索关键词<\/label>/.exec(searchPageHtml);
    expect(searchLabelMatch).not.toBeNull();
    expect(searchPageHtml).toContain(`id="${searchLabelMatch![1]}"`);
    expect(searchPageHtml).toContain('type="search"');
  });

  it("AppHeader 搜索按钮、HeaderSearchDialog 与 HeaderSearchPanel 导航至 /search 并关闭弹层", async () => {
    const headerHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AppHeader title="医疗器械产业数据平台" nav={[]} onSearchOpen={() => {}} />
      </MemoryRouter>,
    );

    expect(headerHtml).toContain('aria-label="全站搜索"');
    expect(headerHtml).toContain("/");
    expect(typeof HeaderSearchDialog).toBe("function");

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const panelHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products"]}>
          <HeaderSearchPanel onDone={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(panelHtml).toContain('role="search"');
    expect(panelHtml).not.toContain('aria-label="检索范围"');
    expect(panelHtml).not.toContain("<select");
    expect(panelHtml).toContain('type="search"');
    expect(panelHtml).toContain("常用检索");
    expect(panelHtml).toContain("uMR Jupiter");

    // 1. 真实点击 AppHeader 搜索按钮触发 onSearchOpen，且 AppShell 点击搜索图标可拉起懒加载 HeaderSearchDialog
    const { container, win } = installInteractiveDomStub();
    const rafSpy = vi.spyOn(win, "requestAnimationFrame");
    const headerOpenSpy = vi.fn();
    const headerRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      headerRoot.render(
        <MemoryRouter>
          <AppHeader title="医疗器械产业数据平台" nav={[]} onSearchOpen={headerOpenSpy} />
        </MemoryRouter>,
      );
    });
    const searchTrigger = container.findAll((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "全站搜索")[0];
    expect(searchTrigger).toBeDefined();
    await act(async () => {
      searchTrigger!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(headerOpenSpy).toHaveBeenCalledTimes(1);
    await act(async () => {
      headerRoot.unmount();
    });

    // 2. AppShell 全局 / 快捷键与页眉搜索按钮：非输入态拦截并拉起懒加载 HeaderSearchDialog，INPUT/修饰键与 /search 路由放行
    const marketsRouter = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [
            { path: "markets", element: <section><h1>品类市场</h1></section> },
            { path: "search", element: <section><h1>全站检索</h1></section> },
          ],
        },
      ],
      { initialEntries: ["/markets"] },
    );
    const shellRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      shellRoot.render(
        <QueryClientProvider client={qc}>
          <RouterProvider router={marketsRouter} />
        </QueryClientProvider>,
      );
    });
    expect(rafSpy).toHaveBeenCalledTimes(0);
    expect(win.dispatchWindowKey("/", { tagName: "INPUT" })).toBe(false);
    expect(win.dispatchWindowKey("/", { tagName: "TEXTAREA" })).toBe(false);
    expect(win.dispatchWindowKey("/", { metaKey: true })).toBe(false);
    expect(win.dispatchWindowKey("/", { ctrlKey: true })).toBe(false);
    expect(rafSpy).toHaveBeenCalledTimes(0);

    let openedBySlash = false;
    await act(async () => {
      openedBySlash = win.dispatchWindowKey("/", { tagName: "BODY" });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(openedBySlash).toBe(true);
    // HeaderSearchDialog(open=true) 懒加载挂载并触发自动聚焦 requestAnimationFrame
    expect(rafSpy.mock.calls.length).toBeGreaterThanOrEqual(1);

    // 导航至 /search 后全局 / 交由页顶 ScopedSearchBar 处理，不再由 AppShell 拦截
    await act(async () => {
      await marketsRouter.navigate("/search");
    });
    expect(win.dispatchWindowKey("/", { tagName: "BODY" })).toBe(false);
    await act(async () => {
      shellRoot.unmount();
    });

    // 2b. 点击 AppShell 页眉搜索按钮同样拉起懒加载 HeaderSearchDialog(open=true)
    rafSpy.mockClear();
    const clickRouter = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [{ path: "markets", element: <section><h1>品类市场</h1></section> }],
        },
      ],
      { initialEntries: ["/markets"] },
    );
    const clickShellRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      clickShellRoot.render(
        <QueryClientProvider client={qc}>
          <RouterProvider router={clickRouter} />
        </QueryClientProvider>,
      );
    });
    expect(rafSpy).toHaveBeenCalledTimes(0);
    const shellSearchBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "全站搜索",
    )[0];
    expect(shellSearchBtn).toBeDefined();
    await act(async () => {
      shellSearchBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(rafSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      clickShellRoot.unmount();
    });

    // 3. 真实点击常用检索项：触发 MemoryRouter 跳转至 /search?q=uMR+Jupiter 并调用 onDone 关闭弹层
    let currentLocation = "";
    function LocationProbe() {
      const loc = useLocation();
      currentLocation = `${loc.pathname}${loc.search}`;
      return null;
    }
    const onDoneSpy = vi.fn();
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/products"]}>
            <LocationProbe />
            <HeaderSearchPanel onDone={onDoneSpy} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const buttons = container.findAll((n) => n.tagName === "BUTTON");
    const hotQueryBtn = buttons.find(
      (b) =>
        b.textContent === "uMR Jupiter" ||
        b.children.some((c) => (c as unknown as { nodeValue?: string }).nodeValue === "uMR Jupiter"),
    );
    expect(hotQueryBtn).toBeDefined();
    await act(async () => {
      hotQueryBtn!.dispatchEvent({ type: "click", bubbles: true });
    });

    expect(onDoneSpy).toHaveBeenCalledTimes(1);
    expect(currentLocation).toBe("/search?q=uMR+Jupiter");

    await act(async () => {
      root.unmount();
    });

    // 4. 回归：当检索词在当前子领域无直接命中、仅命中关联指标（secondaryMatches）时，仍展示指标建议而不回落空态
    const secondaryRoot = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      secondaryRoot.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/search?scope=trade&q=注册与备案"]}>
            <HeaderSearchPanel onDone={() => {}} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      await new Promise((r) => setTimeout(r, 20));
    });
    const secondaryText = container.getAllText();
    expect(secondaryText).toContain("注册与备案");
    expect(secondaryText).not.toContain("未匹配到快速预览词条");
    await act(async () => {
      secondaryRoot.unmount();
    });

    // 指定子领域提交同步构造 scope 参数
    const navSpy = vi.fn();
    const doneSpy = vi.fn();
    submitHeaderSearch({
      query: "uMR Jupiter",
      scope: "/products",
      navigate: navSpy,
      onDone: doneSpy,
    });
    expect(navSpy).toHaveBeenCalledWith("/search?q=uMR+Jupiter&scope=products");
    expect(doneSpy).toHaveBeenCalledTimes(1);
  });

  it("历史省域与趋势锚点统一重定向至对应独立统计详情页，并保留 query 参数", async () => {
    expect(resolveLegacyHashRedirect("/", "#fig-overview-provinces")).toBe(
      "/statistics/STAT-REG-PROVINCE-STOCK",
    );
    expect(resolveLegacyHashRedirect("/", "#fig-enterprises-provinces")).toBe(
      "/statistics/STAT-REG-PROVINCE-STOCK",
    );
    expect(resolveLegacyHashRedirect("/enterprises", "#fig-enterprises-provinces")).toBe(
      "/statistics/STAT-REG-PROVINCE-STOCK",
    );
    expect(resolveLegacyHashRedirect("/", "#fig-overview-density")).toBe(
      "/statistics/STAT-REG-DENSITY-PER100",
    );
    expect(resolveLegacyHashRedirect("/", "#fig-enterprises-density")).toBe(
      "/statistics/STAT-REG-DENSITY-PER100",
    );
    expect(resolveLegacyHashRedirect("/enterprises", "#fig-enterprises-density")).toBe(
      "/statistics/STAT-REG-DENSITY-PER100",
    );
    expect(resolveLegacyHashRedirect("/products", "#fig-products-trend")).toBe(
      "/statistics/STAT-REG-CLASS3-TREND",
    );
    expect(resolveLegacyHashRedirect("/enterprises", "#institutions-directory")).toBe(
      "/institutions",
    );
    // Round-2 P2-3：补齐首页趋势图与市场双图历史锚点映射并保留 search 参数
    expect(resolveLegacyHashRedirect("/", "#fig-overview-class3-trend")).toBe(
      "/statistics/STAT-REG-CLASS3-TREND",
    );
    expect(resolveLegacyHashRedirect("/", "#fig-overview-class3-trend", "?v=2026.09.1&view=table")).toBe(
      "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1&view=table",
    );
    expect(resolveLegacyHashRedirect("/markets", "#fig-markets-mri-procurement")).toBe(
      "/statistics/STAT-MKT-MRI-PROCUREMENT",
    );
    expect(resolveLegacyHashRedirect("/markets", "#fig-markets-mri-procurement", "?view=table")).toBe(
      "/statistics/STAT-MKT-MRI-PROCUREMENT?view=table",
    );
    expect(resolveLegacyHashRedirect("/markets", "#fig-markets-mri-hs8")).toBe(
      "/statistics/STAT-TRD-MRI-HS8",
    );
    expect(resolveLegacyHashRedirect("/markets/", "#fig-markets-mri-hs8", "?mode=share_pct")).toBe(
      "/statistics/STAT-TRD-MRI-HS8?mode=share_pct",
    );
    expect(resolveLegacyHashRedirect("/", "")).toBeNull();

    // 真实路由层 PublicShellWithRedirects 重定向并保留 query 参数
    const { container } = installInteractiveDomStub();
    const redirectCases = [
      {
        from: "/?v=2026.09.1&view=table#fig-overview-class3-trend",
        expected: "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1&view=table",
      },
      {
        from: "/markets?view=table#fig-markets-mri-procurement",
        expected: "/statistics/STAT-MKT-MRI-PROCUREMENT?view=table",
      },
      {
        from: "/markets?mode=share_pct#fig-markets-mri-hs8",
        expected: "/statistics/STAT-TRD-MRI-HS8?mode=share_pct",
      },
    ] as const;

    for (const tc of redirectCases) {
      let landed = "";
      function LandedProbe() {
        const loc = useLocation();
        landed = `${loc.pathname}${loc.search}${loc.hash}`;
        return <section><h1>redirected</h1></section>;
      }
      const redirectRouter = createMemoryRouter(
        [
          {
            path: "/",
            element: <PublicShellWithRedirects />,
            children: [
              { index: true, element: <section><h1>home</h1></section> },
              { path: "markets", element: <section><h1>markets</h1></section> },
              { path: "statistics/:id", element: <LandedProbe /> },
            ],
          },
        ],
        { initialEntries: [tc.from] },
      );
      const root = createRoot(container as unknown as HTMLElement);
      await act(async () => {
        root.render(<RouterProvider router={redirectRouter} />);
      });
      expect(container.getAllText()).toContain("redirected");
      expect(landed).toBe(tc.expected);
      await act(async () => {
        root.unmount();
      });
    }
  });

  it("P2-1：StatisticDetailPage 切换年度同比与构成占比时 stat-headline 同步反映派生读数与单位", () => {
    // 默认原始件数模式严格不加千分位逗号（2386 件）
    const rawHtml = renderStatisticDetail({ statisticId: CLASS3_STAT.statistic_id });
    const rawHeadline = rawHtml.match(/data-testid="stat-headline"[^>]*>([\s\S]*?)<\/div>/);
    expect(rawHeadline).not.toBeNull();
    expect(rawHeadline![1]).toContain("2386 件");

    // 切换至「年度同比」(mode=yoy_growth)：stat-headline 反映真实同比 % 读数（+12.87%），不再显示 2386 件
    const yoyHtml = renderStatisticDetail({
      statisticId: CLASS3_STAT.statistic_id,
      searchParams: "mode=yoy_growth",
    });
    const yoyHeadline = yoyHtml.match(/data-testid="stat-headline"[^>]*>([\s\S]*?)<\/div>/);
    expect(yoyHeadline).not.toBeNull();
    expect(yoyHeadline![1]).toContain("+12.87%");
    expect(yoyHeadline![1]).toContain("年度同比");
    expect(yoyHeadline![1]).not.toContain("2386 件");
    expect(yoyHeadline![1]).not.toContain("% ");

    // 当筛选区间所有派生同比为空值（仅 2021 首年）时，不将 2386 件直接冒充 % 读数
    const emptyYoyHtml = renderStatisticDetail({
      statisticId: CLASS3_STAT.statistic_id,
      searchParams: "mode=yoy_growth&from=2021&to=2021",
    });
    const emptyYoyHeadline = emptyYoyHtml.match(/data-testid="stat-headline"[^>]*>([\s\S]*?)<\/div>/);
    expect(emptyYoyHeadline).not.toBeNull();
    expect(emptyYoyHeadline![1]).toContain("—");
    expect(emptyYoyHeadline![1]).toContain("发布基准：2386 件");

    // 构成占比模式 (mode=share_pct) 同样同步为 % 读数而非原始亿元读数
    const shareHtml = renderStatisticDetail({
      statisticId: UIH_SEGMENTS_STAT.statistic_id,
      searchParams: "mode=share_pct",
    });
    const shareHeadline = shareHtml.match(/data-testid="stat-headline"[^>]*>([\s\S]*?)<\/div>/);
    expect(shareHeadline).not.toBeNull();
    expect(shareHeadline![1]).toContain("31.58%");
    expect(shareHeadline![1]).toContain("构成占比");
    expect(shareHeadline![1]).not.toContain("36.85 亿元");
  });

  it("P2-4：按页眉按钮或全局 / 打开搜索弹层后按 Escape 取消时焦点精准恢复，且提交检索不回抢焦点", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container, bodyEl, doc, win } = installInteractiveDomStub();
    const appRouter = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [
            {
              path: "markets",
              element: (
                <section>
                  <h1>品类市场</h1>
                  <a href="/products" id="body-focus-link">
                    查看产品目录
                  </a>
                </section>
              ),
            },
            { path: "search", element: <section><h1>全站检索</h1></section> },
          ],
        },
      ],
      { initialEntries: ["/markets"] },
    );

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <RouterProvider router={appRouter} />
        </QueryClientProvider>,
      );
    });

    const triggerBtn = container.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "全站搜索",
    )[0];
    expect(triggerBtn).toBeDefined();

    // (a) 聚焦页眉搜索按钮 -> 打开弹层 -> Escape 取消 -> 焦点回到页眉搜索按钮
    await act(async () => {
      triggerBtn!.focus();
      triggerBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    const describeNode = (n: unknown) => {
      if (!n || typeof n !== "object") return String(n);
      const node = n as { tagName?: string; getAttribute?: (k: string) => string | null };
      return `<${node.tagName ?? "UNKNOWN"} id="${node.getAttribute?.("id") ?? ""}" aria-label="${node.getAttribute?.("aria-label") ?? ""}">`;
    };

    const searchInputAfterClick = bodyEl.findAll(
      (n) => n.tagName === "INPUT" && (n.name === "q" || n.getAttribute("name") === "q"),
    )[0];
    expect(searchInputAfterClick).toBeDefined();
    expect(doc.activeElement === searchInputAfterClick, `actual: ${describeNode(doc.activeElement)}`).toBe(true);

    await act(async () => {
      (doc.dispatchDocumentKey as (key: string) => boolean)("Escape");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(doc.activeElement === triggerBtn, `expected triggerBtn, got ${describeNode(doc.activeElement)}`).toBe(true);

    // (b) 聚焦正文链接 -> 按 / 打开弹层 -> Escape 取消 -> 焦点精准回到该正文链接
    const bodyLink = container.findAll((n) => n.tagName === "A" && n.getAttribute("id") === "body-focus-link")[0];
    expect(bodyLink).toBeDefined();
    await act(async () => {
      bodyLink!.focus();
      win.dispatchWindowKey("/", { target: bodyLink });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    const searchInputAfterSlash = bodyEl.findAll(
      (n) => n.tagName === "INPUT" && (n.name === "q" || n.getAttribute("name") === "q"),
    )[0];
    expect(searchInputAfterSlash).toBeDefined();
    expect(doc.activeElement === searchInputAfterSlash, `actual: ${describeNode(doc.activeElement)}`).toBe(true);

    await act(async () => {
      (doc.dispatchDocumentKey as (key: string) => boolean)("Escape");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(doc.activeElement === bodyLink, `expected bodyLink, got ${describeNode(doc.activeElement)}`).toBe(true);

    // (c) 提交/点击常用检索导航离开时，不回抢焦点到旧正文链接或页眉搜索按钮
    await act(async () => {
      bodyLink!.focus();
      win.dispatchWindowKey("/", { target: bodyLink });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    const hotBtn = bodyEl
      .findAll((n) => n.tagName === "BUTTON")
      .find((b) => b.getAllText().includes("uMR Jupiter"));
    expect(hotBtn).toBeDefined();
    await act(async () => {
      hotBtn!.dispatchEvent({ type: "click", bubbles: true });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(appRouter.state.location.pathname).toBe("/search");
    expect(doc.activeElement === bodyLink).toBe(false);
    expect(doc.activeElement === triggerBtn).toBe(false);

    await act(async () => {
      root.unmount();
    });
  }, 15_000);

  it("单栏居中 StatisticDetailPage 仅渲染一次标题、保留 stat-headline 与工具条、折叠口径来源且清除摘要卡/哈希/红线编号", () => {
    const uihHtml = renderStatisticDetail({ statisticId: UIH_STAT.statistic_id });

    // 1. 统一 max-w-content 单层白纸布局，无 container-itei 残留与右侧 4 列侧栏
    expect(uihHtml).toContain("max-w-content");
    expect(uihHtml).not.toContain("container-itei");
    expect(uihHtml).not.toContain("lg:grid-cols-12");
    expect(uihHtml).not.toContain("<aside");

    // 2. 标题全页仅渲染一次（位于 <h1> 中）
    expect(uihHtml).toContain("<h1");
    expect(uihHtml.split(UIH_STAT.title).length - 1).toBe(1);

    // 3. 保留核心读数 stat-headline（% 紧贴数字无多余空格），移除旧 3 列摘要卡、content_hash 与工程编码
    const headlineMatch = uihHtml.match(/data-testid="stat-headline"[^>]*>([\s\S]*?)<\/div>/);
    expect(headlineMatch).not.toBeNull();
    expect(headlineMatch![1]).toContain("18.99%");
    expect(headlineMatch![1]).not.toContain("18.99 %");
    expect(uihHtml).not.toContain("核心统计摘要");
    expect(uihHtml).not.toContain(UIH_STAT.content_hash);
    expect(uihHtml).not.toContain(UIH_STAT.content_hash.slice(0, 12));

    // 4. 单层白底画布顶栏 + 唯一合并「导出与引文」+ bare 画布 + 无工程黑话
    expect(uihHtml).toContain("图表与数据表视图切换");
    expect(uihHtml).toContain("图表设置");
    expect(uihHtml).toContain("导出与引文");
    expect(uihHtml).toContain('role="status"');
    expect(uihHtml).toContain('data-slot="figure-canvas"');
    expect(uihHtml).not.toContain("Copy for AI");
    expect(uihHtml).not.toContain("复制供 AI 使用");
    expect(uihHtml).not.toContain("4-Sheet");

    // 5. 底部 2 列出版物尾注保留 sec-sources 与年报页码（无「红线 1」编号），单版本在页头静默展示日期
    expect(uihHtml).toContain("统计说明");
    expect(uihHtml).toContain('aria-labelledby="sec-sources"');
    expect(uihHtml).toContain("2025年报第14–15/87页");
    expect(uihHtml).toContain('data-testid="stat-version-single"');
    expect(uihHtml).toContain('aria-label="发布版本"');
    expect(uihHtml).not.toContain("红线 1");

    // 6. 精简「相关统计成果」（无报告引用时不渲染空盒自白）
    expect(uihHtml).toContain("相关统计成果");
    expect(uihHtml).not.toContain("暂未被第三层深度专题报告锁版引用");

    // 7. 口径变更复用 @mdes/shared 的 describeMethodologyComparability 中文标签
    const mriHtml = renderStatisticDetail({ statisticId: MRI_STAT.statistic_id });
    const breakCompLabel = describeMethodologyComparability(
      MRI_STAT.methodology.methodology_breaks[0]!.comparability,
    );
    expect(mriHtml).toContain(breakCompLabel);
    expect(mriHtml).not.toContain("红线 1");

    // 8. URL query 参数 view=table & chart=line 精确复现视图状态与复位按钮
    const tableViewHtml = renderStatisticDetail({
      statisticId: MRI_STAT.statistic_id,
      searchParams: "view=table&chart=line",
    });
    expect(tableViewHtml).toContain("<table");
    expect(tableViewHtml).toContain("恢复默认");
  });

  it("表头主导航按 V3.0 展示八槽与原生 Disclosure，移除公开门户底部 TabBar，按路由与 query 精确高亮", () => {
    expect(TOP_NAV_SLOTS.map((s) => [s.key, s.label, s.kind])).toEqual([
      ["overview", "总览", "link"],
      ["registration", "注册准入", "link"],
      ["product", "产品", "disclosure"],
      ["enterprise", "企业机构", "disclosure"],
      ["policy", "政策监管", "disclosure"],
      ["ip-standard", "知产标准", "disclosure"],
      ["trade", "进出口贸易", "link"],
      ["report-system", "报告与口径", "disclosure"],
    ]);
    expect(resolveActiveNavKey("/", "")).toBe("overview");
    expect(resolveActiveNavKey("/trade", "")).toBe("trade");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=guideline")).toBe("policy");
    expect(resolveActiveNavKey("/search", "?q=磁共振")).toBeNull();

    const extractNavSlots = (fragment: string) =>
      [...fragment.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({
        tag: m[1],
        text: m[3]!.replace(/<[^>]+>/g, "").trim(),
        current: /aria-current="page"/.test(m[2]!),
      }));

    const renderShellAt = (initialEntry: string) => {
      const router = createMemoryRouter(
        [
          {
            path: "/",
            element: <AppShell />,
            children: [
              { index: true, element: <section><h1>产业总览</h1></section> },
              { path: "trade", element: <section><h1>进出口贸易</h1></section> },
              { path: "regulation/registrations", element: <section><h1>注册与准入</h1></section> },
              { path: "search", element: <section><h1>全站检索</h1></section> },
            ],
          },
        ],
        { initialEntries: [initialEntry] },
      );
      return renderToStaticMarkup(<RouterProvider router={router} />);
    };

    const homeHtml = renderShellAt("/");
    const headerMatch = homeHtml.match(/<header\b[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    const headerNavMatch = headerMatch![0].match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/);
    expect(headerNavMatch).not.toBeNull();

    expect(extractNavSlots(headerNavMatch![0])).toEqual([
      { tag: "a", text: "总览", current: true },
      { tag: "a", text: "注册准入", current: false },
      { tag: "button", text: "产品", current: false },
      { tag: "button", text: "企业机构", current: false },
      { tag: "button", text: "政策监管", current: false },
      { tag: "button", text: "知产标准", current: false },
      { tag: "a", text: "进出口贸易", current: false },
      { tag: "button", text: "报告与口径", current: false },
    ]);
    expect(headerNavMatch![0]).not.toContain('role="menu"');
    // 保留右侧搜索图标、主题菜单与 <1024px 菜单抽屉触发按钮
    expect(headerMatch![0]).toContain('aria-label="全站搜索"');
    expect(headerMatch![0]).toContain("主题");
    expect(headerMatch![0]).toContain('aria-label="打开全站导航菜单"');

    // 公开门户不再渲染底部 TabBar 与 pb-tabbar
    expect(homeHtml).not.toContain("pb-tabbar");
    const outsideHeaderHtml = homeHtml.replace(headerMatch![0], "");
    expect(outsideHeaderHtml).not.toMatch(/<nav\b[^>]*aria-label="主导航"/);

    // 切换至 /trade 与 /regulation/registrations?tab=guideline 精确标出唯一当前槽位；/search 无业务高亮
    const tradeHeaderNav = renderShellAt("/trade").match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/)![0];
    expect(extractNavSlots(tradeHeaderNav).filter((s) => s.current).map((s) => s.text)).toEqual(["进出口贸易"]);

    const guidelineHeaderNav = renderShellAt("/regulation/registrations?tab=guideline").match(
      /<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/,
    )![0];
    expect(extractNavSlots(guidelineHeaderNav).filter((s) => s.current).map((s) => s.text)).toEqual(["政策监管"]);

    const searchHeaderNav = renderShellAt("/search?q=磁共振").match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/)![0];
    expect(extractNavSlots(searchHeaderNav).filter((s) => s.current)).toEqual([]);
  });

  it("前台公开搜索移除搜前下拉框并展示 V3.0 六域标签与 useId 搜索框，后台保留全部 5 项范围下拉", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const extractScopeOptions = (html: string) => {
      const selectMatch = html.match(/<select\b[^>]*aria-label="检索范围"[\s\S]*?<\/select>/);
      expect(selectMatch).not.toBeNull();
      return [...selectMatch![0].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({
        value: /value="([^"]*)"/.exec(m[1])?.[1] ?? "",
        selected: /\bselected(?:=""|="selected")?(?=[\s>]|$)/.test(m[1]),
        label: m[2].trim(),
      }));
    };

    const assertAccessibleSearchbox = (html: string) => {
      expect(html).toContain('role="search"');
      expect(html).not.toContain('id="system-indicator-search"');
      const labelMatch = /<label[^>]*for="([^"]+)"[^>]*>检索关键词<\/label>/.exec(html);
      expect(labelMatch).not.toBeNull();
      expect(html).toContain(`id="${labelMatch![1]}"`);
      expect(html).toContain('type="search"');
    };

    // 1. HeaderSearchPanel 移除搜前 <select aria-label="检索范围">，全站与子领域均无下拉框
    const panelHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/"]}>
          <HeaderSearchPanel onDone={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(panelHtml).not.toContain('aria-label="检索范围"');
    expect(panelHtml).not.toContain("<select");
    assertAccessibleSearchbox(panelHtml);

    const panelProductsScopeHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/search?scope=products"]}>
          <HeaderSearchPanel onDone={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(panelProductsScopeHtml).not.toContain('aria-label="检索范围"');
    expect(panelProductsScopeHtml).not.toContain("<select");
    expect(panelProductsScopeHtml).toContain("图迈 MT-1000");

    // 2. ScopedSearchBar(mode="public") 移除 <select>，展示 V3.0 六域徽标并兼容旧 ?scope=markets -> 产品与招采
    const domainCases = [
      { scopeParam: "registrations", expectedLabel: "领域：注册准入" },
      { scopeParam: "products", expectedLabel: "领域：产品与招采" },
      { scopeParam: "markets", expectedLabel: "领域：产品与招采" },
      { scopeParam: "enterprises", expectedLabel: "领域：企业与机构" },
      { scopeParam: "policies", expectedLabel: "领域：政策与监管" },
      { scopeParam: "standards", expectedLabel: "领域：知产与标准" },
      { scopeParam: "trade", expectedLabel: "领域：进出口贸易" },
    ] as const;

    for (const tc of domainCases) {
      const publicHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[`/search?scope=${tc.scopeParam}`]}>
            <ScopedSearchBar mode="public" />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(publicHtml).not.toContain('aria-label="检索范围"');
      expect(publicHtml).not.toContain("<select");
      expect(publicHtml).toContain(tc.expectedLabel);
      assertAccessibleSearchbox(publicHtml);
    }

    // 3. ScopedSearchBar(mode="admin") 不受影响，保留全部 5 项后台范围，且输入框同样改用 useId()
    const adminSearchHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin"]}>
          <ScopedSearchBar mode="admin" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(extractScopeOptions(adminSearchHtml).map((o) => [o.value, o.label])).toEqual(
      ADMIN_SCOPES.map((s) => [s.scope, s.label]),
    );
    expect(extractScopeOptions(adminSearchHtml)).toHaveLength(5);
    assertAccessibleSearchbox(adminSearchHtml);
  });

  it("Batch 2：150ms 防抖窗口内按 Enter 立即提交实时输入，宽泛词「联影」不生成直达卡不误跳，精确实体点击直达卡才直达", async () => {
    await preloadPublicSearchModules();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container, doc } = installInteractiveDomStub();

    let currentLocation = "";
    function LocationProbe() {
      const loc = useLocation();
      currentLocation = `${loc.pathname}${loc.search}${loc.hash}`;
      return null;
    }

    const findSearchInput = () =>
      container.findAll(
        (n) => n.tagName === "INPUT" && (n.type === "search" || n.getAttribute("type") === "search"),
      )[0];

    const setInputValue = async (input: NonNullable<ReturnType<typeof findSearchInput>>, nextVal: string) => {
      await act(async () => {
        input.focus();
        input.dispatchEvent({ type: "focusin", bubbles: true, target: input });
        const prev = input.value;
        input.value = nextVal;
        const tracker = (input as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker;
        tracker?.setValue(prev);
        input.dispatchEvent({ type: "input", bubbles: true, target: input });
        input.dispatchEvent({ type: "keyup", bubbles: true, target: input });
      });
    };

    // 1. HeaderSearchPanel：150ms 防抖窗口内输入精确型号「uMR Jupiter」直接按 Enter（未选建议项），必须以实时输入进 /search?q=uMR+Jupiter
    const onDone1 = vi.fn();
    const root1 = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root1.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/"]}>
            <LocationProbe />
            <HeaderSearchPanel onDone={onDone1} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const input1 = findSearchInput()!;
    expect(input1).toBeDefined();
    await setInputValue(input1, "uMR Jupiter");
    // 精确型号出现置顶直达建议卡，但不自动跳转
    const directCard1 = container.findAll((n) => n.getAttribute("data-testid") === "search-direct-match")[0];
    expect(directCard1).toBeDefined();
    expect(directCard1!.getAllText()).toContain("uMR Jupiter");
    expect(currentLocation).toBe("/");

    // 立刻（<150ms 防抖窗口内）在输入框按 Enter -> 提交实时输入到 /search?q=uMR+Jupiter
    await act(async () => {
      input1.dispatchEvent({ type: "keydown", key: "Enter", bubbles: true, target: input1 } as unknown as {
        type: string;
        bubbles: boolean;
        target: unknown;
      });
    });
    expect(onDone1).toHaveBeenCalledTimes(1);
    expect(currentLocation).toBe("/search?q=uMR+Jupiter");
    await act(async () => {
      root1.unmount();
    });

    // 2. HeaderSearchPanel：宽泛词「联影」不生成直达卡，按 Enter 进入 /search?q=... 而绝不误跳企业详情页
    const onDone2 = vi.fn();
    const root2 = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root2.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/"]}>
            <LocationProbe />
            <HeaderSearchPanel onDone={onDone2} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const input2 = findSearchInput()!;
    await setInputValue(input2, "联影");
    expect(container.findAll((n) => n.getAttribute("data-testid") === "search-direct-match")).toHaveLength(0);
    await act(async () => {
      input2.dispatchEvent({ type: "keydown", key: "Enter", bubbles: true, target: input2 } as unknown as {
        type: string;
        bubbles: boolean;
        target: unknown;
      });
    });
    expect(onDone2).toHaveBeenCalledTimes(1);
    expect(currentLocation).toBe(`/search?q=${encodeURIComponent("联影")}`);
    await act(async () => {
      root2.unmount();
    });

    // 3. HeaderSearchPanel：显式点击置顶直达卡（或 ArrowDown 聚焦后激活）才直达实体详情页 /products/umr-jupiter
    const onDone3 = vi.fn();
    const root3 = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root3.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/"]}>
            <LocationProbe />
            <HeaderSearchPanel onDone={onDone3} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const input3 = findSearchInput()!;
    await setInputValue(input3, "uMR Jupiter");
    const directCard3 = container.findAll((n) => n.getAttribute("data-testid") === "search-direct-match")[0]!;
    expect(directCard3).toBeDefined();
    await act(async () => {
      input3.dispatchEvent({ type: "keydown", key: "ArrowDown", bubbles: true, target: input3 } as unknown as {
        type: string;
        bubbles: boolean;
        target: unknown;
      });
    });
    expect(doc.activeElement === directCard3).toBe(true);
    await act(async () => {
      directCard3.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(onDone3).toHaveBeenCalledTimes(1);
    expect(currentLocation).toBe("/products/umr-jupiter");
    await act(async () => {
      root3.unmount();
    });

    // 4. ScopedSearchBar(mode="public")：150ms 内按 Enter 立即以实时值提交 /search?q=90181310，点击直达卡直达贸易税号
    const root4 = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root4.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/search"]}>
            <LocationProbe />
            <ScopedSearchBar mode="public" />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const input4 = findSearchInput()!;
    await setInputValue(input4, "90181310");
    const hsDirectCard = container.findAll((n) => n.getAttribute("data-testid") === "search-direct-match")[0];
    expect(hsDirectCard).toBeDefined();
    expect(hsDirectCard!.getAllText()).toContain("90181310");

    await act(async () => {
      input4.dispatchEvent({ type: "keydown", key: "Enter", bubbles: true, target: input4 } as unknown as {
        type: string;
        bubbles: boolean;
        target: unknown;
      });
    });
    expect(currentLocation).toBe("/search?q=90181310");

    // 再次打开并点击税号直达卡 -> 直达 /trade?...#trade-query
    await act(async () => {
      input4.focus();
      input4.dispatchEvent({ type: "focusin", bubbles: true, target: input4 });
    });
    const hsDirectCardAgain = container.findAll((n) => n.getAttribute("data-testid") === "search-direct-match")[0];
    expect(hsDirectCardAgain).toBeDefined();
    await act(async () => {
      hsDirectCardAgain!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(currentLocation).toBe("/trade?tab=hs&q=90181310#trade-query");
    await act(async () => {
      root4.unmount();
    });
  });
});
