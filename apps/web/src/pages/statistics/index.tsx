import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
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

export default function StatisticsIndexPage() {
  const navigate = useNavigate();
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

  // 行业标准 HoverCard 驻留交互（120ms 防误触开启 + 350ms 移出宽限 + 移入浮窗持续驻留 + Esc/滚动即关）
  const [hovered, setHovered] = useState<{ item: StatisticListItem; left: number; top: number } | null>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hoveredDetailQuery = useStatisticDetail(
    hovered?.item.statistic_id ?? "",
    undefined,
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
    (item: StatisticListItem, anchor: HTMLElement, immediate = false) => {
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
        setHovered({ item, left: Math.round(left), top: Math.round(top) });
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3.5 gap-y-1">
              <h1 className="title-page-compact text-ink">统计成果库</h1>
              <p className="body text-ink-muted md:border-l md:border-border-strong md:pl-3.5">
                基于监测指标定期生成的运行简报、统计图表、技术规格与企业名录
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-5 body-sm">
              <Link to="/reports" className="font-semibold text-link hover:underline focus-ring">
                深度报告
              </Link>
              <Link to="/system" className="font-semibold text-link hover:underline focus-ring">
                指标口径
              </Link>
            </div>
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

      {/* 白底通栏：政务公报三线目录表（鼠标悬停名称弹出实景可视化预览） */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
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
                  {items.map((item) => {
                    const detailHref = `/statistics/${encodeURIComponent(item.statistic_id)}`;
                    const itemForm = item.output_form ?? "chart";
                    const formLabel = STATISTIC_OUTPUT_FORM_LABEL[itemForm] ?? "统计图表";
                    const kpiLine = formatKpiLine(item.summary_kpi.headline_value, item.summary_kpi.unit);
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
                    const isPreviewing = hovered?.item.statistic_id === item.statistic_id;

                    return (
                      <tr
                        key={item.statistic_id}
                        data-testid={`stat-row-${item.statistic_id}`}
                        className={cn(
                          "transition-colors duration-150 hover:bg-info-bg",
                          isPreviewing && "bg-info-bg",
                        )}
                      >
                        <td className="px-3 py-3.5 align-middle">
                          <Link
                            to={detailHref}
                            onMouseEnter={(e) => scheduleHover(item, e.currentTarget)}
                            onMouseLeave={scheduleCloseHover}
                            onFocus={(e) => scheduleHover(item, e.currentTarget, true)}
                            onBlur={scheduleCloseHover}
                            onClick={closeHoverNow}
                            className="inline-block body font-semibold text-ink transition-colors hover:text-brand-navy hover:underline focus-ring"
                          >
                            {item.title}
                          </Link>
                        </td>

                        <td className="px-3 py-3.5 align-middle body-sm text-ink-muted whitespace-nowrap">
                          {formLabel}
                        </td>

                        <td className="px-3 py-3.5 text-right align-middle body-sm font-bold text-brand-navy tabular-nums whitespace-nowrap">
                          {kpiLine}
                        </td>

                        <td className="px-3 py-3.5 align-middle body-sm whitespace-nowrap">
                          {domainLink ? (
                            <Link to={domainLink.href} className="text-link hover:underline focus-ring">
                              {domainLink.text}
                            </Link>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-right align-middle whitespace-nowrap">
                          <StatisticVersionPicker
                            versions={rowVersions}
                            currentVersion={item.version}
                            latestVersion={item.latest_version}
                            labelPrefix={item.title}
                            variant="inline"
                            onSelectVersion={(ver, isLatest) => {
                              closeHoverNow();
                              navigate(
                                isLatest ? detailHref : `${detailHref}?v=${encodeURIComponent(ver)}`,
                              );
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 悬停实景可视化预览浮窗（支持移入驻留、点击跳转与右上角关闭） */}
      {hovered && (
        <StatisticHoverPreviewCard
          item={hovered.item}
          liveStat={hoveredDetailQuery.data?.statistic}
          detailHref={`/statistics/${encodeURIComponent(hovered.item.statistic_id)}`}
          position={{ left: hovered.left, top: hovered.top }}
          onMouseEnter={cancelCloseHover}
          onMouseLeave={scheduleCloseHover}
          onClose={closeHoverNow}
        />
      )}
    </div>
  );
}
