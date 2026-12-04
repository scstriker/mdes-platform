import type { IndicatorMapper } from "./types";

/** 03 优先审批医疗器械（▲ 解析类）：严格对齐 V3.0 最小字段与 POST /api/registrations/import 契约 */
export const mapper03: IndicatorMapper = {
  seq: "03",
  name: "优先审批医疗器械",
  channel: "mixed",
  parsingMark: "▲",
  indicatorId: "REG-025",
  primaryKey: "id",
  status: "ready",
  note: "支持 POST /api/registrations/import 解析 JSON 预检写入；纳入优先审批公示不等于获批上市，须按公示中、审评中、已获批分层披露。",
  fields: [
    { key: "id", label: "记录唯一标识", required: true, aliases: ["id", "记录编号"] },
    { key: "acceptance_or_batch_no", label: "优先审批受理号", required: true, aliases: ["acceptance_or_batch_no", "受理号", "申请编号"] },
    { key: "product_name", label: "产品名称", required: true, aliases: ["product_name", "产品名称", "器械名称"] },
    { key: "product_category", label: "产品类别", required: true, aliases: ["product_category", "产品类别", "器械类别"] },
    { key: "applicant_name", label: "申报企业", required: true, aliases: ["applicant_name", "申报企业", "申请人"] },
    { key: "region", label: "省份/地区", aliases: ["region", "省份", "地区"] },
    { key: "apply_year", label: "申请/公示年度", required: true, aliases: ["apply_year", "申请年度", "公示年度"] },
    { key: "apply_or_publicity_date", label: "公示日期", required: true, aliases: ["apply_or_publicity_date", "公示日期", "受理日期"] },
    { key: "review_stage", label: "审批阶段", required: true, aliases: ["review_stage", "审批阶段", "审评状态", "状态"] },
    { key: "approval_year", label: "获批年度（未获批须为空）", aliases: ["approval_year", "获批年度"] },
    { key: "approval_date", label: "获批日期（未获批须为空）", aliases: ["approval_date", "获批日期", "批准日期"] },
    { key: "reg_no", label: "获批注册证号", aliases: ["reg_no", "注册证号", "关联注册证号"] },
    { key: "reason_or_highlight", label: "优先审批法定理由", required: true, aliases: ["reason_or_highlight", "优先审批理由", "适用情形", "理由"] },
    { key: "primary_doc_id", label: "主来源原件编号", required: true, aliases: ["primary_doc_id", "来源文档编号"] },
    { key: "review_report_doc_id", label: "审评报告 PDF 编号", aliases: ["review_report_doc_id", "审评报告编号"] },
  ],
};
