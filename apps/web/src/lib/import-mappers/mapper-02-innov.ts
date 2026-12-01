import type { IndicatorMapper } from "./types";

/** 02 创新医疗器械审查、获批产品（▲ 解析类）：严格对齐 V3.0 最小字段与 POST /api/registrations/import 契约 */
export const mapper02: IndicatorMapper = {
  seq: "02",
  name: "创新医疗器械审查、获批产品",
  channel: "mixed",
  parsingMark: "▲",
  indicatorId: "INN-029",
  primaryKey: "id",
  status: "ready",
  note: "支持 POST /api/registrations/import 解析 JSON 预检写入（含原件溯源与审评报告 PDF 锚点）；公示阶段与正式获批分开统计，严禁混同加总。",
  fields: [
    { key: "id", label: "记录唯一标识", required: true, aliases: ["id", "记录编号"] },
    { key: "acceptance_or_batch_no", label: "受理号 / 公示批次号", required: true, aliases: ["acceptance_or_batch_no", "受理号", "批次号", "审查编号"] },
    { key: "product_name", label: "产品名称", required: true, aliases: ["product_name", "产品名称", "器械名称"] },
    { key: "product_category", label: "产品类别", required: true, aliases: ["product_category", "产品类别", "器械类别"] },
    { key: "applicant_name", label: "申报企业", required: true, aliases: ["applicant_name", "申报企业", "申请人", "注册人名称"] },
    { key: "region", label: "省份/地区", aliases: ["region", "省份", "地区", "所在省"] },
    { key: "apply_year", label: "申请/公示年度", required: true, aliases: ["apply_year", "申请年度", "公示年度"] },
    { key: "apply_or_publicity_date", label: "申请/公示日期", required: true, aliases: ["apply_or_publicity_date", "公示日期", "申请日期"] },
    { key: "review_stage", label: "审评阶段", required: true, aliases: ["review_stage", "审评阶段", "阶段", "状态"] },
    { key: "approval_year", label: "获批年度（未获批须为空）", aliases: ["approval_year", "获批年度", "批准年度"] },
    { key: "approval_date", label: "获批日期（未获批须为空）", aliases: ["approval_date", "获批日期", "批准日期"] },
    { key: "reg_no", label: "注册证号（已获批公开时填写）", aliases: ["reg_no", "注册证号"] },
    { key: "reason_or_highlight", label: "核心创新点摘要", aliases: ["reason_or_highlight", "创新点", "产品亮点"] },
    { key: "primary_doc_id", label: "主来源原件编号", required: true, aliases: ["primary_doc_id", "来源文档编号"] },
    { key: "review_report_doc_id", label: "审评报告 PDF 编号", aliases: ["review_report_doc_id", "审评报告编号"] },
  ],
};
