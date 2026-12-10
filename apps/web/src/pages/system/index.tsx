import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { matchesQuery } from "@mdes/shared";
import { DataTable, TextLink, type DataTableColumn } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import {
  DATA_FORM_LABEL,
  LEVEL1_SECTIONS,
  SYSTEM_INDICATORS,
  SYSTEM_TOTAL,
  type DataForm,
  type IndicatorPhase,
  type SystemIndicator,
} from "@/content/system-v3";
import { cn } from "@/lib/utils";

const FORM_FILTERS: readonly { key: DataForm; label: string }[] = [
  { key: "stat", label: "含数值统计" },
  { key: "detail", label: "含对象明细" },
  { key: "text", label: "含结构化文本" },
];

const PHASE_LABEL: Record<IndicatorPhase, string> = {
  phase1: "已上线",
  partial: "重点覆盖",
  later: "规划拓展",
};

function stripLevel1Prefix(name: string) {
  return name.replace(/^[一二三四五六七八九十]+、/, "");
}

function stripLevel2Prefix(name: string) {
  return name.replace(/^（[一二三四五六七八九十]+）/, "");
}

export default function SystemPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const rawQuery = params.get("q")?.trim() ?? "";
  const q = rawQuery.toLowerCase();
  const l1Target = params.get("l1") ?? "";

  const [onlineOnly, setOnlineOnly] = useState(false);
  const [selectedForms, setSelectedForms] = useState<DataForm[]>([]);
  const [activeId, setActiveId] = useState<string>(LEVEL1_SECTIONS[0]?.id ?? "l1-reg");

  const filtered = useMemo(() => {
    return SYSTEM_INDICATORS.filter((row) => {
      if (onlineOnly && !row.phase1) return false;
      if (selectedForms.length > 0 && !selectedForms.every((f) => row.dataForms.includes(f))) {
        return false;
      }
      if (!q) return true;
      return matchesQuery(
        `${row.seq} ${row.name} ${row.source} ${row.frequency} ${row.level1} ${row.level2} ${row.recordWhat} ${row.canAnswer.join(" ")} ${row.v12Codes.join(" ")}`,
        q,
      );
    });
  }, [q, onlineOnly, selectedForms]);

  const byLevel1 = useMemo(
    () =>
      LEVEL1_SECTIONS.map((s) => ({
        ...s,
        items: filtered.filter((i) => i.level1 === s.name),
      })).filter((s) => s.items.length > 0),
    [filtered],
  );

  const countByLevel1 = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of LEVEL1_SECTIONS) {
      map.set(s.id, filtered.filter((i) => i.level1 === s.name).length);
    }
    return map;
  }, [filtered]);

  const currentActiveId = byLevel1.some((s) => s.id === activeId) ? activeId : (byLevel1[0]?.id ?? "");

  useEffect(() => {
    if (!l1Target) return;
    const el = document.getElementById(l1Target);
    if (el) {
      setActiveId(l1Target);
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [l1Target]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || byLevel1.length === 0) return;

    const elements = byLevel1
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const visibleIds = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id);
          } else {
            visibleIds.delete(entry.target.id);
          }
        }
        const firstVisible = byLevel1.find((s) => visibleIds.has(s.id));
        if (firstVisible) {
          setActiveId(firstVisible.id);
        }
      },
      { rootMargin: "-88px 0px -62% 0px", threshold: 0 },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [byLevel1]);

  function toggleFormFilter(form: DataForm) {
    setSelectedForms((prev) => (prev.includes(form) ? prev.filter((f) => f !== form) : [...prev, form]));
  }

  function resetAllFilters() {
    setOnlineOnly(false);
    setSelectedForms([]);
    if (rawQuery) {
      navigate("/system");
    }
  }

  const hasActiveFilter = Boolean(rawQuery) || onlineOnly || selectedForms.length > 0;

  const columns: DataTableColumn<SystemIndicator>[] = useMemo(
    () => [
      { key: "seq", title: "序号", type: "code", colClassName: "w-14" },
      {
        key: "level2",
        title: "二级分类",
        colClassName: "w-34",
        value: (r) => stripLevel2Prefix(r.level2),
        cell: (r) => <span className="body-sm whitespace-nowrap text-ink">{stripLevel2Prefix(r.level2)}</span>,
      },
      {
        key: "name",
        title: "三级指标",
        primary: true,
        cell: (r) => (
          <div className="grid gap-0.5">
            <TextLink to={`/system/${r.seq}`}>{r.name}</TextLink>
            <span className="caption font-normal text-ink-muted">来源：{r.source}</span>
          </div>
        ),
      },
      {
        key: "dataForms",
        title: "数据形态",
        colClassName: "w-28",
        value: (r) => r.dataForms.map((f) => DATA_FORM_LABEL[f]).join("·"),
        cell: (r) => (
          <span className="caption whitespace-nowrap text-ink-muted">
            {r.dataForms.map((f) => DATA_FORM_LABEL[f]).join("·")}
            {r.parsingMark ? ` ${r.parsingMark}` : ""}
          </span>
        ),
      },
      {
        key: "unit",
        title: "计量单位",
        colClassName: "w-22",
        cell: (r) => <span className="body-sm whitespace-nowrap text-ink">{r.unit}</span>,
      },
      {
        key: "frequency",
        title: "频度",
        colClassName: "w-14",
        cell: (r) => <span className="body-sm whitespace-nowrap text-ink-muted">{r.frequency}</span>,
      },
      {
        key: "phase",
        title: "覆盖状态",
        type: "status",
        colClassName: "w-26",
        value: (r) => r.phase,
        cell: (r) => (
          <span
            className={cn(
              "caption whitespace-nowrap",
              r.phase === "phase1" ? "font-semibold text-brand-navy" : "text-ink-muted",
            )}
          >
            {PHASE_LABEL[r.phase]}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="指标目录"
        link={{ label: "全部统计成果 →", to: "/statistics" }}
      />

      {hasActiveFilter && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 body-sm text-ink-muted"
        >
          <p>
            {rawQuery ? `检索「${rawQuery}」 · ` : ""}当前显示{" "}
            <span className="font-semibold tabular-nums text-ink">{filtered.length}</span> / {SYSTEM_TOTAL} 项三级指标
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="cursor-pointer body-sm text-link hover:underline focus-ring"
          >
            重置筛选条件
          </button>
        </div>
      )}

      <div className="flex flex-col gap-8 lg:flex-row lg:gap-10">
        <nav
          aria-label="一级领域目录"
          className="shrink-0 lg:sticky lg:top-20 lg:w-56 lg:self-start lg:border-r lg:border-border lg:pr-6"
        >
          <ul className="divide-y divide-border border-b border-border pb-3">
            {LEVEL1_SECTIONS.map((s) => {
              const count = countByLevel1.get(s.id) ?? 0;
              const isActive = currentActiveId === s.id && count > 0;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={count === 0}
                    onClick={() => {
                      setActiveId(s.id);
                      document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 py-2.5 pr-2 pl-3 text-left body-sm transition-colors focus-ring",
                      count === 0
                        ? "cursor-not-allowed border-l-2 border-transparent text-ink-disabled"
                        : isActive
                          ? "cursor-pointer border-l-2 border-brand-navy bg-info-bg font-semibold text-brand-navy"
                          : "cursor-pointer border-l-2 border-transparent text-ink hover:text-brand-navy",
                    )}
                  >
                    <span className="min-w-0">{stripLevel1Prefix(s.name)}</span>
                    <span className="shrink-0 caption tabular-nums text-ink-muted">{count}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <fieldset className="grid gap-2 pt-4">
            <legend className="mb-1 caption font-semibold text-ink-muted">目录筛选</legend>
            <div>
              <label htmlFor="system-local-filter" className="sr-only">
                筛选本目录指标
              </label>
              <input
                id="system-local-filter"
                type="search"
                value={params.get("q") ?? ""}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  if (e.target.value.trim()) next.set("q", e.target.value);
                  else next.delete("q");
                  setParams(next, { replace: true });
                }}
                placeholder="筛选本目录指标…"
                className="mb-1 h-8 w-full rounded-sm border border-border-strong bg-surface px-2.5 body-sm text-ink outline-none focus:border-brand-navy"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 body-sm text-ink">
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => setOnlineOnly(e.target.checked)}
                className="size-4 accent-brand-navy"
              />
              仅看已上线指标
            </label>
            {FORM_FILTERS.map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center gap-2 body-sm text-ink">
                <input
                  type="checkbox"
                  checked={selectedForms.includes(item.key)}
                  onChange={() => toggleFormFilter(item.key)}
                  className="size-4 accent-brand-navy"
                />
                {item.label}
              </label>
            ))}
          </fieldset>
        </nav>

        <div className="grid min-w-0 flex-1 gap-10">
          {byLevel1.length === 0 ? (
            <div className="grid gap-2 border-y border-border py-8">
              <p className="body text-ink">没有符合当前筛选条件的三级指标。</p>
              <p className="body-sm text-ink-muted">
                可放宽左侧筛选条件，或{" "}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="cursor-pointer body-sm text-link hover:underline focus-ring"
                >
                  重置全部筛选条件
                </button>
                。
              </p>
            </div>
          ) : (
            byLevel1.map((section) => {
              const titleText = stripLevel1Prefix(section.name);
              return (
                <section key={section.id} id={section.id} className="grid scroll-mt-24 gap-3">
                  <div className="grid gap-1 border-b-2 border-brand-navy pb-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="title-section text-brand-navy">{titleText}</h2>
                      <TextLink to={section.subpageHref} className="body-sm">
                        {section.subpageLabel} →
                      </TextLink>
                    </div>
                    <p className="body-sm text-ink-muted">{section.summary}</p>
                  </div>

                  <DataTable
                    caption={`${titleText}三级指标目录`}
                    columns={columns}
                    data={section.items}
                    getRowId={(r) => r.seq}
                    fixedLayout
                    dense
                  />
                </section>
              );
            })
          )}

          <p className="border-t border-border pt-3 caption text-ink-muted">
            编排说明：指标序号（01–38）沿用 V2.0 标准编码，历史精简合并条目保留原位编号以维持跨期文献与报告引用稳定。
          </p>
        </div>
      </div>
    </div>
  );
}
