import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { parseAsString, useQueryState } from "nuqs";
import { IconRotate, IconSearch } from "@tabler/icons-react";
import {
  STATISTIC_OUTPUT_FORM_LABEL,
  type StatisticListItem,
  type StatisticOutputForm,
} from "@mdes/shared";
import { EmptyState } from "@/components/itei";
import { StatisticVersionPicker } from "@/components/layout/statistic-version-picker";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { LEVEL1_SECTIONS, SYSTEM_INDICATORS } from "@/content/system-v3";
import { useStatisticDetail, useStatisticsList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";
import { StatisticHoverPreviewCard } from "./hover-preview-card";

const FORM_OPTIONS: readonly { value: "" | StatisticOutputForm; label: string }[] = [
  { value: "", label: "全部" },
  { value: "briefing", label: STATISTIC_OUTPUT_FORM_LABEL.briefing },
  { value: "chart", label: STATISTIC_OUTPUT_FORM_LABEL.chart },
  { value: "matrix_table", label: STATISTIC_OUTPUT_FORM_LABEL.matrix_table },
  { value: "product_gallery", label: STATISTIC_OUTPUT_FORM_LABEL.product_gallery },
  { value: "specification", label: STATISTIC_OUTPUT_FORM_LABEL.specification },
  { value: "enterprise_pool", label: STATISTIC_OUTPUT_FORM_LABEL.enterprise_pool },
];

const V3_INDICATOR_BY_SEQ = new Map(SYSTEM_INDICATORS.map((ind) => [ind.seq, ind]));

const SHORT_DOMAIN_MAP: Readonly<Record<string, string>> = {
  审评注册与上市准入: "注册准入",
  产品: "产品",
  企业与机构: "企业机构",
  政策与监管: "政策监管",
  知识产权与标准: "知产标准",
  市场与流通: "市场流通",
};

function formatKpiLine(value: string, unit: string): string {
  const cleanVal = value.replace(/,/g, "");
  if (!unit) return cleanVal;
  if (unit === "%") return cleanVal.endsWith("%") ? cleanVal : `${cleanVal}%`;
  return `${cleanVal} ${unit}`;
}

function formatShortClusterLabel(level1Name: string): string {
  const stripped = level1Name.replace(/^[一二三四五六]、/, "");
  return SHORT_DOMAIN_MAP[stripped] ?? stripped;
}

function formatCompactDomainLink(v3Seqs: readonly string[]): { text: string; href: string } | null {
  const first = v3Seqs
    .map((seq) => V3_INDICATOR_BY_SEQ.get(seq))
    .find((ind): ind is NonNullable<typeof ind> => Boolean(ind));
  if (!first) return null;
  return {
    text: formatShortClusterLabel(first.level1),
    href: `/system/${first.seq}`,
  };
}

function StatisticDirectoryRow({
  item,
  selectedVersion,
  isPreviewing,
  onSelectVersion,
  onHoverStart,
  onHoverLeave,
  onCloseHover,
}: {
  item: StatisticListItem;
  selectedVersion?: string;
  isPreviewing: boolean;
  onSelectVersion: (statisticId: string, version: string, isLatest: boolean) => void;
  onHoverStart: (item: StatisticListItem, anchor: HTMLElement, version: string | undefined, immediate?: boolean) => void;
  onHoverLeave: () => void;
  onCloseHover: () => void;
}) {
  const isHistoricalSelected = Boolean(selectedVersion && selectedVersion !== item.latest_version);
  const selectedDetailQuery = useStatisticDetail(
    item.statistic_id,
    isHistoricalSelected ? selectedVersion : undefined,
    isHistoricalSelected,
  );
  const detailData = selectedDetailQuery.data;
  const matchedHistoricalStat =
    isHistoricalSelected && detailData && detailData.statistic.version === selectedVersion
      ? detailData.statistic
      : undefined;
  const historicalKpiLoading =
    isHistoricalSelected &&
    (selectedDetailQuery.isPending || (selectedDetailQuery.isFetching && !matchedHistoricalStat));
  const historicalKpiUnavailable =
    isHistoricalSelected && !historicalKpiLoading && !matchedHistoricalStat;
  const activeVersion = selectedVersion ?? item.version;
  const baseHref = `/statistics/${encodeURIComponent(item.statistic_id)}`;
  const detailHref = isHistoricalSelected
    ? `${baseHref}?v=${encodeURIComponent(selectedVersion!)}`
    : baseHref;
  const itemForm = item.output_form ?? "chart";
  const formLabel = STATISTIC_OUTPUT_FORM_LABEL[itemForm] ?? "统计图表";
  const kpiLine = isHistoricalSelected
    ? matchedHistoricalStat
      ? formatKpiLine(
          matchedHistoricalStat.summary_kpi.headline_value,
          matchedHistoricalStat.summary_kpi.unit,
        )
      : null
    : formatKpiLine(item.summary_kpi.headline_value, item.summary_kpi.unit);
  const domainLink = formatCompactDomainLink(item.v3_seqs);
  const rowVersions =
    item.versions && item.versions.length > 0
      ? item.versions
      : [
          {
            version: item.version,
            content_hash: item.content_hash,
            published_at: item.published_at,
          },
        ];

  return (
    <tr
      data-testid={`stat-row-${item.statistic_id}`}
      className={cn(
        "transition-colors duration-150 hover:bg-info-bg",
        isPreviewing && "bg-info-bg",
      )}
    >
      <td className="px-3 py-3.5 align-middle">
        <Link
          to={detailHref}
          target="_blank"
          rel="noopener noreferrer"
          onMouseEnter={(e) => onHoverStart(item, e.currentTarget, isHistoricalSelected ? selectedVersion : undefined)}
          onMouseLeave={onHoverLeave}
          onFocus={(e) => onHoverStart(item, e.currentTarget, isHistoricalSelected ? selectedVersion : undefined, true)}
          onBlur={onHoverLeave}
          onClick={onCloseHover}
          className="inline-block body font-semibold text-ink transition-colors hover:text-brand-navy hover:underline focus-ring"
        >
          {item.title}
        </Link>
      </td>

      <td className="px-3 py-3.5 align-middle body-sm text-ink-muted whitespace-nowrap">
        {formLabel}
      </td>

      <td className="px-3 py-3.5 text-right align-middle body-sm font-bold text-brand-navy tabular-nums whitespace-nowrap">
        {historicalKpiLoading ? (
          <div className="flex items-center justify-end" role="status" aria-label="加载中">
            <Skeleton className="ml-auto h-4 w-16 rounded-sm" />
            <span className="sr-only">加载中…</span>
          </div>
        ) : historicalKpiUnavailable ? (
          <span className="font-normal text-ink-muted">数据暂不可用</span>
        ) : (
          kpiLine
        )}
      </td>

      <td className="px-3 py-3.5 align-middle body-sm whitespace-nowrap">
        {domainLink ? (
          <Link
            to={domainLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link hover:underline focus-ring"
          >
            {domainLink.text}
          </Link>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </td>

      <td className="px-3 py-3.5 text-right align-middle whitespace-nowrap">
        <StatisticVersionPicker
          versions={rowVersions}
          currentVersion={activeVersion}
          latestVersion={item.latest_version}
          labelPrefix={item.title}
          variant="inline"
          onSelectVersion={(ver, isLatest) => {
            onCloseHover();
            onSelectVersion(item.statistic_id, ver, isLatest);
          }}
        />
      </td>
    </tr>
  );
}

export default function StatisticsIndexPage() {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [form, setForm] = useQueryState("form", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [cluster, setCluster] = useQueryState("cluster", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [v3Seq, setV3Seq] = useQueryState("v3_seq", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [topic, setTopic] = useQueryState("topic", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [entity, setEntity] = useQueryState("entity", parseAsString.withDefault("").withOptions({ scroll: false }));

  // 中文输入法合成保护
  const [inputText, setInputText] = useState(q);
  const composingRef = useRef(false);

  useEffect(() => {
    if (!composingRef.current) {
      setInputText(q);
    }
  }, [q]);

  const activeForm = (FORM_OPTIONS.some((o) => o.value === form) ? form : "") as "" | StatisticOutputForm;

  const queryParams = useMemo(
    () => ({
      q: q.trim() || undefined,
      form: activeForm || undefined,
      cluster: cluster || undefined,
      v3_seq: v3Seq || undefined,
      topic: topic || undefined,
      entity: entity || undefined,
      limit: 50,
    }),
    [q, activeForm, cluster, v3Seq, topic, entity],
  );

  const listQuery = useStatisticsList(queryParams);
  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const hasFilters = Boolean(q || activeForm || cluster || v3Seq || topic || entity);

  // 各行原地选中的版本号（切换版本仅刷新本行主要数据与悬停预览，绝不跳离本页）
  const [selectedVersions, setSelectedVersions] = useState<Record<string, string>>({});

  const handleRowSelectVersion = useCallback((statisticId: string, version: string, isLatest: boolean) => {
    setSelectedVersions((prev) => {
      if (isLatest) {
        if (!(statisticId in prev)) return prev;
        const next = { ...prev };
        delete next[statisticId];
        return next;
      }
      return { ...prev, [statisticId]: version };
    });
  }, []);

  // 行业标准 HoverCard 驻留交互（120ms 防误触开启 + 350ms 移出宽限 + 移入浮窗持续驻留 + Esc/滚动即关）
  const [hovered, setHovered] = useState<{
    item: StatisticListItem;
    version?: string;
    left: number;
    top: number;
  } | null>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hoveredDetailQuery = useStatisticDetail(
    hovered?.item.statistic_id ?? "",
    hovered?.version,
    Boolean(hovered?.item.statistic_id),
  );

  const cancelHoverTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeHoverNow = useCallback(() => {
    cancelHoverTimers();
    setHovered(null);
  }, [cancelHoverTimers]);

  const cancelCloseHover = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleCloseHover = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setHovered(null);
    }, 350);
  }, []);

  const scheduleHover = useCallback(
    (item: StatisticListItem, anchor: HTMLElement, version?: string, immediate = false) => {
      cancelHoverTimers();
      const computeAndShow = () => {
        if (typeof window === "undefined") return;
        const rect = anchor.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const estW = Math.min(512, vw - 32);
        const estH = 380;
        let left = Math.min(rect.right + 12, vw - estW - 16);
        if (left < rect.left + 120 && vw > estW + 40) {
          left = Math.max(16, vw - estW - 24);
        }
        let top = rect.top - 16;
        if (top + estH > vh - 16) {
          top = Math.max(64, vh - estH - 16);
        }
        if (top < 64) top = 64;
        setHovered({ item, version, left: Math.round(left), top: Math.round(top) });
      };
      if (immediate) {
        computeAndShow();
      } else {
        openTimerRef.current = setTimeout(() => {
          openTimerRef.current = null;
          computeAndShow();
        }, 120);
      }
    },
    [cancelHoverTimers],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => closeHoverNow();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeHoverNow();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
      cancelHoverTimers();
    };
  }, [cancelHoverTimers, closeHoverNow]);

  function resetAll() {
    setInputText("");
    void setQ(null);
    void setForm(null);
    void setCluster(null);
    void setV3Seq(null);
    void setTopic(null);
    void setEntity(null);
  }

  return (
    <div className="bg-surface">
      {/* 白底单行刊头：对齐 /trade 与 /regulation/registrations 极简政务范式 */}
      <section className="bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h1 className="title-page-compact text-ink">统计成果库</h1>
            <p className="body text-ink-muted md:border-l md:border-border-strong md:pl-3.5">
              基于监测指标定期生成的运行简报、统计图表、技术规格与企业名录
            </p>
          </div>
        </div>
      </section>

      {/* 浅灰单行筛选带：类型切换 + 检索 + 领域 */}
      <section aria-label="成果筛选" className="border-t border-border bg-surface-sunken">
        <div className="mx-auto w-full max-w-content px-4 py-3.5 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按成果类型筛选">
              {FORM_OPTIONS.map((opt) => {
                const active = activeForm === opt.value;
                return (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void setForm(opt.value || null)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm font-semibold transition-colors duration-150 focus-ring",
                      active
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <span className="sr-only">搜索成果名称、税号或企业</span>
                <IconSearch
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-muted"
                />
                <input
                  type="search"
                  value={inputText}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    composingRef.current = false;
                    const val = e.currentTarget.value;
                    setInputText(val);
                    void setQ(val || null);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInputText(val);
                    if (!composingRef.current) {
                      void setQ(val || null);
                    }
                  }}
                  placeholder="检索成果名称、税号或企业…"
                  className={cn(controlClass, "h-8 w-56 rounded-sm pl-8 body-sm")}
                />
              </label>

              <label>
                <span className="sr-only">按业务领域筛选</span>
                <select
                  value={cluster}
                  onChange={(e) => void setCluster(e.target.value || null)}
                  className={cn(controlClass, "h-8 rounded-sm body-sm")}
                >
                  <option value="">全部领域</option>
                  {LEVEL1_SECTIONS.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {formatShortClusterLabel(sec.name)}
                    </option>
                  ))}
                </select>
              </label>

              {hasFilters && (
                <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 rounded-sm">
                  <IconRotate size={14} aria-hidden="true" />
                  重置
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 白底通栏：成果库平实定位与六类成果说明 + 政务公报三线目录表 */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-6 md:px-8">
          <div className="grid gap-2 border-b border-border pb-4 body-sm leading-6 text-ink-muted">
            <p>
              统计成果库依托平台监测指标数据，结合产业监测、监管研判与政策研究等实际需要定期加工编制。各项成果坚持口径统一、来源可溯、定期更新，以图文并茂的形式持续反映我国医疗器械产业的贸易运行、注册准入、重点装备与企业主体动态，为决策研判提供直观的数据支撑。
            </p>
            <p>
              目前涵盖六类成果：
              <strong className="font-semibold text-ink">监测简报</strong>
              按月滚动汇总海关进出口规模与品类结构，图文简明呈现当期运行态势；
              <strong className="font-semibold text-ink">统计图表</strong>
              以交互式趋势、对比与集中度图卡直观刻画医疗器械外贸与研发的长期演变；
              <strong className="font-semibold text-ink">统计报表</strong>
              围绕审批通道、技术领域与属地分布形成规范三线表，便于多维交叉核对；
              <strong className="font-semibold text-ink">产品图鉴</strong>
              汇集三通道重点获批装备的官方实拍影像与注册信息，让统计数据落到具体产品；
              <strong className="font-semibold text-ink">技术规格</strong>
              逐项对照高端代表型号的核心参数、唯一标识与强制标准，辅助装备能力评估；
              <strong className="font-semibold text-ink">企业名录</strong>
              持续维护全球百强及中国上市医疗器械企业清单，完整呈现产业主体梯队与区域格局。
            </p>
          </div>

          {listQuery.isLoading ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink-muted">
              正在加载统计成果目录…
            </div>
          ) : listQuery.isError ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink">
              成果目录加载失败：{listQuery.error.message}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="未找到匹配的统计成果"
              description="请尝试放宽关键词或切换成果类型与业务领域筛选条件。"
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 rounded-sm">
                    清空筛选
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full border-collapse border-t-2 border-t-brand-navy border-b border-border-strong body-sm">
                <caption className="sr-only">医疗器械统计成果目录（共 {total} 项）</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-sunken caption font-bold text-brand-navy">
                    <th scope="col" className="px-3 py-2.5 text-left">
                      成果名称
                    </th>
                    <th scope="col" className="w-24 px-3 py-2.5 text-left whitespace-nowrap">
                      成果类型
                    </th>
                    <th scope="col" className="w-40 px-3 py-2.5 text-right whitespace-nowrap">
                      主要数据
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5 text-left whitespace-nowrap">
                      所属领域
                    </th>
                    <th scope="col" className="w-36 px-3 py-2.5 text-right whitespace-nowrap">
                      发布版本
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => (
                    <StatisticDirectoryRow
                      key={item.statistic_id}
                      item={item}
                      selectedVersion={selectedVersions[item.statistic_id]}
                      isPreviewing={hovered?.item.statistic_id === item.statistic_id}
                      onSelectVersion={handleRowSelectVersion}
                      onHoverStart={scheduleHover}
                      onHoverLeave={scheduleCloseHover}
                      onCloseHover={closeHoverNow}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 悬停实景可视化预览浮窗（支持移入驻留、新窗口跳转与右上角关闭） */}
      {hovered && (
        <StatisticHoverPreviewCard
          item={hovered.item}
          liveStat={hoveredDetailQuery.data?.statistic}
          detailHref={
            hovered.version
              ? `/statistics/${encodeURIComponent(hovered.item.statistic_id)}?v=${encodeURIComponent(hovered.version)}`
              : `/statistics/${encodeURIComponent(hovered.item.statistic_id)}`
          }
          position={{ left: hovered.left, top: hovered.top }}
          onMouseEnter={cancelCloseHover}
          onMouseLeave={scheduleCloseHover}
          onClose={closeHoverNow}
        />
      )}
    </div>
  );
}
