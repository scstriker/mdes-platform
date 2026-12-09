import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toStatisticListItem, V2_SEED_STATISTICS, type StatisticListPage } from "@mdes/shared";
import { queryKeys } from "../src/lib/api/queries";
import EnterprisesPage from "../src/pages/enterprises";
import { ENTERPRISE_POOL_ROWS } from "../src/pages/enterprises/data";
import MarketsPage from "../src/pages/markets";
import ProductsPage from "../src/pages/products";
import RegistrationsQueryPage from "../src/pages/registrations";
import RegistrationCertificatesPage from "../src/pages/registrations/certificates";
import RegistrationGuidelinesPage from "../src/pages/registrations/guidelines";
import StatisticsIndexPage from "../src/pages/statistics";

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

/** 极简事件 DOM 桩：用于验证客户端 <Navigate> 旧书签重定向与勾选对比交互 */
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

describe("Batch 4：核心查询列表页极简重构契约", () => {
  it("MarketsPage 使用统一 PageHead、无内嵌大图与快捷筛选演示按钮，保留公开采购与临床启用及底部单一参考行", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/markets"]}>
          <Routes>
            <Route path="/markets" element={<MarketsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 统一极简页头：<h1>品类市场</h1>，无眉标、无自我介绍导语、无快捷筛选演示按钮
    expect(html).toMatch(/<h1[^>]*>品类市场<\/h1>/);
    expect(text).not.toContain("品类市场监测");
    expect(text).not.toContain("先限定产品品类");
    expect(text).not.toContain("快捷筛选");
    expect(text).not.toContain("点击型号可查看");
    expect(text).not.toContain("(mri)");
    expect(text).not.toContain("(surgical-robot)");
    expect(text).toContain("磁共振成像");
    expect(text).toContain("手术机器人");

    // 彻底移除内嵌统计大图与复述数字的说明块
    expect(html).not.toContain('data-statistic-id="');
    expect(html).not.toContain('data-slot="figure-canvas"');
    expect(text).not.toContain("样本覆盖与全国规模口径说明");
    expect(text).not.toContain("单笔公开采购样本与全国销售规模严格分列");

    // 保留首屏公开采购记录表与 WXZB(2024)-016 / 4,980 万元 / 原公告链接
    expect(text).toContain("公开采购记录");
    expect(text).toContain("西安交通大学第二附属医院");
    expect(text).toContain("WXZB(2024)-016");
    expect(text).toContain("4,980 万元");
    expect(html).toContain("xjefy.cn/defsyy/info/2191/424301.htm");

    // 保留深圳龙华医院临床启用记录，且无凑数绿色 Tag
    expect(text).toContain("深圳市龙华区中心医院");
    expect(text).toContain("2024-08-10");
    expect(html).toContain("szlhq.gov.cn");
    expect(html).not.toContain("bg-success-bg");

    // 底部单一清晰参考行直达统计与两类海关税号，且页面可见文案不暴露 STAT- 内部编码
    expect(html).toContain('href="/statistics/STAT-TRD-MRI-HS8"');
    expect(html).toContain('href="/trade?tab=hs&amp;q=90181310#trade-query"');
    expect(html).toContain('href="/trade?tab=hs&amp;q=90181390#trade-query"');
    expect(text).toContain("成套装置");
    expect(text).toContain("零件");
    expect(text).not.toContain("STAT-");
  });

  it("ProductsPage 无「并排比较样板」演示按钮与英文品类括号，保留真实勾选对比与旧书签处理", async () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products"]}>
          <Routes>
            <Route path="/products" element={<ProductsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 统一极简页头，无演示按钮、无眉标导语、无英文括号、无灰色分流条与冗余小标题
    expect(html).toMatch(/<h1[^>]*>产品型号<\/h1>/);
    expect(text).not.toContain("与 uMR 880 并排比较样板");
    expect(text).not.toContain("并排比较样板");
    expect(text).not.toContain("(mri)");
    expect(text).not.toContain("(surgical-robot)");
    expect(text).not.toContain("一等公民实体目录");
    expect(text).not.toContain("需检索注册证原文");
    expect(text).toContain("磁共振成像");
    expect(text).toContain("手术机器人");

    // 保留真实勾选对比控件
    expect(html).toContain('role="checkbox"');
    expect(html).toContain("选择 uMR Jupiter 加入对比");
    expect(html).toContain("选择 uMR 880 加入对比");

    // 保留 ?compare= 并排比较面板
    const compareHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products?compare=umr-jupiter,umr-880"]}>
          <Routes>
            <Route path="/products" element={<ProductsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const compareText = stripTags(compareHtml);
    expect(compareHtml).toContain('id="product-comparison-panel"');
    expect(compareText).toContain("5.0 T（超导磁体）");
    expect(compareText).toContain("3.0 T（超导磁体）");
    expect(compareText).toContain("CQZ2200057 第 4 页");

    // 保留 ?channel=udi 展开真实磁共振 UDI-DI 包装层级，并展示全部 5 条真实磁共振 UDI-DI 与 UDID 官方直链
    const udiHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products?channel=udi"]}>
          <Routes>
            <Route path="/products" element={<ProductsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(udiHtml).toContain("06971576830336");
    expect(udiHtml).toContain("06971576830268");
    expect(udiHtml).toContain("国械注准20213060700");
    expect(udiHtml).toContain("06938964322125");
    expect(udiHtml).toContain("06970167442248");
    expect(udiHtml).toContain("04056869039176");
    expect(udiHtml).toContain("udi.nmpa.gov.cn/showDetailCX.html");
    expect(udiHtml).not.toContain("06971928370016");

    // 保留 ?channel=priority 旧书签跳转至注册与准入库，并保留原 q 参数
    const { container } = installInteractiveDomStub();
    let landedPath = "";
    function LocationProbe() {
      const loc = useLocation();
      landedPath = `${loc.pathname}${loc.search}`;
      return null;
    }
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/products?channel=priority&q=心脏"]}>
            <LocationProbe />
            <Routes>
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/regulation/registrations" element={<div>REDIRECTED_REG</div>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    expect(landedPath).toBe("/regulation/registrations?tab=priority&q=%E5%BF%83%E8%84%8F");
    expect(container.getAllText()).toContain("REDIRECTED_REG");

    // 真实勾选交互：在 /products 勾选两个同品类型号可实时开启 #product-comparison-panel
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter key="products-interactive" initialEntries={["/products"]}>
            <LocationProbe />
            <Routes>
              <Route path="/products" element={<ProductsPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    const jupiterBox = container.findAll(
      (n) => n.getAttribute("role") === "checkbox" && n.getAttribute("aria-label") === "选择 uMR Jupiter 加入对比",
    )[0];
    const umr880Box = container.findAll(
      (n) => n.getAttribute("role") === "checkbox" && n.getAttribute("aria-label") === "选择 uMR 880 加入对比",
    )[0];
    expect(jupiterBox).toBeDefined();
    expect(umr880Box).toBeDefined();

    await act(async () => {
      jupiterBox!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(landedPath).toBe("/products?compare=umr-jupiter");

    await act(async () => {
      umr880Box!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(landedPath).toBe("/products?compare=umr-jupiter%2Cumr-880");
    expect(container.findAll((n) => n.getAttribute("id") === "product-comparison-panel")).toHaveLength(1);

    await act(async () => {
      root.unmount();
    });
  });

  it("EnterprisesPage 与数据源无「加载 5 家影像龙头对标样本」和 R&D 缩写，保留勾选对比与筛选", async () => {
    // 数据源 enterprises/data.ts 中零 R&D 残留
    for (const row of ENTERPRISE_POOL_ROWS) {
      expect(row.revenueAndRd).not.toContain("R&D");
      expect(row.revenueAndRd).toContain("研发占比");
    }

    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises"]}>
          <Routes>
            <Route path="/enterprises" element={<EnterprisesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 统一极简页头，无演示按钮、无 R&D、无眉标导语、无未配对 tablist
    expect(html).toMatch(/<h1[^>]*>企业档案<\/h1>/);
    expect(text).not.toContain("加载 5 家影像龙头对标样本");
    expect(text).not.toContain("R&D");
    expect(text).not.toContain("法人主体与财报披露口径核验");
    expect(text).not.toContain("勾选 2–5 家可启动");
    expect(text).toContain("研发占比 18.99%");
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain('aria-pressed="true"');

    // 保留真实勾选对比控件
    expect(html).toContain('role="checkbox"');
    expect(html).toContain("勾选 上海联影医疗科技股份有限公司 加入多企业对标");

    // 保留 ?group=ashare&province=上海 筛选
    const filteredHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises?group=ashare&province=上海"]}>
          <Routes>
            <Route path="/enterprises" element={<EnterprisesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const filteredText = stripTags(filteredHtml);
    expect(filteredText).toContain("上海联影医疗科技股份有限公司");
    expect(filteredText).toContain("上海奕瑞光电子科技股份有限公司");
    expect(filteredText).not.toContain("深圳迈瑞生物医疗电子股份有限公司");

    // 保留 ?compare= 多企业横向对标面板且无可见 STAT- 编码
    const compareHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises?compare=united-imaging,iray"]}>
          <Routes>
            <Route path="/enterprises" element={<EnterprisesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const compareText = stripTags(compareHtml);
    expect(compareHtml).toContain('id="enterprise-benchmark-panel"');
    expect(compareText).toContain("多企业横向对标（已选 2/5 家）");
    expect(compareText).toContain("18.99%");
    expect(compareText).not.toContain("STAT-");

    // 真实勾选交互：在 /enterprises 勾选 2 家企业可实时开启 #enterprise-benchmark-panel
    const { container } = installInteractiveDomStub();
    let landedPath = "";
    function LocationProbe() {
      const loc = useLocation();
      landedPath = `${loc.pathname}${loc.search}`;
      return null;
    }
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/enterprises?group=ashare&province=上海"]}>
            <LocationProbe />
            <Routes>
              <Route path="/enterprises" element={<EnterprisesPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    const uihBox = container.findAll(
      (n) =>
        n.getAttribute("role") === "checkbox" &&
        n.getAttribute("aria-label") === "勾选 上海联影医疗科技股份有限公司 加入多企业对标",
    )[0];
    const irayBox = container.findAll(
      (n) =>
        n.getAttribute("role") === "checkbox" &&
        n.getAttribute("aria-label") === "勾选 上海奕瑞光电子科技股份有限公司 加入多企业对标",
    )[0];
    expect(uihBox).toBeDefined();
    expect(irayBox).toBeDefined();

    await act(async () => {
      uihBox!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(landedPath).toContain("compare=united-imaging");

    await act(async () => {
      irayBox!.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(landedPath).toContain("compare=united-imaging%2Ciray");
    expect(container.findAll((n) => n.getAttribute("id") === "enterprise-benchmark-panel")).toHaveLength(1);

    await act(async () => {
      root.unmount();
    });
  });

  it("StatisticsIndexPage 使用统一 PageHead、列表行零 STAT-/版本号/V3- 工程编码，每行最多 1 枚关键标签且保留数值与微图", () => {
    const qc = createTestQueryClient();
    const listPage: StatisticListPage = {
      items: V2_SEED_STATISTICS.map((s) => toStatisticListItem(s, s.version)),
      total: V2_SEED_STATISTICS.length,
      limit: 100,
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

    // DIKW 成果库页头与 6 形态导航，无工程术语
    expect(html).toMatch(/<h1[^>]*>ITEI 研判 · 成果库<\/h1>/);
    expect(text).not.toContain("一等公民标准统计对象");
    expect(text).not.toContain("4-Sheet Excel");
    expect(text).not.toContain("口径红线");

    // 列表行可见文案中零 STAT-、零版本工程码、零 V3- 标签、零工作台/复制引用按钮
    expect(text).not.toContain("STAT-");
    expect(text).not.toContain("版本 v");
    expect(text).not.toMatch(/V3-\d{2}/);
    expect(text).not.toContain("打开统计工作台");
    expect(text).not.toContain("复制引用");

    // 逐行核验：保留结论标题链接、平实灰字来源/期间/单位元数据、指标回溯行、右侧读数与趋势微图，且每行最多 1 枚 Tag
    const rows = html.match(/<article[^>]*data-testid="stat-row-[^"]+"[\s\S]*?<\/article>/g) ?? [];
    expect(rows.length).toBe(V2_SEED_STATISTICS.length);
    for (const rowHtml of rows) {
      expect(rowHtml).toMatch(/href="\/statistics\/STAT-[^"]+"/);
      const tagDots = rowHtml.match(/rounded-pill/g) ?? [];
      expect(tagDots.length).toBeLessThanOrEqual(1);
    }

    // 具体内容核验（联影研发占比 + 微图）
    expect(text).toContain("上海联影医疗研发投入总额占营业收入比例变化");
    expect(text).toContain("上海联影医疗科技股份有限公司");
    expect(text).toContain("18.99%");
    expect(html).toContain('role="img"');
    expect(html).toContain("<polyline");
  });

  it("RegistrationsQueryPage 升级为三通道医疗器械注册准入工作台、支持全部/常规/创新/优先切换、真源产品图与列表页诚实降级", () => {
    const qc = createTestQueryClient();
    const innovHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="tab=innovation&id=innov:2022-CQZ2200057">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const innovText = stripTags(innovHtml);
    expect(innovHtml).toMatch(/<h1[^>]*>医疗器械注册准入<\/h1>/);
    expect(innovHtml).toContain('data-testid="reg-channel-compare-table"');
    expect(innovHtml).not.toContain('data-testid="reg-scope-notice"');
    expect(innovHtml).not.toContain('id="reg-tab-cert"');
    expect(innovHtml).not.toContain('id="reg-tab-guideline"');
    expect(innovHtml).toContain('id="reg-tab-all"');
    expect(innovHtml).toContain('id="reg-tab-regular"');
    expect(innovText).toContain("常规注册");
    expect(innovText).toContain("创新审批");
    expect(innovText).toContain("优先审批");
    expect(innovText).toContain("使用范围");
    expect(innovText).toContain("注册审批名录");
    expect(innovText).toContain("注册审批统计综述");
    expect(innovText).toContain("共 15 条");
    expect(innovText).toContain("拥有核心技术中国发明专利");
    expect(innovText).toContain("临床急需且国内尚无同品种获准注册");
    expect(innovText).toContain("公示中");
    expect(innovText).toContain("审评中");
    expect(innovText).toContain("已批准上市");
    expect(innovText).not.toContain("重点赛道");
    expect(innovHtml).toContain('data-testid="special-review-detail-innov:2022-CQZ2200057"');
    expect(innovHtml).toContain('data-testid="reg-dossier-product-image"');
    expect(innovHtml).toContain("/images/products/innov-umr-jupiter.png");
    expect(innovText).toContain("查看官方原件");
    expect(innovText).toContain("国械注准20223061141");
    expect(innovText).toContain("06971576830336");
    expect(innovText).toContain("国家药监局器审中心《产品技术审评报告》");
    expect(innovHtml).toContain("udi.nmpa.gov.cn/showDetailCX.html");

    // 列表页链接诚实降级 + 无外观实拍图新品不渲染占位框（宁缺毋滥）
    const pubHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="tab=innovation&id=innov:2026-19-chuangxin">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=innovation&id=innov%3A2026-19-chuangxin"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const pubText = stripTags(pubHtml);
    expect(pubText).toContain("器审中心公示栏目");
    expect(pubHtml).toContain("https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html");
    expect(pubHtml).not.toContain('data-testid="reg-dossier-product-image"');

    // 常规注册通道 + 真源产品图
    const regularHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="tab=regular&id=regular:国械注准20213060700">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=regular&id=regular%3A%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620213060700"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(regularHtml).toMatch(/id="reg-tab-regular"[^>]*aria-selected="true"/);
    expect(regularHtml).toContain('data-testid="reg-dossier-product-image"');
    expect(regularHtml).toContain("/images/products/reg-umr-880.png");

    // 优先审批 Tab + 深链展开 Spin MRI (CQZ2400150)
    const priorityHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="tab=priority&id=priority:CQZ2400150">
          <MemoryRouter initialEntries={["/regulation/registrations?tab=priority&id=priority%3ACQZ2400150"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const priorityText = stripTags(priorityHtml);
    expect(priorityHtml).toMatch(/id="reg-tab-priority"[^>]*aria-selected="true"/);
    expect(priorityHtml).toContain('data-testid="special-review-detail-priority:CQZ2400150"');
    expect(priorityHtml).toContain("/images/products/pri-spin-mri.jpg");
    expect(priorityText).toContain("鑫高益医疗设备股份有限公司");
    expect(priorityText).toContain("Spin MRI");
    expect(priorityText).toContain("国械注准20253060346");

    // 独立专页：注册证书 (/regulation/certificates) 与 注册审查指导原则 (/policies/guidelines)
    const certPageHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/regulation/certificates"]}>
            <RegistrationCertificatesPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(certPageHtml).toMatch(/<h1[^>]*>医疗器械注册证书<\/h1>/);
    expect(certPageHtml).toContain('data-testid="reg-row-reg-cert-20223061141"');

    const guidePageHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/policies/guidelines"]}>
            <RegistrationGuidelinesPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(guidePageHtml).toMatch(/<h1[^>]*>注册审查指导原则<\/h1>/);
    expect(guidePageHtml).toContain('data-testid="reg-row-reg-gd-mri-2024"');
  });
});
