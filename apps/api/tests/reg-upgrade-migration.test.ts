import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { CatalogDetailResponse, GlobalSearchResult } from "@mdes/shared";
import { seedV2Statements } from "../src/v2-store";
import { startHarness, type Harness } from "./helpers/harness";

const here = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(here, "../migrations");

function readMigrationRange(minPrefix: number, maxPrefix: number): string[] {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .filter((f) => {
      const m = /^(\d+)_/.exec(f);
      if (!m) return false;
      const num = Number(m[1]);
      return num >= minPrefix && num <= maxPrefix;
    })
    .sort((a, b) => a.localeCompare(b));

  const out: string[] = [];
  for (const file of files) {
    const text = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const stmts = text
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n")
      .split(/;\s*\n/)
      .map((s) => s.trim().replace(/;$/, ""))
      .filter(Boolean);
    out.push(...stmts);
  }
  return out;
}

const sqlLit = (s: string): string => `'${s.replace(/'/g, "''")}'`;

describe("0012 升级迁移：存量 main D1 库定向修正 uMR 880 注册证与补齐单条件检索索引", () => {
  const harnesses: Harness[] = [];

  afterEach(async () => {
    while (harnesses.length > 0) {
      await harnesses.pop()!.dispose();
    }
  });

  it("Test 1 (P1 升级路径): 存量 main 已种库仅执行 0011+0012（不重跑 seed）后，uMR 880 / 注册证关联 / FTS 检索全部自动修正", async () => {
    const h = await startHarness({ migrate: false, seed: false });
    harnesses.push(h);

    // 1. 仅执行 0001..0010，并用种子初始化 statistic_def/statistic_version（模拟线上已种的 main 库，ensureV2SeededOnce 不会触发重种）
    await h.sql(readMigrationRange(1, 10));
    await h.sql(seedV2Statements());

    // 2. 将受影响的 4 条目录记录、关系边与 search_fts 还原为 PR #8 合并前的旧 main 状态
    const oldJupiterDetail = {
      manufacturer_slug: "united-imaging",
      manufacturer_name: "上海联影医疗科技股份有限公司",
      compare_peer_slug: "umr-880",
      compare_peer_label: "uMR 880",
      composition: ["5.0 T 超导磁体系统", "梯度功率放大与梯度线圈系统", "8 通道并行发射射频系统", "智能检查床与光谱工作站"],
      tech_route_slug: "ultra-high-field-5t-mri",
      tech_route_title: "5 T 全身超导磁共振与多源并行射频激发技术",
      cert_no: "国械注准20223061141",
      review_acceptance_no: "CQZ2200057",
      review_report_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
      hs_codes: ["90181310", "90181390"],
      standard_code: "YY 9706.233-2021",
      parameters: [
        {
          key: "field_strength",
          label: "主磁场强度",
          value: "5.0 T（超导磁体）",
          source_label: "器审中心技术审评报告 CQZ2200057 第 4 页",
          source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
        },
      ],
      udi_packages: [
        {
          udi_di: "06971928370016",
          package_level: "最小销售单元（主机成套系统）",
          quantity_per_pack: 1,
          spec_note: "uMR Jupiter 5.0T 超导主机及标准梯度射频柜",
        },
        {
          udi_di: "06971928370023",
          package_level: "配置储运包装（含高密相控阵线圈套件）",
          quantity_per_pack: 1,
          spec_note: "专用防磁恒温运输包装组件",
        },
      ],
      clinical_activations: [],
    };

    const oldUmr880SummaryFields = [
      { label: "制造商", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "主磁场强度", value: "3.0 T 超导磁体", href: "https://global.united-imaging.com/zh-cn/product-service/products/mr" },
      { label: "关联注册证", value: "国械注准20223061141（同证覆盖系列型号）", href: "/regulation/registrations?q=国械注准20223061141" },
      { label: "患者孔径", value: "70 cm 大孔径" },
    ];

    const oldUmr880Detail = {
      manufacturer_slug: "united-imaging",
      manufacturer_name: "上海联影医疗科技股份有限公司",
      compare_peer_slug: "umr-jupiter",
      compare_peer_label: "uMR Jupiter",
      composition: ["3.0 T 超导磁体", "高功率梯度系统", "全数字光射频接收系统", "70 cm 宽孔径检查床"],
      tech_route_slug: "ultra-high-field-5t-mri",
      tech_route_title: "高场与超高场超导磁共振成像技术",
      cert_no: "国械注准20223061141",
      hs_codes: ["90181310", "90181390"],
      standard_code: "YY 9706.233-2021",
      parameters: [],
      udi_packages: [
        {
          udi_di: "06971928370108",
          package_level: "最小销售单元（3.0T 主机系统）",
          quantity_per_pack: 1,
          spec_note: "uMR 880 标准整机单元",
        },
      ],
      clinical_activations: [],
    };

    const oldCert2022SummaryFields = [
      { label: "注册证编号", value: "国械注准20223061141" },
      { label: "器审受理号", value: "CQZ2200057", href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4" },
      { label: "注册人", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "覆盖型号（2项）", value: "uMR Jupiter、uMR 880", href: "/products/umr-jupiter" },
    ];

    const oldCert2022Detail = {
      record_type: "证书",
      channel: "innov",
      status: "现行有效",
      registrant: "上海联影医疗科技股份有限公司",
      registrant_slug: "united-imaging",
      acceptance_no: "CQZ2200057",
      review_report_page: "第 4 页",
      review_report_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
      covered_models: [
        { slug: "umr-jupiter", label: "uMR Jupiter（5.0T 超导磁共振，含 2 条 UDI 包装层级）" },
        { slug: "umr-880", label: "uMR 880（3.0T 超导磁共振，含 1 条 UDI 包装层级）" },
      ],
      basis_links: [],
    };

    await h.sql([
      `UPDATE catalog_record SET detail_json = ${sqlLit(JSON.stringify(oldJupiterDetail))} WHERE id = 'mdl-umr-jupiter'`,
      `UPDATE catalog_record SET summary_fields_json = ${sqlLit(JSON.stringify(oldUmr880SummaryFields))}, detail_json = ${sqlLit(JSON.stringify(oldUmr880Detail))} WHERE id = 'mdl-umr-880'`,
      `UPDATE catalog_record SET summary_fields_json = ${sqlLit(JSON.stringify(oldCert2022SummaryFields))}, detail_json = ${sqlLit(JSON.stringify(oldCert2022Detail))} WHERE id = 'reg-cert-20223061141'`,
      `DELETE FROM catalog_record WHERE id = 'reg-cert-20213060700'`,
      `DELETE FROM entity_relation WHERE from_id = 'reg-cert-20213060700' AND to_id = 'mdl-umr-880'`,
      `INSERT OR REPLACE INTO entity_relation (from_id, to_id, rel_type, note) VALUES ('reg-cert-20223061141', 'mdl-umr-880', 'covers_model', '注册证覆盖同系列型号')`,
      `DELETE FROM search_fts WHERE entry_id = 'reg-cert-20213060700'`,
    ]);

    // 确认升级前确为旧 main 状态
    const preCert2021 = await h.query<{ id: string }>("SELECT id FROM catalog_record WHERE id = 'reg-cert-20213060700'");
    expect(preCert2021).toHaveLength(0);
    const preWrongEdge = await h.query<{ from_id: string }>(
      "SELECT from_id FROM entity_relation WHERE from_id = 'reg-cert-20223061141' AND to_id = 'mdl-umr-880' AND rel_type = 'covers_model'",
    );
    expect(preWrongEdge).toHaveLength(1);

    // 3. 仅执行 0011 与 0012（不重跑 seed）
    const upgradeStmts = readMigrationRange(11, 12);
    expect(upgradeStmts.length).toBeGreaterThan(0);
    await h.sql(upgradeStmts);

    // 4. 通过真实 HTTP 路由验证升级结果
    const cert2022Res = await h.request(`/api/catalog/registration/${encodeURIComponent("国械注准20223061141")}`);
    expect(cert2022Res.status).toBe(200);
    const cert2022 = (await cert2022Res.json()) as CatalogDetailResponse;
    expect(cert2022.related_records.map((r) => r.id)).toContain("mdl-umr-jupiter");
    expect(cert2022.related_records.map((r) => r.id)).not.toContain("mdl-umr-880");
    expect(JSON.stringify(cert2022.record.summary_fields)).toContain("覆盖型号（1项）");
    expect(JSON.stringify(cert2022.record.detail)).not.toContain("umr-880");

    const cert2021Res = await h.request(`/api/catalog/registration/${encodeURIComponent("国械注准20213060700")}`);
    expect(cert2021Res.status).toBe(200);
    const cert2021 = (await cert2021Res.json()) as CatalogDetailResponse;
    expect(cert2021.record.id).toBe("reg-cert-20213060700");
    expect(cert2021.record.code).toBe("国械注准20213060700");
    expect(cert2021.related_records.map((r) => r.id)).toContain("mdl-umr-880");

    const umr880Res = await h.request("/api/catalog/model/umr-880");
    expect(umr880Res.status).toBe(200);
    const umr880 = (await umr880Res.json()) as CatalogDetailResponse;
    expect(umr880.record.detail.cert_no).toBe("国械注准20213060700");
    expect(JSON.stringify(umr880.record.summary_fields)).toContain("国械注准20213060700");
    expect(JSON.stringify(umr880.record.summary_fields)).not.toContain("国械注准20223061141");
    expect(JSON.stringify(umr880.record.detail.udi_packages)).toContain("06971576830268");
    expect(JSON.stringify(umr880.record.detail.udi_packages)).not.toContain("06971928370108");
    expect(umr880.related_records.map((r) => r.id)).toContain("reg-cert-20213060700");
    expect(umr880.related_records.map((r) => r.id)).not.toContain("reg-cert-20223061141");

    const jupiterRes = await h.request("/api/catalog/model/umr-jupiter");
    expect(jupiterRes.status).toBe(200);
    const jupiter = (await jupiterRes.json()) as CatalogDetailResponse;
    expect(JSON.stringify(jupiter.record.detail.udi_packages)).toContain("06971576830336");
    expect(JSON.stringify(jupiter.record.detail.udi_packages)).not.toContain("06971928370016");

    // 5. 验证 /api/search 立即命中新注册证号（完整证号 + 纯数字子串走 FTS5）
    const searchFullRes = await h.request(`/api/search?q=${encodeURIComponent("国械注准20213060700")}`);
    expect(searchFullRes.status).toBe(200);
    const searchFull = (await searchFullRes.json()) as GlobalSearchResult;
    expect(searchFull.v2_hits?.some((hit) => hit.id === "reg-cert-20213060700")).toBe(true);

    const searchFtsRes = await h.request(`/api/search?q=${encodeURIComponent("20213060700")}`);
    expect(searchFtsRes.status).toBe(200);
    const searchFts = (await searchFtsRes.json()) as GlobalSearchResult;
    expect(searchFts.v2_hits?.some((hit) => hit.id === "reg-cert-20213060700")).toBe(true);
  }, 60_000);

  it("全新空库执行 0001..0012（不执行 seed）保持干净，不会提前注入目录记录与 FTS 词条", async () => {
    const h = await startHarness({ migrate: false, seed: false });
    harnesses.push(h);

    await h.sql(readMigrationRange(1, 12));

    const catalogCount = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM catalog_record");
    const relCount = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM entity_relation");
    const ftsCount = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM search_fts");
    expect(Number(catalogCount[0]?.cnt ?? -1)).toBe(0);
    expect(Number(relCount[0]?.cnt ?? -1)).toBe(0);
    expect(Number(ftsCount[0]?.cnt ?? -1)).toBe(0);
  }, 30_000);

  it("seedV2Statements 与 seedV2PortalData 重跑时均会显式清理历史错边 (reg-cert-20223061141 -> mdl-umr-880)", async () => {
    const h = await startHarness({ migrate: true, seed: false });
    harnesses.push(h);

    await h.sql([
      `INSERT OR REPLACE INTO entity_relation (from_id, to_id, rel_type, note) VALUES ('reg-cert-20223061141', 'mdl-umr-880', 'covers_model', '注册证覆盖同系列型号')`,
    ]);
    await h.sql(seedV2Statements());

    const staleAfterStatements = await h.query<{ from_id: string }>(
      "SELECT from_id FROM entity_relation WHERE from_id = 'reg-cert-20223061141' AND to_id = 'mdl-umr-880' AND rel_type = 'covers_model'",
    );
    expect(staleAfterStatements).toHaveLength(0);

    // 再验证 Worker 运行时 seedV2PortalData（由 ensureV2SeededOnce 在发现缺失统计版本时触发）同样清理该历史错边
    const h2 = await startHarness({ migrate: true, seed: false });
    harnesses.push(h2);
    await h2.sql([
      `INSERT OR REPLACE INTO entity_relation (from_id, to_id, rel_type, note) VALUES ('reg-cert-20223061141', 'mdl-umr-880', 'covers_model', '注册证覆盖同系列型号')`,
    ]);
    const res = await h2.request(`/api/catalog/registration/${encodeURIComponent("国械注准20223061141")}`);
    expect(res.status).toBe(200);
    const staleAfterPortalSeed = await h2.query<{ from_id: string }>(
      "SELECT from_id FROM entity_relation WHERE from_id = 'reg-cert-20223061141' AND to_id = 'mdl-umr-880' AND rel_type = 'covers_model'",
    );
    expect(staleAfterPortalSeed).toHaveLength(0);
  }, 30_000);

  it("Test 2 (EXPLAIN QUERY PLAN): region / apply_year / has_review_report 单条件筛选均走索引且无全表扫描与临时排序", async () => {
    const h = await startHarness({ migrate: true, seed: false });
    harnesses.push(h);

    // 触发 reg 域懒种，确保 reg_special_review 与 reg_source_document 有真实数据
    const warmRes = await h.request("/api/registrations/special-reviews?limit=5");
    expect(warmRes.status).toBe(200);

    const cases = [
      {
        name: "region = '上海'",
        expectedIndexPattern: /SEARCH\s+r\s+USING\s+INDEX\s+reg_special_region_date_idx/i,
        sql: `EXPLAIN QUERY PLAN
              SELECT r.id, r.product_name, p.title, rr.title
              FROM reg_special_review r
              JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
              LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
              WHERE r.region = '上海'
              ORDER BY r.apply_or_publicity_date DESC, r.id ASC
              LIMIT 50 OFFSET 0`,
      },
      {
        name: "apply_year = 2026",
        expectedIndexPattern: /SEARCH\s+r\s+USING\s+INDEX\s+reg_special_apply_year_date_idx/i,
        sql: `EXPLAIN QUERY PLAN
              SELECT r.id, r.product_name, p.title, rr.title
              FROM reg_special_review r
              JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
              LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
              WHERE r.apply_year = 2026
              ORDER BY r.apply_or_publicity_date DESC, r.id ASC
              LIMIT 50 OFFSET 0`,
      },
      {
        name: "review_report_doc_id IS NOT NULL",
        // 部分索引按 (apply_or_publicity_date DESC, id ASC) WHERE review_report_doc_id IS NOT NULL 顺序直出：
        // SQLite 仅遍历满足非空条件的局部索引项（SCAN r USING INDEX ...），零全表扫描且零临时排序
        expectedIndexPattern: /(?:SEARCH|SCAN)\s+r\s+USING\s+INDEX\s+reg_special_has_review_report_date_idx/i,
        sql: `EXPLAIN QUERY PLAN
              SELECT r.id, r.product_name, p.title, rr.title
              FROM reg_special_review r
              JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
              LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
              WHERE r.review_report_doc_id IS NOT NULL
              ORDER BY r.apply_or_publicity_date DESC, r.id ASC
              LIMIT 50 OFFSET 0`,
      },
    ];

    for (const c of cases) {
      const planRows = await h.query<{ detail: string }>(c.sql);
      const planText = planRows.map((row) => row.detail).join("\n");
      expect(planText, `${c.name} plan:\n${planText}`).toMatch(c.expectedIndexPattern);
      expect(planText, `${c.name} plan:\n${planText}`).not.toMatch(/^SCAN\s+r$/m);
      expect(planText, `${c.name} plan:\n${planText}`).not.toMatch(/USE TEMP B-TREE FOR ORDER BY/i);
    }
  }, 60_000);
});
