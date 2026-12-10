import { readFileSync } from "node:fs";
import path from "node:path";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCatalogRecordHref,
  TRADE_DICT_202601_HS8,
  TRADE_DICT_202601_HS8_SET,
  type GlobalSearchResult,
  type RegSearchHit,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { api } from "../src/lib/api";
import { matchStrictIdentifier } from "../src/lib/search/identifier-matcher";
import {
  isFreshGlobalSearchData,
  preloadPublicSearchModules,
  PUBLIC_SEARCH_DEBOUNCE_MS,
  usePublicSearch,
  type UsePublicSearchResult,
} from "../src/lib/search/use-public-search";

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
    setAttribute() {}
    removeAttribute() {}
    addEventListener() {}
    removeEventListener() {}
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
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = win;

  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", StubElement);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  return { container };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("共享 164 码 HS8 白名单与 buildCatalogRecordHref 规范链接", () => {
  it("TRADE_DICT_202601_HS8 与迁移 0004_seed_trade_dict_202601.sql 的 164 项税号逐条完全对齐", () => {
    const sqlPath = path.resolve(__dirname, "../../api/migrations/0004_seed_trade_dict_202601.sql");
    const sql = readFileSync(sqlPath, "utf8");
    const fromMigration = [...sql.matchAll(/VALUES \('202601', '(\d{8})'/g)].map((m) => m[1]!);

    expect(fromMigration).toHaveLength(164);
    expect(TRADE_DICT_202601_HS8).toHaveLength(164);
    expect(TRADE_DICT_202601_HS8_SET.size).toBe(164);
    expect([...TRADE_DICT_202601_HS8]).toEqual(fromMigration);
    expect(TRADE_DICT_202601_HS8_SET.has("90181310")).toBe(true);
    expect(TRADE_DICT_202601_HS8_SET.has("90223000")).toBe(true);
    expect(TRADE_DICT_202601_HS8_SET.has("38221900")).toBe(true);
    expect(TRADE_DICT_202601_HS8_SET.has("20261202")).toBe(false);
    expect(TRADE_DICT_202601_HS8_SET.has("12345678")).toBe(false);
  });

  it("buildCatalogRecordHref 对 registration 按 subkind 输出规范 tab=guideline | priority | innovation | cert", () => {
    expect(
      buildCatalogRecordHref({
        kind: "registration",
        slug: "cmde-guideline-mri-registration",
        code: "国家药监局通告2024年第18号",
        title: "磁共振成像系统注册审查指导原则",
        subkind: "guideline",
      }),
    ).toBe(
      "/regulation/registrations?tab=guideline&q=%E5%9B%BD%E5%AE%B6%E8%8D%AF%E7%9B%91%E5%B1%80%E9%80%9A%E5%91%8A2024%E5%B9%B4%E7%AC%AC18%E5%8F%B7",
    );

    expect(
      buildCatalogRecordHref({
        kind: "registration",
        slug: "priority-rare-disease-implant-2024",
        code: "优先审批公示2024-09号",
        title: "优先审批决定",
        subkind: "priority",
      }),
    ).toBe("/regulation/registrations?tab=priority&q=%E4%BC%98%E5%85%88%E5%AE%A1%E6%89%B9%E5%85%AC%E7%A4%BA2024-09%E5%8F%B7");

    expect(
      buildCatalogRecordHref({
        kind: "registration",
        slug: "nmpa-20223061141",
        code: "国械注准20223061141",
        title: "磁共振成像系统",
        subkind: "innov",
      }),
    ).toBe("/regulation/registrations?tab=innovation&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141");

    expect(
      buildCatalogRecordHref({
        kind: "registration",
        slug: "nmpa-20213060700",
        code: "国械注准20213060700",
        title: "磁共振成像系统",
        subkind: "reg",
      }),
    ).toBe("/regulation/registrations?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620213060700");
  });
});

describe("matchStrictIdentifier 严格标识符与精确实体直达", () => {
  it("8 位海关税号：仅接受 164 码白名单（含四位加点），严格拒绝日期 20261202 / 2026.12.02 / 12345678", () => {
    for (const [input, expectedCode] of [
      ["90181310", "90181310"],
      ["9022.3000", "90223000"],
      ["38221900", "38221900"],
    ] as const) {
      const m = matchStrictIdentifier(input);
      expect(m, input).not.toBeNull();
      expect(m?.kind).toBe("hs8");
      expect(m?.canonicalCode).toBe(expectedCode);
      expect(m?.scope).toBe("/trade");
      expect(m?.href).toBe(`/trade?tab=hs&q=${expectedCode}#trade-query`);
    }

    // 传入实时贸易快照时附带 period= 与实时商品名
    const liveTrade = {
      status: "published",
      period: "2026-10",
      hsItems: [
        {
          hs8: "90181310",
          hs6: "901813",
          itemName: "成套的核磁共振成像装置",
          category: "医用诊断装备",
        },
      ],
    } as unknown as TradeOverviewPublished;
    const liveHit = matchStrictIdentifier("9018.1310", { liveTrade });
    expect(liveHit?.href).toBe("/trade?period=2026-10&tab=hs&q=90181310#trade-query");
    expect(liveHit?.title).toContain("成套的核磁共振成像装置");

    // 严格拒绝非医疗器械 8 位数字与日期格式
    for (const bad of ["20261202", "2026.12.02", "12345678", "9018131", "901813100"]) {
      expect(matchStrictIdentifier(bad), bad).toBeNull();
    }
  });

  it("14 位 UDI-DI：全程字符串保留前导零，优先命中 regHits 真实 href，拒绝 13/15 位数字", () => {
    const udiRegHits: RegSearchHit[] = [
      {
        id: "06971576830336",
        kind: "udi",
        title: "磁共振成像系统（uMR Jupiter）",
        subtitle: "上海联影医疗科技股份有限公司 · 国械注准20223061141",
        code: "06971576830336",
        href: "/products/umr-jupiter",
        source_label: "国家药监局 UDID",
      },
      {
        id: "06938964322125",
        kind: "udi",
        title: "超导磁共振成像系统（i_Vision 1.5T）",
        subtitle: "北京万东医疗科技股份有限公司 · 国械注准20223060064",
        code: "06938964322125",
        href: "/products?channel=udi&q=06938964322125",
        source_label: "国家药监局 UDID",
      },
    ];

    // 命中 regHits 时直接沿用真实 href 且保留前导零
    const jupiterFromReg = matchStrictIdentifier("06971576830336", { regHits: udiRegHits });
    expect(jupiterFromReg).toMatchObject({
      kind: "udi",
      canonicalCode: "06971576830336",
      scope: "/products",
      href: "/products/umr-jupiter",
    });

    // 无 regHits 时：种子关联型号直达型号页，其余回退 /products?channel=udi&q=<udi14>
    expect(matchStrictIdentifier("06971576830336")?.href).toBe("/products/umr-jupiter");
    expect(matchStrictIdentifier("06971576830268")?.href).toBe("/products/umr-880");
    expect(matchStrictIdentifier("06938964322125")).toMatchObject({
      kind: "udi",
      canonicalCode: "06938964322125",
      href: "/products?channel=udi&q=06938964322125",
    });
    expect(matchStrictIdentifier("04056869039176")).toMatchObject({
      kind: "udi",
      canonicalCode: "04056869039176",
      href: "/products?channel=udi&q=04056869039176",
    });

    // 拒绝 13 位或 15 位数字
    expect(matchStrictIdentifier("0697157683033")).toBeNull();
    expect(matchStrictIdentifier("069715768303360")).toBeNull();
  });

  it("器审受理号：覆盖 CQZ / CSZ / JSZ / JQZ / CQTS 大小写无关，优先 regHits 真实 href，拒绝非法前缀", () => {
    const regHits: RegSearchHit[] = [
      {
        id: "priority:CQZ2400150",
        kind: "priority",
        title: "磁共振成像系统（Spin MRI）",
        subtitle: "鑫高益医疗设备股份有限公司 · 已获批",
        code: "国械注准20253060346",
        stage: "approved",
        href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
        source_label: "国家药监局器审中心（CMDE）",
      },
      {
        id: "innov:2026-CSZ2600358",
        kind: "innovation",
        title: "示例创新器械",
        subtitle: "示例企业 · 公示中",
        code: "CSZ2600358",
        stage: "publicized",
        href: "/regulation/registrations?tab=innovation&id=innov%3A2026-CSZ2600358",
        source_label: "国家药监局器审中心（CMDE）",
      },
    ];

    // 小写 cqz2400150 也能命中 priority:CQZ2400150 真实 href
    expect(matchStrictIdentifier("cqz2400150", { regHits })).toMatchObject({
      kind: "acceptance_no",
      canonicalCode: "CQZ2400150",
      scope: "/regulation/registrations",
      href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
    });

    // 无 regHits 时全部 5 种合法前缀回退 /regulation/registrations?q=<UPPER>
    for (const code of ["CQZ2200057", "CSZ2600358", "csz2600358", "JSZ2600047", "JQZ2600273", "CQTS2400209"]) {
      const m = matchStrictIdentifier(code);
      expect(m, code).not.toBeNull();
      expect(m?.kind).toBe("acceptance_no");
      expect(m?.canonicalCode).toBe(code.toUpperCase());
      expect(m?.href).toBe(`/regulation/registrations?q=${code.toUpperCase()}`);
    }

    // 命中 regHits 时使用精准深链
    expect(matchStrictIdentifier("csz2600358", { regHits })?.href).toBe(
      "/regulation/registrations?tab=innovation&id=innov%3A2026-CSZ2600358",
    );

    // 拒绝非法前缀与短编号
    for (const bad of ["ABC1234567", "CQZ123", "CQZ24001500", "CQTS123456"]) {
      expect(matchStrictIdentifier(bad), bad).toBeNull();
    }
  });

  it("医疗器械注册证号：复用 normalizeRegNo，支持国械注准/进/许、省级二类与全角空格括号变体，拒绝非法证号", () => {
    // 命中本地种子记录
    const jupiterCert = matchStrictIdentifier("国械注准（２０２２） ３０６１１４１");
    expect(jupiterCert).toMatchObject({
      kind: "reg_no",
      canonicalCode: "国械注准20223061141",
      scope: "/regulation/registrations",
      href: "/regulation/registrations?tab=innovation&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141",
    });

    // 存在 regHits 时优先采用真实审评深链
    const fromRegHit = matchStrictIdentifier("国械注准20223061141", {
      regHits: [
        {
          id: "innov:2022-CQZ2200057",
          kind: "innovation",
          title: "磁共振成像系统",
          subtitle: "联影医疗 · 已获批",
          code: "国械注准20223061141",
          href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
          source_label: "NMPA",
        },
      ],
    });
    expect(fromRegHit?.href).toBe("/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057");

    // 不在种子中的合法注册证号（进、许、省级）回退 tab=cert&q=<canonical>
    for (const valid of ["国械注进20193060345", "国械注许20203060001", "沪械注准20222060001"]) {
      const m = matchStrictIdentifier(valid);
      expect(m, valid).toMatchObject({
        kind: "reg_no",
        canonicalCode: valid,
        href: `/regulation/registrations?tab=cert&q=${encodeURIComponent(valid)}`,
      });
    }

    // 非法年份、非法位数或非法管辖权组合均拒绝
    for (const invalid of ["国械注准20103061141", "国械注准2022306114", "沪械注准20223061141"]) {
      expect(matchStrictIdentifier(invalid), invalid).toBeNull();
    }
  });

  it("标准号与废止别名纠偏：GB 9706.233-2020 自动纠偏至 YY 9706.233-2021，GB 9706.1-2020 精准直达 /standards", () => {
    const aliasHit = matchStrictIdentifier("GB 9706.233-2020");
    expect(aliasHit).toMatchObject({
      kind: "standard",
      canonicalCode: "YY 9706.233-2021",
      scope: "/standards",
      href: "/standards?q=YY%209706.233-2021",
    });
    expect(aliasHit?.aliasNote).toContain("YY 9706.233-2021");

    const gbHit = matchStrictIdentifier("GB 9706.1-2020");
    expect(gbHit).toMatchObject({
      kind: "standard",
      canonicalCode: "GB 9706.1-2020",
      scope: "/standards",
      href: "/standards?q=GB%209706.1-2020",
    });

    const yyHit = matchStrictIdentifier("yy9706.233-2021");
    expect(yyHit).toMatchObject({
      kind: "standard",
      canonicalCode: "YY 9706.233-2021",
      scope: "/standards",
      href: "/standards?q=YY%209706.233-2021",
    });
  });

  it("精确实体直达：接受精确 uMR Jupiter / 联影医疗 / 688271，严格拒绝宽泛词「联影」「联影 2025 年报」「磁共振」", () => {
    expect(matchStrictIdentifier("uMR Jupiter")).toMatchObject({
      kind: "entity",
      scope: "/products",
      href: "/products/umr-jupiter",
    });
    expect(matchStrictIdentifier("umr-880")).toMatchObject({
      kind: "entity",
      scope: "/products",
      href: "/products/umr-880",
    });
    expect(matchStrictIdentifier("联影医疗")).toMatchObject({
      kind: "entity",
      scope: "/enterprises",
      href: "/enterprises/united-imaging",
    });
    expect(matchStrictIdentifier("688271")).toMatchObject({
      kind: "entity",
      scope: "/enterprises",
      href: "/enterprises/united-imaging",
    });
    expect(matchStrictIdentifier("688271.SH")).toMatchObject({
      kind: "entity",
      scope: "/enterprises",
      href: "/enterprises/united-imaging",
    });
    expect(matchStrictIdentifier("上海联影医疗科技股份有限公司")).toMatchObject({
      kind: "entity",
      scope: "/enterprises",
      href: "/enterprises/united-imaging",
    });

    // 精确实体直达：SWG26 工作组与 5T 多源并行射频技术路线
    expect(matchStrictIdentifier("SWG26")).toMatchObject({
      kind: "swg26",
      scope: "/swg26",
      href: "/swg26",
    });
    expect(matchStrictIdentifier("全国医疗装备产业与应用标准化工作组")).toMatchObject({
      kind: "swg26",
      scope: "/swg26",
      href: "/swg26",
    });
    expect(matchStrictIdentifier("5 T 多源并行射频发射")).toMatchObject({
      kind: "tech_route",
      scope: "/products",
      href: "/products/umr-jupiter?section=technology",
    });

    // 严格拒绝宽泛关键词，绝不伪造精确实体直达
    for (const broad of ["联影", "联影 2025 年报", "磁共振", "手术机器人", "迈瑞"]) {
      expect(matchStrictIdentifier(broad), broad).toBeNull();
    }
  });
});

describe("usePublicSearch 150 ms 防抖与 keepPreviousData 防串数门禁", () => {
  it("isFreshGlobalSearchData 拒绝 placeholderData 及与目标 query 不一致的陈旧响应", () => {
    const staleResp: GlobalSearchResult = {
      query: "磁共振",
      indicators: { items: [], total: 0 },
      observations: { total: 5, items: [] },
      v2_hits: [],
      reg_hits: [],
    };
    expect(isFreshGlobalSearchData(staleResp, "磁共振", false)).toBe(true);
    expect(isFreshGlobalSearchData(staleResp, "磁共振", true)).toBe(false);
    expect(isFreshGlobalSearchData(staleResp, "CQZ2400150", false)).toBe(false);
    expect(isFreshGlobalSearchData(undefined, "磁共振", false)).toBe(false);
    expect(isFreshGlobalSearchData(staleResp, "   ", false)).toBe(false);
  });

  it("150 ms 防抖内不发服务端请求、切换关键词飞行期间绝不串入上一关键词命中，并准确标记 v2Capped / regCapped", async () => {
    await preloadPublicSearchModules();
    vi.useFakeTimers();
    const { container } = installMinimalDom();

    const searchResolvers = new Map<string, (res: GlobalSearchResult) => void>();
    const searchSpy = vi.spyOn(api, "search").mockImplementation(({ q }) => {
      return new Promise<GlobalSearchResult>((resolve) => {
        searchResolvers.set(q, resolve);
      });
    });
    vi.spyOn(api, "tradeOverview").mockResolvedValue({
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
      narrativeSummary: null,
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let latest: UsePublicSearchResult | null = null;

    function Harness({ q, limit = 2 }: { q: string; limit?: number }) {
      latest = usePublicSearch(q, { enabled: true, limit });
      return null;
    }

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: qc }, createElement(Harness, { q: "磁共振" })));
    });

    // 1. 0..149ms 防抖期内：isDebouncing 为 true，尚未触发服务端 /api/search，但本地目录已即时返回建议
    expect(PUBLIC_SEARCH_DEBOUNCE_MS).toBe(150);
    expect(latest!.indexLoaded).toBe(true);
    expect(latest!.isDebouncing).toBe(true);
    expect(searchSpy).not.toHaveBeenCalled();
    expect(latest!.suggestions.scopedMatches.length).toBeGreaterThan(0);

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(searchSpy).not.toHaveBeenCalled();

    // 2. 满 150ms 后触发 1 次 /api/search?q=磁共振
    await act(async () => {
      vi.advanceTimersByTime(50);
    });
    expect(latest!.isDebouncing).toBe(false);
    expect(latest!.debouncedQuery).toBe("磁共振");
    expect(searchSpy).toHaveBeenCalledTimes(1);
    expect(searchSpy).toHaveBeenLastCalledWith({ q: "磁共振", limit: 2 }, expect.anything());

    // 3. 「磁共振」响应到达（恰好达到 limit=2 触发 capped）
    await act(async () => {
      searchResolvers.get("磁共振")?.({
        query: "磁共振",
        indicators: { items: [], total: 0 },
        observations: { total: 4, items: [] },
        v2_hits: [
          {
            id: "v2-mri-1",
            group: "model",
            title: "服务端磁共振A",
            subtitle: "子标题A",
            href: "/products/mri-a",
            source_label: "服务端",
          },
          {
            id: "v2-mri-2",
            group: "model",
            title: "服务端磁共振B",
            subtitle: "子标题B",
            href: "/products/mri-b",
            source_label: "服务端",
          },
        ],
        reg_hits: [
          {
            id: "innov:2022-CQZ2200057",
            kind: "innovation",
            title: "磁共振成像系统",
            subtitle: "联影医疗 · 已获批",
            code: "国械注准20223061141",
            href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
            source_label: "NMPA",
          },
          {
            id: "06971576830336",
            kind: "udi",
            title: "磁共振成像系统（uMR Jupiter）",
            subtitle: "联影医疗",
            code: "06971576830336",
            href: "/products/umr-jupiter",
            source_label: "UDID",
          },
        ],
      });
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });

    // 公开搜索隐藏内部实时观测记录（liveObsTotal 恒为 0），同时保留 v2Capped / regCapped 与 reg_hits
    expect(latest!.liveObsTotal).toBe(0);
    expect(latest!.suggestions.liveMatches).toHaveLength(0);
    expect(latest!.v2Capped).toBe(true);
    expect(latest!.regCapped).toBe(true);
    expect(latest!.suggestions.scopedMatches.some((i) => i.id === "reg-hit-innov:2022-CQZ2200057")).toBe(true);

    // 4. 切换关键词为「CQZ2400150」：防抖期内与请求飞行期间绝不可混入「磁共振」的 liveObsTotal / reg_hits / v2_hits！
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: qc }, createElement(Harness, { q: "CQZ2400150" })));
    });
    expect(latest!.isDebouncing).toBe(true);
    expect(latest!.liveObsTotal).toBe(0);
    expect(latest!.v2Capped).toBe(false);
    expect(latest!.regCapped).toBe(false);
    expect(latest!.suggestions.scopedMatches.some((i) => i.id === "reg-hit-innov:2022-CQZ2200057")).toBe(false);
    expect(latest!.directMatch?.href).toBe("/regulation/registrations?q=CQZ2400150");

    // 推进 150ms 发出「CQZ2400150」请求，但在响应返回前（飞行态）仍零串数
    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(searchSpy).toHaveBeenCalledTimes(2);
    expect(latest!.liveObsTotal).toBe(0);
    expect(latest!.suggestions.scopedMatches.some((i) => i.id === "reg-hit-innov:2022-CQZ2200057")).toBe(false);

    // 响应到达后精确更新 directMatch 为真实 priority 深链
    await act(async () => {
      searchResolvers.get("CQZ2400150")?.({
        query: "CQZ2400150",
        indicators: { items: [], total: 0 },
        observations: { total: 0, items: [] },
        v2_hits: [],
        reg_hits: [
          {
            id: "priority:CQZ2400150",
            kind: "priority",
            title: "磁共振成像系统（Spin MRI）",
            subtitle: "鑫高益医疗设备股份有限公司 · 已获批",
            code: "国械注准20253060346",
            href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
            source_label: "CMDE",
          },
        ],
      });
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(latest!.directMatch?.href).toBe("/regulation/registrations?tab=priority&id=priority%3ACQZ2400150");
    expect(latest!.regCapped).toBe(false);

    await act(async () => {
      root.unmount();
    });
  });
});
