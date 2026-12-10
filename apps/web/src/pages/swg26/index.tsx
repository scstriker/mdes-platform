import { IconExternalLink } from "@tabler/icons-react";
import { Descriptions, EmptyState, SectionTitle, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const SWG26_OFFICIAL_ORG_URL =
  "https://std.samr.gov.cn/search/orgDetailView?data_id=E5EEF3B35EB07228E05397BE0A0A2CA9";

type Swg26PlanRow = {
  planNo: string;
  title: string;
  nature: string;
  status: string;
  sourceLabel: string;
  sourceUrl: string;
};

/** 经全国标准信息公共服务平台核验归口 SAC/SWG26 的在研国家标准计划 */
const VERIFIED_IN_PROGRESS_PLANS: readonly Swg26PlanRow[] = [
  {
    planNo: "20243439-T-469",
    title: "医疗装备信息集成 基础模型",
    nature: "推荐性国家标准计划",
    status: "在研",
    sourceLabel: "全国标准信息公共服务平台",
    sourceUrl: SWG26_OFFICIAL_ORG_URL,
  },
];

/**
 * SWG26 工作组首页（/swg26）：
 * - 页面正式标题：「全国医疗装备产业与应用标准化工作组」；
 * - 职责、管理归属、秘书处及项目归属均以全国标准信息公共服务平台登记为准；
 * - 严格区分「在研标准计划」与「已发布标准」，绝不收录未经官方平台逐项核验归口的已发布标准号。
 */
export default function Swg26Page() {
  return (
    <div className="w-full">
      {/* 区块 1：工作组概况（白底，1200px 齐平） */}
      <div className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
          <PageHead
            title="全国医疗装备产业与应用标准化工作组"
            link={{ label: "知识产权 · 标准目录 →", to: "/standards" }}
          />

          <section aria-labelledby="swg26-profile-heading" className="grid gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <SectionTitle level={2} as="h2">
                <span id="swg26-profile-heading">机构概况与职责边界</span>
              </SectionTitle>
              <a
                href={SWG26_OFFICIAL_ORG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
              >
                <span>全国标准信息公共服务平台官方登记与委员名录</span>
                <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
              </a>
            </div>

            <Descriptions
              columns={2}
              items={[
                {
                  term: "工作组编号",
                  value: <span className="code font-semibold text-brand-navy">SAC/SWG26</span>,
                },
                {
                  term: "批准筹建与成立时间",
                  value: "2022 年 8 月获国家标准委批准筹建；2022 年 11 月 14 日召开成立大会暨一届一次全体委员会议",
                },
                {
                  term: "业务指导单位",
                  value: "国家标准化管理委员会",
                },
                {
                  term: "日常管理单位",
                  value: "工业和信息化部、国家药品监督管理局",
                },
                {
                  term: "秘书处承担单位",
                  value: "机械工业仪器仪表综合技术经济研究所（ITEI）",
                },
                {
                  term: "第一届委员组成",
                  value: "101 名委员（覆盖生产企业、高校科研院所、医疗机构、检验检测与行业协会等单位）",
                },
                {
                  term: "工作职责与专业领域",
                  value:
                    "主要负责医疗装备共性基础、临床应用评价、系统集成、可靠性和安全性、数字化与智能化应用等跨行业、跨领域的国家标准制修订工作。",
                  full: true,
                },
                {
                  term: "登记出处",
                  value: (
                    <a
                      href={SWG26_OFFICIAL_ORG_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                    >
                      <span>全国标准信息公共服务平台（SAC/SWG26 组织机构详情）</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  ),
                  full: true,
                },
              ]}
            />
          </section>
        </div>
      </div>

      {/* 区块 2：在研标准计划（浅灰底交替） */}
      <div className="border-b border-border bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8 md:py-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <SectionTitle level={2} as="h2">
              <span id="swg26-plans-heading">在研标准计划</span>
            </SectionTitle>
            <span className="caption tabular-nums text-ink-muted">
              已核验归口 {VERIFIED_IN_PROGRESS_PLANS.length} 项
            </span>
          </div>

          <div className="overflow-x-auto border border-border bg-surface">
            <Table>
              <TableCaption className="sr-only">全国医疗装备产业与应用标准化工作组在研国家标准计划表</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">计划编号</TableHead>
                  <TableHead>标准计划名称</TableHead>
                  <TableHead className="w-40">标准性质</TableHead>
                  <TableHead className="w-24">状态</TableHead>
                  <TableHead className="w-48">核验来源</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {VERIFIED_IN_PROGRESS_PLANS.map((row) => (
                  <TableRow key={row.planNo}>
                    <TableCell className="code font-semibold text-brand-navy">{row.planNo}</TableCell>
                    <TableCell className="font-semibold text-ink">{row.title}</TableCell>
                    <TableCell className="text-ink-muted">{row.nature}</TableCell>
                    <TableCell className="text-ink">{row.status}</TableCell>
                    <TableCell>
                      <a
                        href={row.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                      >
                        <span>{row.sourceLabel}</span>
                        <IconExternalLink size={13} aria-hidden="true" className="shrink-0" />
                      </a>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* 区块 3：已发布标准（白底交替，严格零虚构） */}
      <div className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8 md:py-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <SectionTitle level={2} as="h2">
              <span id="swg26-published-heading">已发布标准</span>
            </SectionTitle>
            <TextLink to="/standards" className="body-sm font-semibold">
              查询全行业现行医疗器械标准 →
            </TextLink>
          </div>

          <div className="border border-border bg-surface-sunken p-4">
            <EmptyState
              title="暂无经逐项核验归口的已发布标准"
              description="工作组归口已发布国家标准须对照全国标准信息公共服务平台归口目录逐项核验后收录；如需查询医疗器械现行国家标准与医药行业标准，可前往「知识产权 → 标准」目录，或访问全国标准信息公共服务平台核查最新发布清单。"
              action={
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={SWG26_OFFICIAL_ORG_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-link hover:border-brand-navy hover:underline focus-ring"
                  >
                    <span>全国标准信息公共服务平台</span>
                    <IconExternalLink size={14} aria-hidden="true" />
                  </a>
                  <TextLink to="/standards" className="body-sm font-semibold">
                    前往标准目录 →
                  </TextLink>
                </div>
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
