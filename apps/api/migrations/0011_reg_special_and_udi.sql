-- 0011: 审评注册与上市准入解析域（02 创新审批 / 03 优先审批 / 05 磁共振 UDI）
-- 严格按 V3.0 简报最小字段建模，独立领域表直出（不双写 catalog_record），配套 FTS5 零全表扫描检索。

CREATE TABLE IF NOT EXISTS reg_source_document (
  doc_id TEXT PRIMARY KEY,
  doc_type TEXT NOT NULL,
  title TEXT NOT NULL,
  source_org TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  published_date TEXT,
  page_count INTEGER,
  excerpt_page TEXT,
  excerpt_text TEXT NOT NULL DEFAULT '',
  parsed_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(parsed_json)),
  parser_version TEXT NOT NULL DEFAULT 'v1',
  fetched_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS reg_source_doc_type_date_idx
  ON reg_source_document (doc_type, published_date DESC);

CREATE TABLE IF NOT EXISTS reg_special_review (
  id TEXT PRIMARY KEY,
  channel_type TEXT NOT NULL,
  v3_seq TEXT NOT NULL,
  indicator_id TEXT NOT NULL,
  acceptance_or_batch_no TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_category TEXT NOT NULL,
  applicant_name TEXT NOT NULL,
  enterprise_slug TEXT,
  region TEXT NOT NULL DEFAULT '',
  apply_year INTEGER NOT NULL,
  apply_or_publicity_date TEXT NOT NULL,
  review_stage TEXT NOT NULL,
  approval_year INTEGER,
  approval_date TEXT,
  reg_no TEXT,
  reason_or_highlight TEXT NOT NULL DEFAULT '',
  primary_doc_id TEXT NOT NULL REFERENCES reg_source_document(doc_id),
  review_report_doc_id TEXT REFERENCES reg_source_document(doc_id),
  batch_id TEXT REFERENCES import_batch(id),
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS reg_special_channel_stage_date_idx
  ON reg_special_review (channel_type, review_stage, apply_or_publicity_date DESC);

CREATE INDEX IF NOT EXISTS reg_special_stage_date_idx
  ON reg_special_review (review_stage, apply_or_publicity_date DESC);

CREATE INDEX IF NOT EXISTS reg_special_enterprise_idx
  ON reg_special_review (enterprise_slug, channel_type);

CREATE INDEX IF NOT EXISTS reg_special_category_year_idx
  ON reg_special_review (channel_type, product_category, apply_year DESC);

CREATE INDEX IF NOT EXISTS reg_special_reg_no_idx
  ON reg_special_review (reg_no);

CREATE INDEX IF NOT EXISTS reg_special_acceptance_idx
  ON reg_special_review (acceptance_or_batch_no);

CREATE TABLE IF NOT EXISTS reg_udi_item (
  udi_di TEXT PRIMARY KEY,
  issuing_agency TEXT NOT NULL DEFAULT 'GS1',
  reg_no TEXT NOT NULL,
  product_name TEXT NOT NULL,
  model_spec TEXT NOT NULL,
  package_level TEXT NOT NULL,
  enterprise_name TEXT NOT NULL,
  enterprise_slug TEXT,
  model_slug TEXT,
  category_code TEXT NOT NULL,
  category_label TEXT NOT NULL DEFAULT '磁共振成像系统',
  publish_date TEXT,
  source_url TEXT NOT NULL,
  batch_id TEXT REFERENCES import_batch(id),
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS reg_udi_reg_no_idx
  ON reg_udi_item (reg_no);

CREATE INDEX IF NOT EXISTS reg_udi_enterprise_idx
  ON reg_udi_item (enterprise_slug);

CREATE INDEX IF NOT EXISTS reg_udi_model_idx
  ON reg_udi_item (model_slug);

CREATE INDEX IF NOT EXISTS reg_udi_category_idx
  ON reg_udi_item (category_code);

-- 轻量专属 FTS5 索引（支撑 /api/registrations 与 /api/search 零全表扫描全文检索）
CREATE VIRTUAL TABLE IF NOT EXISTS reg_search_fts USING fts5(
  entry_id UNINDEXED,
  entry_kind UNINDEXED,
  href UNINDEXED,
  title,
  code,
  applicant,
  category,
  region,
  tokens,
  tokenize='unicode61'
);
