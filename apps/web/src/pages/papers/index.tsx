import { useId, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { IconFilterOff, IconSearch } from "@tabler/icons-react";
import { EmptyState, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const YEAR_OPTIONS = [
  { value: "", label: "全部年份" },
  { value: "2026", label: "2026 年" },
  { value: "2025", label: "2025 年" },
  { value: "2024", label: "2024 年" },
  { value: "2023", label: "2023 年" },
] as const;

/**
 * 知识产权 · 论文目录页（/papers，对应指标 36「医疗器械研究论文」）：
 * - 遵守零虚构纪律：当前未完成经逐篇核验 DOI 的论文库入库前，如实展示标准目录骨架与诚实空态；
 * - 严格沿用第一至四阶段 PageHead + L1（h-8）单行筛选条 + 三合一中文 IME 防闪空护栏。
 */
export default function PapersQueryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const qInputId = useId();
  const yearSelectId = useId();

  const urlQ = searchParams.get("q") ?? "";
  const urlYear = searchParams.get("year") ?? "";

  const [localQ, setLocalQ] = useState(urlQ);
  const isComposingRef = useRef(false);

  function updateParam(key: "q" | "year", value: string) {
    const next = new URLSearchParams(searchParams);
    const clean = value.trim();
    if (!clean) next.delete(key);
    else next.set(key, clean);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  function resetFilters() {
    setLocalQ("");
    setSearchParams(new URLSearchParams(), { replace: true, preventScrollReset: true });
  }

  const hasFilters = Boolean(urlQ.trim() || urlYear);

  return (
    <div className="w-full">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8 md:py-7">
          <PageHead title="论文" link={{ label: "指标口径（36） →", to: "/system/36" }} />

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex h-8 min-w-0 flex-1 items-center rounded-sm border border-border-strong bg-surface px-2.5 focus-within:border-brand-navy sm:max-w-md">
              <IconSearch size={15} aria-hidden="true" className="shrink-0 text-ink-muted" />
              <label htmlFor={qInputId} className="sr-only">
                检索论文题名、作者或 DOI
              </label>
              <input
                id={qInputId}
                type="search"
                value={localQ}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  const val = e.currentTarget.value;
                  setLocalQ(val);
                  updateParam("q", val);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setLocalQ(val);
                  const composing =
                    isComposingRef.current ||
                    Boolean(e.nativeEvent && "isComposing" in e.nativeEvent && (e.nativeEvent as InputEvent).isComposing);
                  if (!composing) updateParam("q", val);
                }}
                onKeyDown={(e) => {
                  if (isComposingRef.current || e.nativeEvent?.isComposing || e.keyCode === 229) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    updateParam("q", localQ);
                  }
                }}
                placeholder="输入论文题名、作者机构或 DOI"
                className="h-full min-w-0 flex-1 bg-transparent px-2 body-sm text-ink outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor={yearSelectId} className="sr-only">
                发表年份
              </label>
              <select
                id={yearSelectId}
                value={urlYear}
                onChange={(e) => updateParam("year", e.target.value)}
                className="h-8 cursor-pointer rounded-sm border border-border-strong bg-surface px-2.5 body-sm text-ink focus-ring"
              >
                {YEAR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-8">
                  <IconFilterOff size={14} aria-hidden="true" />
                  重置
                </Button>
              )}
            </div>
          </div>

          <p className="caption text-ink-muted">
            统计口径（指标 36）：按 DOI 去重收录医疗器械医工交叉与临床评价科研论文，保存题名、作者机构、期刊、发表年份与公开原文链接；学术论文仅作科研参考，不替代法定临床评价审评结论。
          </p>
        </div>
      </div>

      <div className="bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-6 md:px-8 md:py-8">
          <div className="overflow-x-auto border border-border bg-surface">
            <Table>
              <TableCaption className="sr-only">医疗器械研究论文目录表</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>题名</TableHead>
                  <TableHead className="w-56">作者与机构</TableHead>
                  <TableHead className="w-44">期刊</TableHead>
                  <TableHead className="w-24 text-right">发表年份</TableHead>
                  <TableHead className="w-40">DOI 与原文</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody />
            </Table>

            <div className="border-t border-border p-4">
              <EmptyState
                title="暂无已收录论文"
                description={
                  hasFilters
                    ? "当前检索条件下未匹配到已收录论文。论文目录将按逐篇核验 DOI 与公开文献来源后分批入库。"
                    : "当前尚未导入经逐篇核验 DOI 的医疗器械科研论文记录，待公开文献源核验入库后展示。"
                }
                action={
                  hasFilters ? (
                    <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                      清空筛选条件
                    </Button>
                  ) : undefined
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 caption text-ink-muted">
            <span>相关入口：</span>
            <TextLink to="/patents" className="font-semibold">
              专利
            </TextLink>
            <TextLink to="/standards" className="font-semibold">
              标准
            </TextLink>
            <TextLink to="/swg26" className="font-semibold">
              SWG26 工作组
            </TextLink>
          </div>
        </div>
      </div>
    </div>
  );
}
