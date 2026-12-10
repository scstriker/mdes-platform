import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  V2_SEED_CATALOG_RECORDS,
  type GlobalSearchResult,
  type RegImportResponse,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListResponse,
  type RegSummaryResponse,
  type RegUdiListResponse,
} from "@mdes/shared";
import { SYSTEM_INDICATORS } from "../src/content/system-v3";
import { demoFetch } from "../src/demo/demo-api";
import { errorMessage } from "../src/lib/api/errors";
import { queryKeys } from "../src/lib/api/queries";
import { getMapper } from "../src/lib/import-mappers";
import AdminImportPage from "../src/pages/admin/import";
import EnterpriseDetailPage from "../src/pages/enterprise-detail";
import ProductDetailPage from "../src/pages/product-detail";
import ProductsPage from "../src/pages/products";
import RegistrationsQueryPage from "../src/pages/registrations";
import GlobalSearchPage from "../src/pages/search";
import SystemDetailPage from "../src/pages/system-detail";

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

function installClickDomStub() {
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
  vi.stubGlobal("location", {
    href: "http://localhost/regulation/registrations",
    pathname: "/regulation/registrations",
    search: "",
    hash: "",
  });
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLFormElement", StubNode);
  vi.stubGlobal("HTMLSelectElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { container };
}

describe("Seam 4：注册与准入解析域前台联动、离线 demo-api 同构与轻量导入", () => {
  it("system-v3 与 import-mappers 标明 02/03 为解析混合类（▲ / mixed / text）且 05 UDI 对齐 V3.0 最小字段", () => {
    const ind02 = SYSTEM_INDICATORS.find((i) => i.seq === "02")!;
    const ind03 = SYSTEM_INDICATORS.find((i) => i.seq === "03")!;
    expect(ind02.channel).toBe("mixed");
    expect(ind02.dataForms).toContain("text");
    expect(ind02.parsingMark).toBe("▲");
    expect(ind03.channel).toBe("mixed");
    expect(ind03.dataForms).toContain("text");
    expect(ind03.parsingMark).toBe("▲");

    const m02 = getMapper("02")!;
    const m03 = getMapper("03")!;
    const m05 = getMapper("05")!;
    expect(m02.channel).toBe("mixed");
    expect(m02.parsingMark).toBe("▲");
    expect(m03.channel).toBe("mixed");
    expect(m03.parsingMark).toBe("▲");
    expect(m05.status).toBe("ready");
    expect(m05.fields.map((f) => f.key)).toEqual(
      expect.arrayContaining(["udi_di", "reg_no", "product_name", "model_spec", "package_level", "enterprise_name", "category_code", "source_url"]),
    );

    expect(errorMessage("REG_QUERY_INVALID", { param: "stage", value: "bad" })).toContain("stage");
    expect(errorMessage("REG_PAYLOAD_INVALID", { field: "approval_year", reason: "invalid", error_count: 2 })).toContain("2");
  });

  it("SystemDetailPage 在 /system/02、03、05 渲染实时注册聚合与 UDI 摘要图表，严格分列公示/审评/获批", () => {
    const qc = createTestQueryClient();

    for (const [seq, expectedTitle] of [
      ["02", "创新审批审评阶段分布"],
      ["03", "优先审批审评阶段分布"],
    ] as const) {
      const html = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[`/system/${seq}`]}>
            <Routes>
              <Route path="/system/:seq" element={<SystemDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
      const text = stripTags(html);
      expect(html).toContain(`data-testid="system-${seq}-live-summary"`);
      expect(text).toContain("▲");
      expect(text).toContain(expectedTitle);
      expect(text).toContain("公示中");
      expect(text).toContain("审评中");
      expect(text).toContain("已获批");
      expect(text).toContain("申请/公示年度与获批年度分列趋势");
      expect(html).toContain(`href="/regulation/registrations?tab=${seq === "02" ? "innovation" : "priority"}"`);
    }

    const html05 = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/system/05"]}>
          <Routes>
            <Route path="/system/:seq" element={<SystemDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text05 = stripTags(html05);
    expect(html05).toContain('data-testid="system-05-live-summary"');
    expect(text05).toContain("磁共振成像系统（06-09-03）真实 UDI-DI 企业分布");
    expect(text05).toContain("06971576830336");
    expect(text05).toContain("06971576830268");
    expect(html05).toContain('href="/products?channel=udi"');
  });

  it("AdminImportPage 为 02/03/05 提供轻量 JSON 导入模式同时保留通用观测值 CSV 切换", () => {
    const qc = createTestQueryClient();
    const html02 = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/import?seq=02"]}>
          <AdminImportPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text02 = stripTags(html02);
    expect(html02).toContain('data-testid="reg-json-import-flow"');
    expect(text02).toContain("解析 JSON（轻量导入）");
    expect(text02).toContain("通用观测值 CSV（兼容模板）");
    expect(text02).toContain("预检校验（dry_run）");
    expect(text02).toContain("确认原子写入");

    const html05 = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/import?seq=05"]}>
          <AdminImportPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text05 = stripTags(html05);
    expect(html05).toContain('data-testid="reg-json-import-flow"');
    expect(text05).toContain("UDI 最小字段 JSON（轻量导入）");

    // ?mode=csv 保留原有 CSV 导入通道
    const html05Csv = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/import?seq=05&mode=csv"]}>
          <AdminImportPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html05Csv).not.toContain('data-testid="reg-json-import-flow"');
    expect(stripTags(html05Csv)).toContain("选择 CSV 文件");
  });

  it("GlobalSearchPage 渲染服务端 reg_hits 并提供直达 /regulation/registrations 与 /products 的链接", () => {
    const qc = createTestQueryClient();
    const mockSearch: GlobalSearchResult = {
      query: "脑机接口",
      observations: { items: [], total: 0 },
      indicators: { items: [], total: 0 },
      v2_hits: [],
      reg_hits: [
        {
          id: "innov:2026-CQZ2600324",
          kind: "innovation",
          title: "植入式脑机接口手部运动功能代偿系统",
          subtitle: "博睿康医疗科技（上海）有限公司 · 已获批",
          code: "国械注准20263120537",
          region: "上海",
          stage: "approved",
          href: "/regulation/registrations?tab=innovation&id=innov%3A2026-CQZ2600324",
          source_label: "国家药监局（NMPA）",
        },
      ],
    };
    qc.setQueryData(queryKeys.search("脑机接口", 30), mockSearch);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/search?q=%E8%84%91%E6%9C%BA%E6%8E%A5%E5%8F%A3"]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);
    expect(text).toContain("植入式脑机接口手部运动功能代偿系统");
    expect(text).toContain("注册准入");
    expect(text).toContain("创新审批");
    expect(html).toContain('id="group-registrations"');
    expect(html).not.toContain('id="group-regulation/registrations"');
    expect(html).toContain('id="search-hit-reg-hit-innov:2026-CQZ2600324"');
    expect(html).toContain('href="/regulation/registrations?tab=innovation&amp;id=innov%3A2026-CQZ2600324"');
  });

  it("离线 demo-api 完整同构实现全部 5 个 /api/registrations/* 接口、错误码与 /api/search reg_hits", async () => {
    // 1. GET /api/registrations/special-reviews
    const listRes = await demoFetch("/api/registrations/special-reviews?channel=innovation");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as RegSpecialReviewListResponse;
    expect(listBody.total).toBe(15);
    expect(listBody.scope_notice).toContain("分开统计");

    // 非法查询参数返回 400 REG_QUERY_INVALID
    const badStage = await demoFetch("/api/registrations/special-reviews?stage=invalid_stage");
    expect(badStage.status).toBe(400);
    expect(((await badStage.json()) as { error: { code: string } }).error.code).toBe("REG_QUERY_INVALID");

    // 2. GET /api/registrations/special-reviews/:id + 404
    const detailRes = await demoFetch("/api/registrations/special-reviews/innov%3A2022-CQZ2200057");
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as RegSpecialReviewDetail;
    expect(detailBody.item.reg_no).toBe("国械注准20223061141");
    expect(detailBody.review_report_doc?.doc_id).toBe("doc:cmde-pdf:CQZ2200057");
    expect(detailBody.linked_udi.map((u) => u.udi_di)).toContain("06971576830336");

    const missDetail = await demoFetch("/api/registrations/special-reviews/non-existent-id");
    expect(missDetail.status).toBe(404);

    // 3. GET /api/registrations/summary
    const sumRes = await demoFetch("/api/registrations/summary");
    expect(sumRes.status).toBe(200);
    const sumBody = (await sumRes.json()) as RegSummaryResponse;
    expect(sumBody.innovation.by_stage).toEqual({ publicized: 2, under_review: 4, approved: 9, withdrawn: 0 });
    expect(sumBody.priority.total).toBe(12);
    expect(sumBody.udi.total).toBe(5);
    expect(sumBody.udi.distinct_reg_nos).toBe(5);

    // 4. GET /api/registrations/udi
    const udiRes = await demoFetch("/api/registrations/udi?model_slug=umr-880");
    expect(udiRes.status).toBe(200);
    const udiBody = (await udiRes.json()) as RegUdiListResponse;
    expect(udiBody.total).toBe(1);
    expect(udiBody.items[0]?.udi_di).toBe("06971576830268");
    expect(udiBody.items[0]?.reg_no).toBe("国械注准20213060700");

    // 5. GET /api/search 返回 reg_hits
    const searchRes = await demoFetch(`/api/search?q=${encodeURIComponent("鑫高益")}`);
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as GlobalSearchResult;
    expect(searchBody.reg_hits?.some((h) => h.id === "priority:CQZ2400150")).toBe(true);

    const udiSearchRes = await demoFetch("/api/search?q=06971576830336");
    const udiSearchBody = (await udiSearchRes.json()) as GlobalSearchResult;
    expect(udiSearchBody.reg_hits?.some((h) => h.kind === "udi" && h.href === "/products/umr-jupiter")).toBe(true);

    // 6. POST /api/registrations/import (dry_run invalid -> 200 invalid; dry_run valid -> 200 valid; write invalid -> 400; write valid -> 200 completed)
    const invalidReview = {
      ...REG_SEED_SPECIAL_REVIEWS[0]!,
      id: "innov:test-dry-run-invalid",
      review_stage: "publicized",
      approval_year: 2026,
      approval_date: "2026-11-20",
    };
    const dryInvalidRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify({
        target: "special_reviews",
        dry_run: true,
        special_reviews: [invalidReview],
      }),
    });
    expect(dryInvalidRes.status).toBe(200);
    const dryInvalidBody = (await dryInvalidRes.json()) as RegImportResponse;
    expect(dryInvalidBody.status).toBe("invalid");
    expect(dryInvalidBody.errors.some((e) => e.field === "approval_year")).toBe(true);

    const writeInvalidRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify({
        target: "special_reviews",
        dry_run: false,
        special_reviews: [invalidReview],
      }),
    });
    expect(writeInvalidRes.status).toBe(400);
    expect(((await writeInvalidRes.json()) as { error: { code: string } }).error.code).toBe("REG_PAYLOAD_INVALID");

    // 合法 UDI 幂等 dry_run 与原子写入（不破坏原 5 条 UDI 总数）
    const existingUdi = REG_SEED_MRI_UDI[0]!;
    const dryValidRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify({
        target: "udi",
        filename: "mri_udi_replay.json",
        dry_run: true,
        udi_items: [existingUdi],
      }),
    });
    expect(dryValidRes.status).toBe(200);
    expect(((await dryValidRes.json()) as RegImportResponse).status).toBe("valid");

    const commitRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify({
        target: "udi",
        filename: "mri_udi_replay.json",
        dry_run: false,
        source_docs: [REG_SEED_SOURCE_DOCS[0]!],
        udi_items: [existingUdi],
      }),
    });
    expect(commitRes.status).toBe(200);
    const commitBody = (await commitRes.json()) as RegImportResponse;
    expect(commitBody.status).toBe("completed");
    expect(commitBody.batch_id).toBeTruthy();

    // 7. 同批 payload 重复 ID（doc_id / id / udi_di）拦截，与后端路由完全同构
    const dupPayload = {
      target: "bundle",
      filename: "dup_ids.json",
      dry_run: true,
      source_docs: [REG_SEED_SOURCE_DOCS[0]!, REG_SEED_SOURCE_DOCS[0]!],
      special_reviews: [REG_SEED_SPECIAL_REVIEWS[0]!, REG_SEED_SPECIAL_REVIEWS[0]!],
      udi_items: [existingUdi, existingUdi],
    };
    const dupDryRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify(dupPayload),
    });
    expect(dupDryRes.status).toBe(200);
    const dupDryBody = (await dupDryRes.json()) as RegImportResponse;
    expect(dupDryBody.status).toBe("invalid");
    expect(dupDryBody.errors.some((e) => e.section === "source_docs" && e.field === "doc_id" && e.index === 1)).toBe(true);
    expect(dupDryBody.errors.some((e) => e.section === "special_reviews" && e.field === "id" && e.index === 1)).toBe(true);
    expect(dupDryBody.errors.some((e) => e.section === "udi_items" && e.field === "udi_di" && e.index === 1)).toBe(true);

    const dupWriteRes = await demoFetch("/api/registrations/import", {
      method: "POST",
      body: JSON.stringify({ ...dupPayload, dry_run: false }),
    });
    expect(dupWriteRes.status).toBe(400);
    expect(((await dupWriteRes.json()) as { error: { code: string } }).error.code).toBe("REG_PAYLOAD_INVALID");
  }, 15_000);

  it("证书深链带 tab=cert 且 /regulation/registrations 支持无 tab 的历史证号链接回落，同时允许手动收起自动展开行", async () => {
    const qc = createTestQueryClient();
    const uMR880Rec = V2_SEED_CATALOG_RECORDS.find((r) => r.slug === "umr-880")!;
    const uihRec = V2_SEED_CATALOG_RECORDS.find((r) => r.slug === "united-imaging")!;
    qc.setQueryData(queryKeys.catalogDetail("product_model", "umr-880"), { record: uMR880Rec, relations: [] });
    qc.setQueryData(queryKeys.catalogDetail("enterprise", "united-imaging"), { record: uihRec, relations: [] });

    // 1. 产品详情页、产品目录页、企业档案页的证书深链均包含 ?q=...&tab=cert
    const pdHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products/umr-880"]}>
          <Routes>
            <Route path="/products/:slug" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(pdHtml).toContain(
      `href="/regulation/registrations?q=${encodeURIComponent("国械注准20213060700")}&amp;tab=cert"`,
    );

    const productsHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/products"]}>
          <ProductsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(productsHtml).toContain(
      `href="/regulation/registrations?q=${encodeURIComponent("国械注准20213060700")}&amp;tab=cert"`,
    );

    const entHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(entHtml).toContain('href="/regulation/registrations?q=国械注准20223061141&amp;tab=cert"');

    // 2. 显式 ?q=国械注准20213060700&tab=cert 落到注册证书页签并命中记录；
    //    无 tab 遗留链接若已纳入三通道名录（如 国械注准20213060700）留在三通道工作台，未纳入者回落至注册证书页签
    const explicitCertHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="q=国械注准20213060700&tab=cert">
          <MemoryRouter initialEntries={["/regulation/registrations?q=国械注准20213060700&tab=cert"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(explicitCertHtml).toContain('data-testid="reg-directory-view"');
    expect(explicitCertHtml).toContain('data-mode="cert"');
    expect(explicitCertHtml).toContain('data-testid="reg-row-reg-cert-20213060700"');

    const regularInWorkspaceHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="q=国械注准20213060700">
          <MemoryRouter initialEntries={["/regulation/registrations?q=国械注准20213060700"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(regularInWorkspaceHtml).toContain('data-testid="reg-channel-compare-table"');
    expect(regularInWorkspaceHtml).toContain("磁共振成像系统");

    const legacyUnmatchedCertHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="q=国械注准20233060001">
          <MemoryRouter initialEntries={["/regulation/registrations?q=国械注准20233060001"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(legacyUnmatchedCertHtml).toContain('data-testid="reg-directory-view"');
    expect(legacyUnmatchedCertHtml).toContain('data-mode="cert"');

    // 3. 空查询 /regulation/registrations 默认落到「全部」三通道视图
    const defaultHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/regulation/registrations"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(defaultHtml).toMatch(/id="reg-tab-all"[^>]*aria-selected="true"/);

    // 4. 自动展开或 id 定位展开的条目点击「收起详情」可正常收起，再次点击「展开详情」可恢复展开
    vi.stubGlobal("fetch", demoFetch);
    const interactiveQc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const { container } = installClickDomStub();
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(
        <QueryClientProvider client={interactiveQc}>
          <NuqsTestingAdapter searchParams="tab=innovation&id=innov:2022-CQZ2200057">
            <MemoryRouter initialEntries={["/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057"]}>
              <RegistrationsQueryPage />
            </MemoryRouter>
          </NuqsTestingAdapter>
        </QueryClientProvider>,
      );
      await new Promise((r) => setTimeout(r, 400));
    });

    const getRow = () =>
      container.findAll((n) => n.getAttribute("data-testid") === "special-review-row-innov:2022-CQZ2200057")[0]!;
    const getToggleBtn = () =>
      getRow().findAll((n) => n.tagName === "BUTTON" && n.getAttribute("aria-expanded") !== null)[0]!;
    const getDetailInDrawer = () =>
      container.findAll((n) => n.getAttribute("data-testid") === "special-review-detail-innov:2022-CQZ2200057");

    expect(getRow()).toBeDefined();
    expect(container.findAll((n) => n.getAttribute("data-testid") === "reg-dossier-drawer")).toHaveLength(1);
    expect(getDetailInDrawer().length).toBe(1);
    expect(getToggleBtn().getAttribute("aria-expanded")).toBe("true");
    expect(getToggleBtn().getAllText()).toContain("收起");

    await act(async () => {
      getToggleBtn().dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getToggleBtn().getAttribute("aria-expanded")).toBe("false");
    expect(getToggleBtn().getAllText()).toContain("详细");
    expect(getDetailInDrawer().length).toBe(0);

    await act(async () => {
      getToggleBtn().dispatchEvent({ type: "click", bubbles: true });
    });
    expect(getToggleBtn().getAttribute("aria-expanded")).toBe("true");
    expect(getDetailInDrawer().length).toBe(1);

    await interactiveQc.cancelQueries();
    interactiveQc.clear();
    await act(async () => {
      root.unmount();
    });
  });

  it("GlobalSearchPage 搜索「磁共振」合并 8+ 条 reg_hits 与实时观测后，全页前 8 个 [id^=search-hit-] DOM 节点必以 uMR Jupiter 与 uMR 880 居索引 0、1，并支持 30+ 召回触顶与防串数", async () => {
    const searchRes = await demoFetch(`/api/search?q=${encodeURIComponent("磁共振")}&limit=30`);
    expect(searchRes.status).toBe(200);
    const baseSearchData = (await searchRes.json()) as GlobalSearchResult;
    expect((baseSearchData.reg_hits ?? []).length).toBeGreaterThanOrEqual(8);

    // 叠加 5 条实时观测记录，验证 #group-live-observations 置于 orderedGroups 之后，绝不挤占全页前 8
    const searchDataWithObs: GlobalSearchResult = {
      ...baseSearchData,
      observations: {
        total: 5,
        items: Array.from({ length: 5 }, (_, idx) => ({
          id: `obs-mri-${idx + 1}`,
          indicator_id: "REG-001",
          indicator_name: "磁共振实时观测记录",
          cluster_code: "REG",
          period: "2026-09",
          geo: "CN",
          dims: {},
          value_num: 100 + idx,
          value_text: null,
          unit: "台",
          batch_id: `batch-mri-${idx + 1}`,
          created_at: "2026-10-01T00:00:00Z",
        })),
      },
    };

    const qc = createTestQueryClient();
    qc.setQueryData(queryKeys.search("磁共振", 30), searchDataWithObs);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/search?q=${encodeURIComponent("磁共振")}`]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);
    expect(text).toContain("磁共振成像系统 · uMR Jupiter");
    expect(text).toContain("磁共振成像系统 · uMR 880");
    expect(html).toContain('id="group-products"');
    expect(html).toContain('id="group-registrations"');
    // 公开搜索彻底隐藏内部实时观测记录，不渲染 #group-live-observations 与 /admin/observations
    expect(html).not.toContain('id="group-live-observations"');
    expect(html).not.toContain('id="group-regulation/registrations"');
    expect(html).not.toContain("/admin/observations");
    expect(html.indexOf('id="group-products"')).toBeLessThan(html.indexOf('id="group-registrations"'));

    // 严格按全页 DOM 顺序断言前 8 个 [id^="search-hit-"] ID
    const allHitIds = [...html.matchAll(/\bid="(search-hit-[^"]+)"/g)].map((m) => m[1]!);
    const top8Ids = allHitIds.slice(0, 8);
    expect(top8Ids[0]).toBe("search-hit-mdl-umr-jupiter");
    expect(top8Ids[1]).toBe("search-hit-mdl-umr-880");
    expect(top8Ids).toContain("search-hit-mdl-umr-jupiter");
    expect(top8Ids).toContain("search-hit-mdl-umr-880");
    expect(html).toContain('id="search-hit-reg-hit-');

    // 召回触顶（30 条）：显示 30+ 与专题页全库检索注脚，且「查看全部」阈值 > 8
    const cappedRegHits = Array.from({ length: 30 }, (_, idx) => ({
      id: `innov:2026-CQZ2600${String(100 + idx)}`,
      kind: "innovation" as const,
      title: `磁共振创新审评样本 ${idx + 1}`,
      subtitle: "测试创新企业 · 审评中",
      code: `CQZ2600${String(100 + idx)}`,
      region: "上海",
      stage: "under_review" as const,
      href: `/regulation/registrations?tab=innovation&id=innov%3A2026-CQZ2600${String(100 + idx)}`,
      source_label: "国家药监局（NMPA）",
    }));
    const qcCapped = createTestQueryClient();
    qcCapped.setQueryData(queryKeys.search("磁共振", 30), {
      query: "磁共振",
      observations: { total: 0, items: [] },
      indicators: { total: 0, items: [] },
      v2_hits: [],
      reg_hits: cappedRegHits,
    } satisfies GlobalSearchResult);

    const cappedHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcCapped}>
        <MemoryRouter initialEntries={[`/search?q=${encodeURIComponent("磁共振")}`]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const cappedText = stripTags(cappedHtml);
    expect(cappedText).toContain("30+");
    expect(cappedText).toContain("已按相关度展示前 30 条，进入专题页可检索全库");

    // 强校验 query 一致性防串数：缓存中若存在其他关键词结果，绝不混入当前页面
    const qcStale = createTestQueryClient();
    qcStale.setQueryData(queryKeys.search("磁共振", 30), {
      query: "旧关键词串数测试",
      observations: { total: 9, items: [] },
      indicators: { total: 0, items: [] },
      v2_hits: [],
      reg_hits: [
        {
          id: "priority:STALE99999",
          kind: "priority",
          title: "不应出现的串数记录",
          subtitle: "陈旧查询结果",
          code: "CQZ9999999",
          region: "北京",
          stage: "approved",
          href: "/regulation/registrations?tab=priority&id=priority%3ASTALE99999",
          source_label: "国家药监局（NMPA）",
        },
      ],
    } satisfies GlobalSearchResult);

    const staleHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcStale}>
        <MemoryRouter initialEntries={[`/search?q=${encodeURIComponent("磁共振")}`]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(staleHtml).not.toContain("不应出现的串数记录");
    expect(staleHtml).not.toContain('id="group-live-observations"');
    expect(stripTags(staleHtml)).not.toContain("实时观测");
  });

  it("?id=... 深链定位仅展开命中的单条记录并只触发 1 次详情请求（杜绝 15/12 行 N+1 并发风暴）", async () => {
    const requestedUrls: string[] = [];
    const fetchSpy = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      return demoFetch(url, init);
    });
    vi.stubGlobal("fetch", fetchSpy);

    const { container } = installClickDomStub();

    // 1) 创新审批 15 行 + ?id=innov:2026-CQZ2600324 -> 仅展开目标 1 行、仅请求 1 次详情接口
    {
      requestedUrls.length = 0;
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });
      const root = createRoot(container as unknown as Element);
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter searchParams="tab=innovation&id=innov:2026-CQZ2600324">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=innovation&id=innov%3A2026-CQZ2600324"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
        await new Promise((r) => setTimeout(r, 400));
      });

      const allRows = container.findAll((n) => (n.getAttribute("data-testid") ?? "").startsWith("special-review-row-"));
      const expandedDetails = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-detail-"),
      );
      const expandedButtons = container.findAll(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-expanded") === "true",
      );
      const detailRequests = requestedUrls.filter((u) => /\/api\/registrations\/special-reviews\/[^/?]+/.test(u));

      expect(allRows).toHaveLength(15);
      expect(expandedDetails).toHaveLength(1);
      expect(expandedDetails[0]?.getAttribute("data-testid")).toBe("special-review-detail-innov:2026-CQZ2600324");
      expect(expandedButtons).toHaveLength(1);
      expect(detailRequests).toEqual(["/api/registrations/special-reviews/innov%3A2026-CQZ2600324"]);

      await act(async () => {
        root.unmount();
      });
    }

    // 2) 优先审批 12 行 + ?id=priority:CQZ2400150 -> 仅展开目标 1 行、仅请求 1 次详情接口
    {
      requestedUrls.length = 0;
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });
      const root = createRoot(container as unknown as Element);
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter searchParams="tab=priority&id=priority:CQZ2400150">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=priority&id=priority%3ACQZ2400150"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
        await new Promise((r) => setTimeout(r, 400));
      });

      const allRows = container.findAll((n) => (n.getAttribute("data-testid") ?? "").startsWith("special-review-row-"));
      const expandedDetails = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-detail-"),
      );
      const detailRequests = requestedUrls.filter((u) => /\/api\/registrations\/special-reviews\/[^/?]+/.test(u));

      expect(allRows).toHaveLength(12);
      expect(expandedDetails).toHaveLength(1);
      expect(expandedDetails[0]?.getAttribute("data-testid")).toBe("special-review-detail-priority:CQZ2400150");
      expect(detailRequests).toEqual(["/api/registrations/special-reviews/priority%3ACQZ2400150"]);

      await act(async () => {
        root.unmount();
      });
    }

    // 3) 2 行筛选结果带 ?id=... 时也只展开目标 1 行；无 ?id 时保留 <=2 行自动展开
    {
      requestedUrls.length = 0;
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });
      const root = createRoot(container as unknown as Element);
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter searchParams="tab=innovation&stage=publicized&id=innov:2026-19-tingsheng">
              <MemoryRouter
                initialEntries={[
                  "/regulation/registrations?tab=innovation&stage=publicized&id=innov%3A2026-19-tingsheng",
                ]}
              >
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
        await new Promise((r) => setTimeout(r, 400));
      });

      const allRows = container.findAll((n) => (n.getAttribute("data-testid") ?? "").startsWith("special-review-row-"));
      const expandedDetails = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-detail-"),
      );
      const detailRequests = requestedUrls.filter((u) => /\/api\/registrations\/special-reviews\/[^/?]+/.test(u));

      expect(allRows).toHaveLength(2);
      expect(expandedDetails).toHaveLength(1);
      expect(expandedDetails[0]?.getAttribute("data-testid")).toBe("special-review-detail-innov:2026-19-tingsheng");
      expect(detailRequests).toEqual(["/api/registrations/special-reviews/innov%3A2026-19-tingsheng"]);

      await qc.cancelQueries();
      qc.clear();
      await act(async () => {
        root.unmount();
      });
    }

    {
      requestedUrls.length = 0;
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });
      const root = createRoot(container as unknown as Element);
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <NuqsTestingAdapter searchParams="tab=innovation&stage=publicized">
              <MemoryRouter initialEntries={["/regulation/registrations?tab=innovation&stage=publicized"]}>
                <RegistrationsQueryPage />
              </MemoryRouter>
            </NuqsTestingAdapter>
          </QueryClientProvider>,
        );
        await new Promise((r) => setTimeout(r, 400));
      });

      const expandedDetails = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-detail-"),
      );
      // 方式 B 采用右侧单档案抽屉：无 ?id 时保持主表清爽不自动弹抽屉，避免遮挡与多余详情请求
      expect(expandedDetails).toHaveLength(0);
      const firstRow = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-row-"),
      )[0];
      expect(firstRow).toBeDefined();
      const firstRowBtn = firstRow!.findAll(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-expanded") === "false",
      )[0];
      expect(firstRowBtn).toBeDefined();
      await act(async () => {
        firstRowBtn!.dispatchEvent({ type: "click", bubbles: true });
        await new Promise((r) => setTimeout(r, 260));
      });
      const openedDetails = container.findAll((n) =>
        (n.getAttribute("data-testid") ?? "").startsWith("special-review-detail-"),
      );
      expect(openedDetails).toHaveLength(1);

      await qc.cancelQueries();
      qc.clear();
      await act(async () => {
        root.unmount();
      });
    }
  });
});
