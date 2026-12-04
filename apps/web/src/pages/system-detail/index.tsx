import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import {
  computeReviewStageStats,
  REG_SEED_MRI_UDI,
  REG_SEED_SPECIAL_REVIEWS,
  toStatisticListItem,
  V2_SEED_STATISTICS,
  type RegChannelType,
} from "@mdes/shared";
import { IconArrowRight, IconExternalLink } from "@tabler/icons-react";
import { DataTable, formatNumber, Notice, TextLink, type DataTableColumn } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { StatistaFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DATA_FORM_LABEL,
  formatIndicatorFrequency,
  LEVEL1_SECTIONS,
  SYSTEM_INDICATORS,
  SYSTEM_NOTE,
  type IndicatorPhase,
  type SystemIndicator,
} from "@/content/system-v3";
import {
  ApiError,
  useAllObservations,
  useRegSummary,
  useRegUdi,
  useStatisticsList,
  useTradeOverview,
  useTradePeriods,
} from "@/lib/api";
import { statistaHorizontalBarOption, statistaTrendWithPartialOption } from "@/lib/charts/theme";
import { showDemoChrome } from "@/lib/demo-chrome";
import { buildSlice, dimensionsOf, resolveSelection } from "@/lib/observations/slice";
import { formatBalanceYi, formatSharePct, formatUsdToYi, usdToYiNumber } from "@/lib/trade-format";
import { cn } from "@/lib/utils";
import { TRACK_DISTRIBUTION } from "@/pages/products/data";
import { PROVINCIAL_CONCENTRATION } from "@/pages/enterprises/data";
import { POLICY_TOPIC_DISTRIBUTION } from "@/pages/reports/data";
import { HIGH_CONCENTRATION_HS, TRADE_CATEGORIES } from "@/pages/trade/data";

const CHAPTERS = [
  { id: "s-definition", label: "定义与问题" },
  { id: "s-published-stats", label: "关联统计成果" },
  { id: "s-preview", label: "数据预览" },
  { id: "s-caliber", label: "口径与边界" },
  { id: "s-related", label: "关联指标" },
] as const;

const RETIRED_SEQS = new Set(["17", "18", "31", "33", "34"]);

const PHASE_LABEL: Record<IndicatorPhase, string> = {
  phase1: "已上线",
  partial: "重点覆盖",
  later: "规划拓展",
};

const CHANNEL_DESCRIPTION: Record<SystemIndicator["channel"], string> = {
  table: "结构化统计与明细表归集",
  file: "官方发布原件与章节条款索引归档",
  mixed: "结构化统计表与官方公报原文成对归集",
};

function stripLevel1Prefix(name: string) {
  return name.replace(/^[一二三四五六七八九十]+、/, "");
}

type RegTabKey = "stock" | "initial" | "filing";

const REG_01_VIEWS: readonly {
  key: RegTabKey;
  label: string;
  barTitle: string;
  subtitle: string;
  provinces: readonly { name: string; value: number; share: string }[];
}[] = [
  {
    key: "stock",
    label: "期末有效存量",
    barTitle: "期末有效国产第三类注册证存量集中于苏粤京沪浙五省市",
    subtitle: "截至 2026 年 9 月末 · 前八省市国产有效第三类医疗器械注册证存量（单位：件）",
    provinces: [
      { name: "江苏", value: 4620, share: "18.7%" },
      { name: "广东", value: 4390, share: "17.8%" },
      { name: "北京", value: 4180, share: "16.9%" },
      { name: "上海", value: 3750, share: "15.2%" },
      { name: "浙江", value: 2840, share: "11.5%" },
      { name: "山东", value: 1920, share: "7.8%" },
      { name: "天津", value: 1360, share: "5.5%" },
      { name: "湖北", value: 1190, share: "4.8%" },
    ],
  },
  {
    key: "initial",
    label: "年度首次注册",
    barTitle: "东部五省市合计约占国产第三类年度首次注册新增量的 63%",
    subtitle: "2025 年度 · 前八省市国产第三类医疗器械首次注册批准数量（单位：件）",
    provinces: [
      { name: "广东", value: 412, share: "14.7%" },
      { name: "江苏", value: 386, share: "13.7%" },
      { name: "上海", value: 341, share: "12.1%" },
      { name: "北京", value: 338, share: "12.0%" },
      { name: "浙江", value: 297, share: "10.6%" },
      { name: "山东", value: 186, share: "6.6%" },
      { name: "湖北", value: 142, share: "5.1%" },
      { name: "四川", value: 128, share: "4.6%" },
    ],
  },
  {
    key: "filing",
    label: "第一类备案",
    barTitle: "第一类医疗器械备案凭证集中于粤苏浙鲁制造集群",
    subtitle: "截至 2026 年 9 月末 · 前八省市第一类医疗器械备案凭证累计有效数（单位：件）",
    provinces: [
      { name: "广东", value: 28450, share: "21.4%" },
      { name: "江苏", value: 24120, share: "18.1%" },
      { name: "浙江", value: 19680, share: "14.8%" },
      { name: "山东", value: 17940, share: "13.5%" },
      { name: "河北", value: 11260, share: "8.5%" },
      { name: "河南", value: 10430, share: "7.8%" },
      { name: "上海", value: 8950, share: "6.7%" },
      { name: "湖北", value: 8310, share: "6.3%" },
    ],
  },
];

const REG_01_SAMPLES = [
  {
    no: "国械注准20263010537",
    name: "腹腔内窥镜单孔手术系统",
    category: "第三类 · 01有源手术器械",
    org: "（示意）北京术锐机器人股份有限公司",
    region: "北京",
    date: "2026-09-11",
    status: "有效",
  },
  {
    no: "国械注准20263060412",
    name: "5.0T 超高场全身磁共振成像系统",
    category: "第三类 · 06医用成像器械",
    org: "（示意）上海联影医疗科技股份有限公司",
    region: "上海",
    date: "2026-08-19",
    status: "有效",
  },
  {
    no: "国械注准20263120309",
    name: "植入式左心室辅助系统",
    category: "第三类 · 12有源植入器械",
    org: "（示意）深圳核心医疗科技股份有限公司",
    region: "广东",
    date: "2026-08-03",
    status: "有效",
  },
  {
    no: "国械注准20263210176",
    name: "冠脉 CT 血流储备分数计算软件",
    category: "第三类 · 21医用软件",
    org: "（示意）科亚医疗科技股份有限公司",
    region: "北京",
    date: "2026-09-17",
    status: "有效",
  },
] as const;

const IP_STANDARDS_PREVIEW = [
  { label: "强制性国家标准（GB）", value: 142, share: "7.2%" },
  { label: "强制性行业标准（YY）", value: 396, share: "20.1%" },
  { label: "推荐性国家标准（GB/T）", value: 248, share: "12.6%" },
  { label: "推荐性行业标准（YY/T）", value: 1184, share: "60.1%" },
] as const;

export default function SystemDetailPage() {
  const { seq = "" } = useParams();
  const normalizedSeq = seq.padStart(2, "0");
  const meta = SYSTEM_INDICATORS.find((i) => i.seq === seq || i.seq === normalizedSeq);

  if (!meta) {
    const isRetired = RETIRED_SEQS.has(seq) || RETIRED_SEQS.has(normalizedSeq);
    return (
      <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-8 md:px-8">
        <PageHead
          title={`未收录指标序号 ${seq}`}
          breadcrumbs={[
            { label: "指标目录", href: "/system" },
            { label: seq || "未知序号" },
          ]}
        />
        <p className="max-w-2xl body text-ink-muted">
          {isRetired
            ? `序号 ${normalizedSeq} 在《指标体系 V3.0》修订中已精简归并。${SYSTEM_NOTE}`
            : `当前指标体系共收录 33 项三级指标（编号 01–38），未找到序号「${seq}」。`}
        </p>
        <Button asChild variant="secondary" className="justify-self-start">
          <Link to="/system">返回指标目录</Link>
        </Button>
      </div>
    );
  }

  return <IndicatorProfile key={meta.seq} meta={meta} />;
}

function IndicatorProfile({ meta }: { meta: SystemIndicator }) {
  const [activeChapter, setActiveChapter] = useState<string>(CHAPTERS[0].id);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const elements = CHAPTERS.map((c) => document.getElementById(c.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (elements.length === 0) return;

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const first = CHAPTERS.find((c) => visible.has(c.id));
        if (first) setActiveChapter(first.id);
      },
      { rootMargin: "-88px 0px -60% 0px", threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [meta.seq]);

  const level1Section = LEVEL1_SECTIONS.find((s) => s.name === meta.level1);
  const frequencyText = formatIndicatorFrequency(meta.frequency);

  const publishedStatsQuery = useStatisticsList({ v3_seq: meta.seq });
  const publishedStats = useMemo(() => {
    if (publishedStatsQuery.data?.items) {
      return publishedStatsQuery.data.items;
    }
    return V2_SEED_STATISTICS.filter((s) => s.indicator_refs.v3_seqs.includes(meta.seq)).map((s) =>
      toStatisticListItem(s),
    );
  }, [publishedStatsQuery.data, meta.seq]);

  const relatedItems = useMemo(
    () =>
      meta.relatedSeqs
        .map((rSeq) => SYSTEM_INDICATORS.find((item) => item.seq === rSeq))
        .filter((item): item is SystemIndicator => Boolean(item)),
    [meta.relatedSeqs],
  );

  const relatedColumns: DataTableColumn<SystemIndicator>[] = useMemo(
    () => [
      { key: "seq", title: "序号", type: "code", colClassName: "w-16" },
      {
        key: "name",
        title: "关联三级指标",
        primary: true,
        cell: (r) => <TextLink to={`/system/${r.seq}`}>{r.name}</TextLink>,
      },
      {
        key: "level1",
        title: "所属一级领域",
        colClassName: "w-44",
        value: (r) => stripLevel1Prefix(r.level1),
        cell: (r) => <span className="body-sm text-ink">{stripLevel1Prefix(r.level1)}</span>,
      },
      {
        key: "dataForms",
        title: "数据形态",
        colClassName: "w-28",
        cell: (r) => <span className="body-sm text-ink-muted">{r.dataForms.map((f) => DATA_FORM_LABEL[f]).join("·")}</span>,
      },
      {
        key: "phase",
        title: "覆盖状态",
        colClassName: "w-24",
        cell: (r) => (
          <span className={cn("caption", r.phase === "phase1" ? "font-semibold text-brand-navy" : "text-ink-muted")}>
            {PHASE_LABEL[r.phase]}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 py-6 md:flex-row md:gap-10 md:px-8 md:py-8">
      <nav
        aria-label="本页章节"
        className="shrink-0 md:sticky md:top-20 md:w-44 md:self-start md:border-r md:border-border md:pr-5"
      >
        <p className="mb-2 hidden caption font-semibold text-ink-muted md:block">本页章节</p>
        <ul className="grid grid-cols-2 border-y border-border md:grid-cols-1 md:divide-y md:divide-border md:border-t-0">
          {CHAPTERS.map((ch) => {
            const isCurrent = activeChapter === ch.id;
            return (
              <li key={ch.id}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveChapter(ch.id);
                    document.getElementById(ch.id)?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center py-2.5 pr-2 pl-3 text-left body-sm transition-colors focus-ring",
                    isCurrent
                      ? "border-l-2 border-brand-navy bg-info-bg font-semibold text-brand-navy"
                      : "border-l-2 border-transparent text-ink hover:text-brand-navy",
                  )}
                >
                  <span className="min-w-0 truncate">{ch.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="grid min-w-0 flex-1 gap-10">
        <div className="grid gap-3">
          <PageHead
            title={`${meta.seq} ${meta.name}`}
            breadcrumbs={[
              { label: "指标目录", href: "/system" },
              {
                label: stripLevel1Prefix(meta.level1),
                href: level1Section ? `/system?l1=${level1Section.id}` : undefined,
              },
              { label: `${meta.seq} ${meta.name}` },
            ]}
            link={{ label: `前往${meta.subpageLabel} →`, to: meta.subpageHref }}
          />

          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 caption text-ink-muted">
            <span>计量单位：{meta.unit}</span>
            <span aria-hidden="true">·</span>
            <span>更新频度：{frequencyText}</span>
            <span aria-hidden="true">·</span>
            <span>
              数据形态：{meta.dataForms.map((f) => DATA_FORM_LABEL[f]).join("·")}
              {meta.parsingMark ? ` ${meta.parsingMark}` : ""}
            </span>
            <span aria-hidden="true">·</span>
            <span>来源：{meta.source}</span>
            <span aria-hidden="true">·</span>
            <span>{PHASE_LABEL[meta.phase]}</span>
          </p>
        </div>

        {/* 定义与问题 */}
        <section id="s-definition" className="grid scroll-mt-24 gap-5">
          <SectionHead title="定义与常见分析问题" />
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-border">
            <div className="grid content-start gap-4 lg:col-span-7 lg:pr-8">
              <div className="grid gap-1.5">
                <h3 className="label text-ink-muted">记录内容</h3>
                <p className="body text-ink">{meta.recordWhat}</p>
              </div>
              <div className="grid gap-1.5">
                <h3 className="label text-ink-muted">统计维度</h3>
                <p className="body-sm text-ink-muted">{meta.dimensions.join(" · ")}</p>
              </div>
            </div>

            <div className="grid content-start gap-3 border-t border-border pt-5 lg:col-span-5 lg:border-t-0 lg:pt-0 lg:pl-8">
              <h3 className="label text-ink-muted">常见分析问题</h3>
              <ul className="grid divide-y divide-border">
                {meta.canAnswer.map((question) => (
                  <li key={question} className="py-2.5 first:pt-0 last:pb-0 body-sm text-ink">
                    {question}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 关联统计成果 */}
        <section id="s-published-stats" className="grid scroll-mt-24 gap-4">
          <SectionHead title="关联统计成果" />
          {publishedStats.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface-sunken px-4 py-3 body-sm text-ink-muted">
              <span>本指标暂未单列已发布统计图卡，可前往对应业务库或统计成果库查阅。</span>
              <TextLink to="/statistics">全部统计成果 →</TextLink>
            </div>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {publishedStats.map((st) => {
                const kpiText = st.summary_kpi.headline_value.endsWith("%")
                  ? st.summary_kpi.headline_value
                  : st.summary_kpi.unit === "%"
                    ? `${st.summary_kpi.headline_value}%`
                    : `${st.summary_kpi.headline_value} ${st.summary_kpi.unit}`;
                return (
                  <li key={st.statistic_id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                    <div className="grid min-w-0 flex-1 gap-1">
                      <Link
                        to={`/statistics/${encodeURIComponent(st.statistic_id)}`}
                        className="body font-semibold text-brand-navy hover:underline focus-ring"
                      >
                        {st.title}
                      </Link>
                      <p className="caption text-ink-muted">
                        {st.source_org} · {st.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <p className="caption text-ink-muted">{st.summary_kpi.period}</p>
                        <p className="body-sm font-semibold tabular-nums text-brand-navy">{kpiText}</p>
                      </div>
                      <IconArrowRight size={16} className="text-ink-muted" aria-hidden="true" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* 数据预览 */}
        <section id="s-preview" className="grid scroll-mt-24 gap-6">
          <SectionHead title="数据预览" />
          {meta.seq === "01" ? (
            <Preview01 />
          ) : meta.seq === "02" || meta.seq === "03" ? (
            <RegSpecialSummaryPreview meta={meta} />
          ) : meta.seq === "05" ? (
            <RegUdiSummaryPreview meta={meta} />
          ) : (
            <DomainStatistaPreview meta={meta} />
          )}
        </section>

        {/* 口径与边界 */}
        <section id="s-caliber" className="grid scroll-mt-24 gap-4">
          <SectionHead title="口径与边界" />
          <dl className="divide-y divide-border border-y border-border">
            <LedgerRow term="记录粒度" value={meta.grain} />
            <LedgerRow
              term="采集与更新"
              value={`${meta.source} · ${frequencyText}（${CHANNEL_DESCRIPTION[meta.channel]}）`}
            />
            <LedgerRow term="口径边界" value={meta.boundary} />
          </dl>
        </section>

        {/* 关联指标 */}
        <section id="s-related" className="grid scroll-mt-24 gap-4">
          <SectionHead title="关联指标" />
          <DataTable
            caption="关联三级指标目录"
            columns={relatedColumns}
            data={relatedItems}
            getRowId={(r) => r.seq}
            fixedLayout
            dense
          />
        </section>
      </div>
    </div>
  );
}

function Preview01() {
  const [tabKey, setTabKey] = useState<RegTabKey>("initial");
  const demoChrome = showDemoChrome();
  const currentView = REG_01_VIEWS.find((v) => v.key === tabKey) ?? REG_01_VIEWS[1];

  const tableColumns = [
    { key: "name", title: "省市" },
    { key: "value", title: "注册/备案数量(件)", align: "right" as const },
    { key: "share", title: "占全国比重", align: "right" as const },
  ];

  const tableRows = currentView.provinces.map((p) => ({
    name: p.name,
    value: formatNumber(p.value),
    share: p.share,
  }));

  return (
    <div className="grid gap-8">
      <StatistaFigure
        title={currentView.barTitle}
        subtitle={currentView.subtitle}
        controls={
          <div role="group" aria-label="注册与备案统计口径切换" className="flex flex-wrap gap-2">
            {REG_01_VIEWS.map((view) => {
              const selected = view.key === tabKey;
              return (
                <button
                  key={view.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setTabKey(view.key)}
                  className={cn(
                    "cursor-pointer border px-3 py-1 caption font-semibold transition-colors focus-ring",
                    selected
                      ? "border-brand-navy bg-brand-navy text-on-brand"
                      : "border-border bg-surface text-ink hover:border-brand-navy",
                  )}
                >
                  {view.label}
                </button>
              );
            })}
          </div>
        }
        ariaLabel={currentView.barTitle}
        height={264}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: currentView.provinces.map((p) => p.name),
            values: currentView.provinces.map((p) => p.value),
            labels: currentView.provinces.map((p) => `${p.value.toLocaleString("zh-CN")} 件（${p.share}）`),
            highlightTopN: 5,
            rightPadding: 112,
          })
        }
        tableColumns={tableColumns}
        tableRows={tableRows}
        exportName={`indicator-01-${tabKey}`}
        source="国家药监局医疗器械注册与备案数据库"
        note="第一类备案与第二、三类注册证管理层级不同，分列统计不直接合并加总"
      />

      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="title-nav text-brand-navy">字段抽样预览</h3>
          <TextLink to="/regulation/registrations">前往注册与准入库 →</TextLink>
        </div>

        <Table dense>
          <TableCaption className="sr-only">医疗器械注册证明细结构化抽样记录</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>注册证号</TableHead>
              <TableHead>产品名称</TableHead>
              <TableHead>管理类别与目录</TableHead>
              <TableHead>注册人</TableHead>
              <TableHead>省份</TableHead>
              <TableHead>批准日期</TableHead>
              <TableHead>有效状态</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {REG_01_SAMPLES.map((r) => (
              <TableRow key={r.no}>
                <TableCell className="code whitespace-nowrap">{r.no}</TableCell>
                <TableCell className="font-semibold text-ink">{r.name}</TableCell>
                <TableCell className="text-ink-muted">{r.category}</TableCell>
                <TableCell className="text-ink-muted">
                  {demoChrome ? r.org : r.org.replace(/（示意）/g, "")}
                </TableCell>
                <TableCell>{r.region}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{r.date}</TableCell>
                <TableCell className="text-ink-muted">{r.status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

const SEED_REG_SUMMARY = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);

function RegSpecialSummaryPreview({ meta }: { meta: SystemIndicator }) {
  const channel: RegChannelType = meta.seq === "02" ? "innovation" : "priority";
  const channelLabel = channel === "innovation" ? "创新审批" : "优先审批";
  const summaryQuery = useRegSummary(channel);
  const summary = summaryQuery.data ?? SEED_REG_SUMMARY;
  const stats = channel === "innovation" ? summary.innovation : summary.priority;

  const stageRows = [
    { label: "公示中", value: stats.by_stage.publicized },
    { label: "审评中", value: stats.by_stage.under_review },
    { label: "已获批", value: stats.by_stage.approved },
    ...(stats.by_stage.withdrawn > 0 ? [{ label: "已撤回", value: stats.by_stage.withdrawn }] : []),
  ];

  const allYears = Array.from(
    new Set([
      ...stats.by_apply_year.map((y) => y.year),
      ...stats.by_approval_year.map((y) => y.year),
    ]),
  ).sort((a, b) => a - b);

  const applyMap = new Map(stats.by_apply_year.map((y) => [y.year, y.count]));
  const approvalMap = new Map(stats.by_approval_year.map((y) => [y.year, y.count]));
  const yearLabels = allYears.map((y) => String(y));
  const applyValues = allYears.map((y) => applyMap.get(y) ?? 0);
  const approvalValues = allYears.map((y) => approvalMap.get(y) ?? 0);

  return (
    <div className="grid gap-6" data-testid={`system-${meta.seq}-live-summary`}>
      <div className="grid grid-cols-2 border-t-2 border-t-brand-navy border-b border-border bg-surface md:grid-cols-4 md:divide-x md:divide-border">
        <div className="grid gap-1 border-r border-b border-border px-4 py-3.5 md:border-r-0 md:border-b-0">
          <span className="label text-ink-muted">公示中</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(stats.by_stage.publicized)}
            <span className="ml-1 body-sm font-normal text-ink-muted">项</span>
          </span>
        </div>
        <div className="grid gap-1 border-b border-border px-4 py-3.5 md:border-b-0">
          <span className="label text-ink-muted">审评中</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(stats.by_stage.under_review)}
            <span className="ml-1 body-sm font-normal text-ink-muted">项</span>
          </span>
        </div>
        <div className="grid gap-1 border-r border-border px-4 py-3.5 md:border-r-0">
          <span className="label text-ink-muted">已获批</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(stats.by_stage.approved)}
            <span className="ml-1 body-sm font-normal text-ink-muted">项</span>
          </span>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="label text-ink-muted">附审评报告 PDF</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(stats.with_review_report)}
            <span className="ml-1 body-sm font-normal text-ink-muted">份</span>
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <StatistaFigure
          title={`${channelLabel}审评阶段分布（公示、审评与获批严格分列）`}
          subtitle={`共收录 ${stats.total} 项精选解析样本 · 单位：项`}
          ariaLabel={`${channelLabel}审评阶段横向条形图`}
          height={236}
          option={(t) =>
            statistaHorizontalBarOption(t, {
              categories: stageRows.map((r) => r.label),
              values: stageRows.map((r) => r.value),
              labels: stageRows.map((r) => `${formatNumber(r.value)} 项`),
              rightPadding: 72,
            })
          }
          tableColumns={[
            { key: "stage", title: "审评阶段" },
            { key: "count", title: "项目数(项)", align: "right" },
          ]}
          tableRows={stageRows.map((r) => ({ stage: r.label, count: r.value }))}
          exportName={`indicator-${meta.seq}-stages`}
          source="国家药监局（NMPA）· 器审中心（CMDE）"
          note="公示中、审评中与正式获批分别计数，不合并加总"
        />

        <StatistaFigure
          title={`${channelLabel}申请/公示年度与获批年度分列趋势`}
          subtitle={`${yearLabels[0] ?? "2022"}—${yearLabels[yearLabels.length - 1] ?? "2026"} · 单位：项`}
          ariaLabel={`${channelLabel}年度趋势折线图`}
          height={236}
          option={(t) =>
            statistaTrendWithPartialOption(t, {
              periods: yearLabels,
              lastIsPartial: false,
              series: [
                { name: "申请/公示项目", values: applyValues, colorIndex: 1, showLabels: true },
                { name: "正式获批注册", values: approvalValues, colorIndex: 0, showLabels: true },
              ],
            })
          }
          tableColumns={[
            { key: "year", title: "年度" },
            { key: "applied", title: "申请/公示(项)", align: "right" },
            { key: "approved", title: "正式获批(项)", align: "right" },
          ]}
          tableRows={allYears.map((y, idx) => ({
            year: String(y),
            applied: applyValues[idx] ?? 0,
            approved: approvalValues[idx] ?? 0,
          }))}
          exportName={`indicator-${meta.seq}-yearly`}
          source="国家药监局（NMPA）· 器审中心（CMDE）"
          note="获批年度仅统计已获批项，未获批项目不计入获批序列"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 caption text-ink-muted">
        <span>{summary.scope_notice}</span>
        <TextLink to={`/regulation/registrations?tab=${channel}`} className="body-sm font-semibold">
          浏览全部{channelLabel}解析记录 →
        </TextLink>
      </div>
    </div>
  );
}

function RegUdiSummaryPreview({ meta }: { meta: SystemIndicator }) {
  const summaryQuery = useRegSummary();
  const udiQuery = useRegUdi({ limit: 50 });
  const summary = summaryQuery.data ?? SEED_REG_SUMMARY;
  const udiStats = summary.udi;
  const udiRows = udiQuery.data?.items ?? REG_SEED_MRI_UDI;

  return (
    <div className="grid gap-6" data-testid="system-05-live-summary">
      <div className="grid grid-cols-3 border-t-2 border-t-brand-navy border-b border-border bg-surface divide-x divide-border">
        <div className="grid gap-1 px-4 py-3.5">
          <span className="label text-ink-muted">磁共振 UDI-DI</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(udiStats.total)}
            <span className="ml-1 body-sm font-normal text-ink-muted">条</span>
          </span>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="label text-ink-muted">对应注册证</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(udiStats.distinct_reg_nos)}
            <span className="ml-1 body-sm font-normal text-ink-muted">张</span>
          </span>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="label text-ink-muted">覆盖注册人企业</span>
          <span className="numeral tabular-nums text-brand-navy">
            {formatNumber(udiStats.distinct_enterprises)}
            <span className="ml-1 body-sm font-normal text-ink-muted">家</span>
          </span>
        </div>
      </div>

      <StatistaFigure
        title="磁共振成像系统（06-09-03）真实 UDI-DI 企业分布"
        subtitle={`覆盖 ${udiStats.by_category.map((c) => `${c.category_code} ${c.category_label}`).join("、")} · 单位：条`}
        ariaLabel="磁共振 UDI-DI 按企业分布横向条形图"
        height={232}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: udiStats.by_enterprise.map((e) => e.enterprise_name),
            values: udiStats.by_enterprise.map((e) => e.count),
            labels: udiStats.by_enterprise.map((e) => `${e.count} 条`),
            highlightTopN: 1,
            rightPadding: 64,
          })
        }
        tableColumns={[
          { key: "enterprise", title: "生产企业 / 注册人" },
          { key: "count", title: "UDI-DI 条数", align: "right" },
        ]}
        tableRows={udiStats.by_enterprise.map((e) => ({
          enterprise: e.enterprise_name,
          count: e.count,
        }))}
        exportName={`indicator-${meta.seq}-udi`}
        source="国家药监局医疗器械唯一标识数据库（udi.nmpa.gov.cn）"
        note="UDI-DI 与注册证为多对一关系，不将 UDI 条数等同于注册证数量"
      />

      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="title-nav text-brand-navy">已收录磁共振 UDI-DI 规格明细</h3>
          <TextLink to="/products?channel=udi" className="body-sm font-semibold">
            前往产品与 UDI 库 →
          </TextLink>
        </div>

        <Table dense>
          <TableCaption className="sr-only">磁共振 UDI-DI 最小字段明细</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>UDI-DI</TableHead>
              <TableHead>规格型号</TableHead>
              <TableHead>关联注册证号</TableHead>
              <TableHead>生产企业 / 注册人</TableHead>
              <TableHead>发布日期</TableHead>
              <TableHead>官方直链</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {udiRows.map((u) => (
              <TableRow key={u.udi_di}>
                <TableCell className="code font-semibold text-brand-navy">{u.udi_di}</TableCell>
                <TableCell>
                  {u.model_slug ? (
                    <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-semibold">
                      {u.model_spec}
                    </TextLink>
                  ) : (
                    u.model_spec
                  )}
                </TableCell>
                <TableCell className="code">{u.reg_no}</TableCell>
                <TableCell className="text-ink-muted">{u.enterprise_name}</TableCell>
                <TableCell className="tabular-nums text-ink-muted">{u.publish_date ?? "—"}</TableCell>
                <TableCell>
                  <a
                    href={u.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                  >
                    <span>UDID 详情</span>
                    <IconExternalLink size={12} aria-hidden="true" />
                  </a>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function Trade38SnapshotPreview({ meta }: { meta: SystemIndicator }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPeriod = searchParams.get("period")?.trim() ?? "";
  const tradeOverview = useTradeOverview(requestedPeriod || undefined, undefined, meta.seq === "38");
  const tradePeriods = useTradePeriods(undefined, meta.seq === "38" && Boolean(requestedPeriod));

  if (
    Boolean(requestedPeriod) &&
    tradeOverview.isError &&
    tradeOverview.error instanceof ApiError &&
    tradeOverview.error.status === 404
  ) {
    const avail = tradePeriods.data?.availablePeriods ?? [];
    return (
      <div className="grid gap-3" data-testid="system-38-unpublished">
        <Notice tone="warning" title={`38 号指标统计期间「${requestedPeriod}」尚未发布`}>
          已发布可用期间：{avail.join("、") || "暂无已发布期间"}。
        </Notice>
        {avail.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {avail.map((p) => (
              <Button
                key={p}
                size="sm"
                variant="secondary"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set("period", p);
                  setSearchParams(next);
                }}
              >
                切换至 {p}
              </Button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (tradeOverview.data?.status !== "published") {
    return null;
  }

  const snap = tradeOverview.data;
  const pts = snap.trend.length > 0 ? snap.trend : [
    {
      period: snap.period,
      importUsd: snap.totals.importUsd,
      exportUsd: snap.totals.exportUsd,
      balanceUsd: snap.totals.balanceUsd,
      importYoyPct: snap.totals.importYoyPct,
      exportYoyPct: snap.totals.exportYoyPct,
      isPartial: false,
    },
  ];

  return (
    <div className="grid gap-4" data-testid="system-38-live-snapshot">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface-sunken px-4 py-3 body-sm text-ink">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            统计期间：<strong className="code text-brand-navy">{snap.period}</strong>
          </span>
          <span>
            字典版本：<strong className="code">{snap.dictVersion}</strong>
          </span>
          <span>
            发布版本：<span className="code text-brand-navy">{snap.releaseId}</span>
          </span>
          <span>
            进口 <strong>{formatUsdToYi(snap.totals.importUsd, 4)}</strong> 亿美元（{snap.totals.importUsd.toLocaleString("zh-CN")} 美元）
          </span>
          <span>
            出口 <strong>{formatUsdToYi(snap.totals.exportUsd, 4)}</strong> 亿美元（{snap.totals.exportUsd.toLocaleString("zh-CN")} 美元）
          </span>
          <span>
            差额 <strong>{formatBalanceYi(snap.totals.balanceUsd, 4)}</strong> 亿美元 · 进口 CR3{" "}
            <strong>{formatSharePct(snap.concentration.import.cr3)}</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <TextLink to={`/trade?period=${encodeURIComponent(snap.period)}`}>进出口贸易同版 →</TextLink>
          <TextLink to={`/admin/observations?indicator_id=TRD-001&period=${encodeURIComponent(snap.period)}`}>
            观测值核查 →
          </TextLink>
        </div>
      </div>

      <StatistaFigure
        title={`${snap.period} 医疗器械进出口规模与差额（字典 ${snap.dictVersion}）`}
        subtitle={`覆盖 ${snap.coverage.coveredMonths} 个自然月 · 单位：亿美元`}
        ariaLabel={`指标38 ${snap.period}进出口规模趋势图`}
        height={252}
        option={(t) =>
          statistaTrendWithPartialOption(t, {
            periods: pts.map((p) => p.period),
            lastIsPartial: false,
            series: [
              { name: "出口额(亿美元)", values: pts.map((p) => usdToYiNumber(p.exportUsd, 4)), colorIndex: 0, showLabels: pts.length <= 6 },
              { name: "进口额(亿美元)", values: pts.map((p) => usdToYiNumber(p.importUsd, 4)), colorIndex: 1, showLabels: false },
              { name: "差额(亿美元)", values: pts.map((p) => usdToYiNumber(p.balanceUsd, 4)), colorIndex: 2, showLabels: pts.length <= 6 },
            ],
          })
        }
        tableColumns={[
          { key: "period", title: "统计期间" },
          { key: "exportYi", title: "出口额(亿美元)", align: "right" },
          { key: "importYi", title: "进口额(亿美元)", align: "right" },
          { key: "balanceYi", title: "差额(亿美元)", align: "right" },
          { key: "importRawUsd", title: "进口原额(美元)", align: "right" },
          { key: "exportRawUsd", title: "出口原额(美元)", align: "right" },
        ]}
        tableRows={pts.map((p) => ({
          period: p.period,
          exportYi: formatUsdToYi(p.exportUsd, 4),
          importYi: formatUsdToYi(p.importUsd, 4),
          balanceYi: formatBalanceYi(p.balanceUsd, 4),
          importRawUsd: p.importUsd,
          exportRawUsd: p.exportUsd,
        }))}
        exportName={`indicator-38-${snap.period}`}
        source={`中国海关月度美元统计 · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
        note={`覆盖月份：${snap.coverage.months.join(", ")}`}
      />
    </div>
  );
}

function DomainStatistaPreview({ meta }: { meta: SystemIndicator }) {
  const [searchParams] = useSearchParams();
  const hasExplicitPeriod = Boolean(searchParams.get("period")?.trim());
  const tradeOverview = useTradeOverview(undefined, undefined, meta.seq === "38");
  const primaryV12 = meta.v12Codes[0] ?? "";
  const liveObs = useAllObservations(primaryV12 ? { indicator_id: primaryV12 } : { indicator_id: "__none__" });
  const liveRows = useMemo(() => (primaryV12 ? (liveObs.data?.items ?? []) : []), [primaryV12, liveObs.data]);

  if (meta.seq === "38" && (hasExplicitPeriod || tradeOverview.data?.status === "published")) {
    return <Trade38SnapshotPreview meta={meta} />;
  }

  const liveSlice = useMemo(() => {
    if (liveRows.length === 0) return null;
    const dims = dimensionsOf(liveRows);
    const { selection } = resolveSelection(liveRows, {}, undefined);
    const slice = buildSlice(liveRows, selection, undefined);
    return slice.series.length > 0 && slice.periods.length > 0 ? { slice, dims } : null;
  }, [liveRows]);

  if (liveSlice) {
    const pts = liveSlice.slice.series[0].points;
    const periods = pts.map((p) => p.period);
    const vals = pts.map((p) => p.value);
    return (
      <StatistaFigure
        title={`${meta.name}时间序列走势`}
        subtitle={`${periods[0]} — ${periods[periods.length - 1]} · 计量单位：${meta.unit}`}
        ariaLabel={`${meta.name}趋势折线图`}
        height={252}
        option={(t) =>
          statistaTrendWithPartialOption(t, {
            periods,
            lastIsPartial: false,
            series: [{ name: meta.name, values: vals, showLabels: true }],
          })
        }
        tableColumns={[
          { key: "period", title: "统计期间" },
          { key: "value", title: `数值（${meta.unit}）`, align: "right" },
        ]}
        tableRows={pts.map((p) => ({ period: p.period, value: formatNumber(p.value) }))}
        exportName={`indicator-${meta.seq}-live`}
        source={meta.source}
        note={`更新频度：${formatIndicatorFrequency(meta.frequency)}`}
      />
    );
  }

  if (meta.level1.includes("进出口")) {
    const items = [
      ...HIGH_CONCENTRATION_HS.map((h) => ({ name: h.itemName.slice(0, 12), val: Number.parseFloat(h.cr3) })),
      ...TRADE_CATEGORIES.slice(0, 3).map((c) => ({ name: c.category, val: Number.parseFloat(c.importCr3) })),
    ];
    return (
      <StatistaFigure
        title="关键零部件进口来源国高度集中，整机贸易保持顺差"
        subtitle="2026 年前三季度 · 代表性医疗装备品类与关键税号进口 CR3 集中度（单位：%）"
        ariaLabel="医疗器械品类与关键税号进口集中度横向条形图"
        height={248}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: items.map((i) => i.name),
            values: items.map((i) => i.val),
            labels: items.map((i) => `${i.val.toFixed(1)}%`),
            highlightTopN: 3,
            max: 100,
            rightPadding: 76,
          })
        }
        tableColumns={[
          { key: "name", title: "品类/关键部件" },
          { key: "cr3", title: "前三大来源国占比(CR3)", align: "right" },
        ]}
        tableRows={items.map((i) => ({ name: i.name, cr3: `${i.val.toFixed(1)}%` }))}
        exportName={`indicator-${meta.seq}-benchmark`}
        source={meta.source}
        note="按中国海关 8 位海关税号口径统计"
      />
    );
  }

  if (meta.level1.includes("知识产权与标准")) {
    return (
      <StatistaFigure
        title="行业标准（YY / YY/T）构成我国医疗器械技术标准体系主体"
        subtitle="截至 2026 年 9 月 · 现行有效医疗器械国家标准与行业标准层级构成（单位：项）"
        ariaLabel="现行有效医疗器械国家标准与行业标准数量横向条形图"
        height={232}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: IP_STANDARDS_PREVIEW.map((d) => d.label),
            values: IP_STANDARDS_PREVIEW.map((d) => d.value),
            labels: IP_STANDARDS_PREVIEW.map((d) => `${d.value.toLocaleString("zh-CN")} 项（${d.share}）`),
            highlightTopN: 2,
            rightPadding: 112,
          })
        }
        tableColumns={[
          { key: "label", title: "标准层级与性质" },
          { key: "value", title: "现行有效数(项)", align: "right" },
          { key: "share", title: "占比", align: "right" },
        ]}
        tableRows={IP_STANDARDS_PREVIEW.map((d) => ({ label: d.label, value: formatNumber(d.value), share: d.share }))}
        exportName={`indicator-${meta.seq}-standards`}
        source="国家药监局医疗器械标准管理中心 · 国家标准委"
        note="强制性标准（GB / YY）合计占比 27.3%，覆盖医用电气安全与高风险植入物基本要求"
      />
    );
  }

  if (meta.level1.includes("政策与监管")) {
    return (
      <StatistaFigure
        title="设备更新改造与创新审评准入占近期产业支持政策近五成"
        subtitle="截至 2026 年 9 月 · 418 份国家级及重点省市医疗器械政策主题分布（单位：份）"
        ariaLabel="医疗器械政策主题分布横向条形图"
        height={244}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: POLICY_TOPIC_DISTRIBUTION.map((d) => d.topic),
            values: POLICY_TOPIC_DISTRIBUTION.map((d) => d.count),
            labels: POLICY_TOPIC_DISTRIBUTION.map((d) => d.barLabel),
            highlightTopN: 2,
            rightPadding: 108,
          })
        }
        tableColumns={[
          { key: "topic", title: "政策方向" },
          { key: "count", title: "政策条款数(份)", align: "right" },
          { key: "share", title: "占比", align: "right" },
        ]}
        tableRows={POLICY_TOPIC_DISTRIBUTION.map((d) => ({ topic: d.topic, count: d.count, share: d.share }))}
        exportName={`indicator-${meta.seq}-policy`}
        source={meta.source}
        note="完整发文字号与审查指导原则见产业政策库与注册与准入库"
      />
    );
  }

  if (meta.level1.includes("企业与机构")) {
    const top8 = PROVINCIAL_CONCENTRATION.slice(0, 8);
    return (
      <StatistaFigure
        title="粤苏浙鲁川等制造大省集聚全国主要医疗器械生产法人主体"
        subtitle="截至 2026 年 9 月末 · 重点省市二三类医疗器械生产企业与上市龙头分布（单位：家）"
        ariaLabel="重点省市医疗器械生产企业数量横向条形图"
        height={252}
        option={(t) =>
          statistaHorizontalBarOption(t, {
            categories: top8.map((r) => r.province),
            values: top8.map((r) => r.manufacturers),
            labels: top8.map((r) => `${r.manufacturers.toLocaleString("zh-CN")} 家（上市 ${r.listedFirms}）`),
            highlightTopN: 4,
            rightPadding: 120,
          })
        }
        tableColumns={[
          { key: "province", title: "省市" },
          { key: "manufacturers", title: "生产企业(家)", align: "right" },
          { key: "champions", title: "单项冠军", align: "right" },
          { key: "listedFirms", title: "上市企业", align: "right" },
        ]}
        tableRows={top8.map((r) => ({
          province: r.province,
          manufacturers: formatNumber(r.manufacturers),
          champions: r.champions,
          listedFirms: r.listedFirms,
        }))}
        exportName={`indicator-${meta.seq}-enterprises`}
        source={meta.source}
        note="按统一社会信用代码法人去重统计"
      />
    );
  }

  return (
    <StatistaFigure
      title="无源植介入与体外诊断领跑境内有效第三类医疗器械注册规模"
      subtitle="截至 2026 年 9 月末 · 六大重点领域有效三类医疗器械注册证存量（单位：件）"
      ariaLabel="六大重点领域有效三类注册证分布横向条形图"
      height={244}
      option={(t) =>
        statistaHorizontalBarOption(t, {
          categories: TRACK_DISTRIBUTION.map((d) => d.track),
          values: TRACK_DISTRIBUTION.map((d) => d.domesticValid + d.importedValid),
          labels: TRACK_DISTRIBUTION.map(
            (d) => `${(d.domesticValid + d.importedValid).toLocaleString("zh-CN")} 件（${d.sharePct}）`,
          ),
          highlightTopN: 2,
          rightPadding: 112,
        })
      }
      tableColumns={[
        { key: "track", title: "重点领域" },
        { key: "domestic", title: "国产有效证(件)", align: "right" },
        { key: "imported", title: "进口有效证(件)", align: "right" },
        { key: "sharePct", title: "合计占比", align: "right" },
      ]}
      tableRows={TRACK_DISTRIBUTION.map((d) => ({
        track: d.track,
        domestic: formatNumber(d.domesticValid),
        imported: formatNumber(d.importedValid),
        sharePct: d.sharePct,
      }))}
      exportName={`indicator-${meta.seq}-tracks`}
      source={meta.source}
      note="单张注册证与 UDI 最小销售单元规格型号分表核算"
    />
  );
}

function SectionHead({ title }: { title: string }) {
  return <h2 className="title-sub border-b border-border-strong pb-2 text-brand-navy">{title}</h2>;
}

function LedgerRow({ term, value }: { term: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-12 sm:gap-4">
      <dt className="label text-ink-muted sm:col-span-3">{term}</dt>
      <dd className="body text-ink sm:col-span-9">{value}</dd>
    </div>
  );
}
