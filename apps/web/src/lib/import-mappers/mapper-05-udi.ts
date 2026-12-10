import type { IndicatorMapper } from "./types";

/** 05 医疗器械 UDI 规格型号明细：按 V3.0 最小字段对齐 POST /api/registrations/import 契约 */
export const mapper05: IndicatorMapper = {
  seq: "05",
  name: "医疗器械UDI规格型号明细",
  channel: "table",
  indicatorId: "REG-022",
  primaryKey: "udi_di",
  status: "ready",
  note: "按 V3.0 最小字段对接 POST /api/registrations/import（target=udi），支持 14 位 UDI-DI 与规范化注册证号校验。",
  fields: [
    { key: "udi_di", label: "产品标识（UDI-DI）", required: true, aliases: ["udi_di", "UDI-DI", "产品标识", "最小销售单元产品标识"] },
    { key: "issuing_agency", label: "发码机构", aliases: ["issuing_agency", "发码机构"] },
    { key: "reg_no", label: "注册证号", required: true, aliases: ["reg_no", "注册证号", "注册证编号"] },
    { key: "product_name", label: "产品名称", required: true, aliases: ["product_name", "产品名称", "通用名称"] },
    { key: "model_spec", label: "规格型号", required: true, aliases: ["model_spec", "规格型号", "型号"] },
    { key: "package_level", label: "包装层级", required: true, aliases: ["package_level", "包装层级", "最小销售单元"] },
    { key: "enterprise_name", label: "生产企业 / 注册人", required: true, aliases: ["enterprise_name", "生产企业", "注册人", "注册人名称"] },
    { key: "category_code", label: "分类编码", required: true, aliases: ["category_code", "分类编码", "器械分类编码"] },
    { key: "publish_date", label: "发布日期", aliases: ["publish_date", "发布日期"] },
    { key: "source_url", label: "官方 UDID 详情直链", required: true, aliases: ["source_url", "官方链接", "详情链接"] },
  ],
};
