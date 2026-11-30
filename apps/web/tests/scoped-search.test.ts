import { describe, expect, it } from "vitest";
import type { ImportBatch, IndicatorListItem } from "@mdes/shared";
import {
  buildPublicSearchUrl,
  mapObservationHitToSuggestion,
  PUBLIC_SCOPES,
  queryAdminSuggestions,
  queryAllPublicGrouped,
  queryPublicSuggestions,
  resolveDefaultAdminScope,
  resolveDefaultPublicScope,
  VISIBLE_PUBLIC_SCOPES,
} from "../src/lib/search/search-index";

describe("全站搜索结果页路由契约与后台范围索引", () => {
  it("前台顶部全局搜索栏始终默认进入独立搜索结果页 /search，后台默认锁定当前模块", () => {
    expect(resolveDefaultPublicScope("/")).toBe("/search");
    expect(resolveDefaultPublicScope("/search")).toBe("/search");
    expect(resolveDefaultPublicScope("/products")).toBe("/search");
    expect(resolveDefaultPublicScope("/enterprises")).toBe("/search");
    expect(resolveDefaultPublicScope("/trade")).toBe("/search");
    expect(resolveDefaultPublicScope("/reports")).toBe("/search");
    expect(resolveDefaultPublicScope("/system")).toBe("/search");
    expect(resolveDefaultPublicScope("/search", "products")).toBe("/products");
    expect(resolveDefaultPublicScope("/search", "trade")).toBe("/trade");

    expect(buildPublicSearchUrl({ q: "磁共振" })).toBe("/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF");
    expect(buildPublicSearchUrl({ q: "磁共振", scope: "/products" })).toBe(
      "/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF&scope=products",
    );

    expect(resolveDefaultAdminScope("/admin")).toBe("/admin");
    expect(resolveDefaultAdminScope("/admin/import")).toBe("/admin/import");
    expect(resolveDefaultAdminScope("/admin/batches")).toBe("/admin/batches");
    expect(resolveDefaultAdminScope("/admin/indicators")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/indicators/TRD-001")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/observations")).toBe("/admin/observations");
  });

  it("VISIBLE_PUBLIC_SCOPES 仅开放「全站搜索」与「进出口贸易」，PUBLIC_SCOPES 保留完整 8 域元数据", () => {
    expect(PUBLIC_SCOPES).toHaveLength(8);
    expect(PUBLIC_SCOPES[0]?.scope).toBe("/search");
    expect(PUBLIC_SCOPES[0]?.label).toBe("全站搜索");
    expect(VISIBLE_PUBLIC_SCOPES.map((s) => [s.scope, s.label])).toEqual([
      ["/search", "全站搜索"],
      ["/trade", "进出口贸易"],
    ]);
  });

  it("企业与机构范围同时覆盖上市/冠军企业与研发检验临床机构", () => {
    const firmRes = queryPublicSuggestions("迈瑞", "/enterprises");
    expect(firmRes.scopedMatches.length).toBeGreaterThan(0);
    expect(firmRes.scopedMatches[0]?.scope).toBe("/enterprises");

    const hospitalRes = queryPublicSuggestions("协和医院", "/enterprises");
    expect(hospitalRes.scopedMatches.length).toBeGreaterThan(0);
    expect(hospitalRes.scopedMatches[0]?.title).toContain("北京协和医院");
  });

  it("在子页面检索跨领域词条时仍能统计全站跨库命中数供兜底跳转", () => {
    const cross = queryPublicSuggestions("联影", "/trade");
    expect(cross.scopedMatches.length).toBe(0);
    expect(cross.globalTotal).toBeGreaterThan(0);
  });

  it("全站跨库分组检索按五大业务域聚合结果，支持非连续多词项匹配", () => {
    const grouped = queryAllPublicGrouped("手术");
    expect(grouped.total).toBeGreaterThan(2);
    const scopes = grouped.groups.map((g) => g.scope);
    expect(scopes).toContain("/products");
    expect(scopes).toContain("/reports");

    const multiTokenTrade = queryAllPublicGrouped("CT 9022.3000");
    const tradeGroup = multiTokenTrade.groups.find((g) => g.scope === "/trade");
    expect(tradeGroup?.items.length).toBeGreaterThan(0);
    expect(tradeGroup?.items[0]?.href).toContain("/search?");
    expect(tradeGroup?.items[0]?.subpageHref).toContain("/trade?tab=hs");
    expect(tradeGroup?.items[0]?.fields?.length).toBeGreaterThan(0);
  });

  it("后台建议严格按所选 scope 过滤本栏结果，其他模块命中归入跨后台检索并使用真实批次数据", () => {
    const mockInds: IndicatorListItem[] = [
      {
        id: "TRD-001",
        cluster_code: "TRD",
        name: "医疗装备进口金额",
        phase: "phase1",
        update_freq: "月",
        source_kind: "pub",
        phase_scope: "",
        obs_count: 10,
        latest_period: "2026-09",
        automation: "全自动",
      },
    ];
    const mockBatches: ImportBatch[] = [
      {
        id: "8906a7d3-1111-2222-3333-444455556666",
        filename: "trd_sample_q3.csv",
        status: "completed",
        row_ok: 10,
        row_err: 0,
        errors_json: [],
        created_at: "2026-10-20T08:00:00Z",
      },
    ];

    // 在「导入记录」（/admin/batches）范围搜工程编码 TRD-001：本栏应为 0，跨后台组命中工程指标与观测值核查
    const onBatchesSearchCode = queryAdminSuggestions("TRD-001", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchCode.scopedMatches).toHaveLength(0);
    expect(onBatchesSearchCode.crossMatches.length).toBeGreaterThan(0);
    expect(onBatchesSearchCode.crossMatches.every((m) => m.scope !== "/admin/batches")).toBe(true);

    // 在「导入记录」（/admin/batches）范围搜真实批次文件名：本栏直接命中该批次记录
    const onBatchesSearchFile = queryAdminSuggestions("trd_sample_q3", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchFile.scopedMatches).toHaveLength(1);
    expect(onBatchesSearchFile.scopedMatches[0]?.scope).toBe("/admin/batches");
    expect(onBatchesSearchFile.scopedMatches[0]?.title).toContain("trd_sample_q3.csv");
  });

  it("动态入库观测值可映射为全站搜索建议项", () => {
    const item = mapObservationHitToSuggestion(
      {
        id: "42",
        indicator_id: "TRD-001",
        indicator_name: "医疗装备进口金额",
        cluster_code: "TRD",
        period: "2026-10",
        geo: "440000",
        dims: { partner: "DE" },
        value_num: 19.6,
        value_text: null,
        unit: "亿美元",
        batch_id: "b1",
        created_at: "2026-11-01T00:00:00Z",
      },
      "广东 德国",
    );
    expect(item.title).toContain("医疗装备进口金额");
    expect(item.title).toContain("广东");
    expect(item.badge).toContain("TRD-001");
    expect(item.href).toContain("/search?");
    expect(item.subpageHref).toBe("/system/38");
  });

  it("V2 一等公民统计成果与目录实体支持全站检索直达对应独立详情/查询页", () => {
    // 1. 产品型号 uMR Jupiter -> /products/umr-jupiter
    const modelRes = queryAllPublicGrouped("uMR Jupiter");
    const prodItems = modelRes.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(prodItems.some((i) => i.subpageHref === "/products/umr-jupiter")).toBe(true);

    // 2. 注册证 国械注准20223061141 -> /regulation/registrations?q=...
    const certRes = queryAllPublicGrouped("国械注准20223061141");
    const certItems = certRes.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(certItems.some((i) => i.subpageHref?.startsWith("/regulation/registrations?q="))).toBe(true);

    // 3. 检验机构 湖北省医疗器械质量监督检验研究院 -> /institutions?q=...
    const instRes = queryAllPublicGrouped("湖北省医疗器械质量监督检验研究院");
    const instItems = instRes.groups.find((g) => g.scope === "/enterprises")?.items ?? [];
    expect(instItems.some((i) => i.subpageHref?.startsWith("/institutions?q="))).toBe(true);

    // 4. 技术标准 YY 9706.233-2021 / 磁共振 标准 / 误写别名 GB 9706.233-2020 -> /standards?q=YY%209706.233-2021
    for (const stdQuery of ["YY 9706.233-2021", "磁共振 标准", "GB 9706.233-2020"]) {
      const stdRes = queryAllPublicGrouped(stdQuery);
      const repItems = stdRes.groups.find((g) => g.scope === "/reports")?.items ?? [];
      expect(repItems.some((i) => i.subpageHref === "/standards?q=YY%209706.233-2021")).toBe(true);
    }

    // 5. 官方来源 rep-ann-28 -> /sources?id=rep-ann-28
    const srcRes = queryAllPublicGrouped("rep-ann-28");
    const srcItems = srcRes.groups.find((g) => g.scope === "/reports")?.items ?? [];
    expect(srcItems.some((i) => i.id === "rep-ann-28" && i.subpageHref === "/sources?id=rep-ann-28")).toBe(true);

    // 6. 标准统计成果 -> /statistics/:id
    const statRes = queryAllPublicGrouped("联影医疗研发投入");
    const statItems = statRes.groups.find((g) => g.scope === "/statistics")?.items ?? [];
    expect(statItems.some((i) => i.subpageHref === "/statistics/STAT-ENT-UIH-RD-RATIO")).toBe(true);
  });
});
