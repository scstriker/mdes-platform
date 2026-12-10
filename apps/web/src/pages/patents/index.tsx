import { useId, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { IconFilterOff, IconSearch } from "@tabler/icons-react";
import { EmptyState, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const STAGE_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "application", label: "专利申请" },
  { value: "granted", label: "专利授权" },
] as const;

const TYPE_OPTIONS = [
  { value: "", label: "全部专利类型" },
  { value: "invention", label: "发明专利" },
  { value: "utility", label: "实用新型" },
] as const;

/**
 * 知识产权 · 专利目录页（/patents，对应指标 35「医疗器械专利」）：
 * - 严格区分专利申请与专利授权，遵守零虚构纪律，在完成官方专利库核验入库前如实展示目录骨架与空态；
 * - 严格沿用第一至四阶段 PageHead + L1（h-8）单行筛选条 + 三合一中文 IME 防闪空护栏。
 */
export default function PatentsQueryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const qInputId = useId();
  const typeSelectId = useId();

  const urlQ = searchParams.get("q") ?? "";
  const urlStage = searchParams.get("stage") ?? "";
  const urlType = searchParams.get("type") ?? "";

  const [localQ, setLocalQ] = useState(urlQ);
  const isComposingRef = useRef(false);

  function updateParam(key: "q" | "stage" | "type", value: string) {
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

  const hasFilters = Boolean(urlQ.trim() || urlStage || urlType);

  return (
    <div className="w-full">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8 md:py-7">
          <PageHead title="专利" link={{ label: "指标口径（35） →", to: "/system/35" }} />

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex h-8 min-w-0 flex-1 items-center rounded-sm border border-border-strong bg-surface px-2.5 focus-within:border-brand-navy sm:max-w-md">
              <IconSearch size={15} aria-hidden="true" className="shrink-0 text-ink-muted" />
              <label htmlFor={qInputId} className="sr-only">
                检索专利名称、申请人或申请号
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
                placeholder="输入专利名称、申请人或申请号 / 公开号"
                className="h-full min-w-0 flex-1 bg-transparent px-2 body-sm text-ink outline-none"
              />
            </div>

            <div role="group" aria-label="法律阶段筛选" className="inline-flex items-center border border-border-strong bg-surface-sunken">
              {STAGE_OPTIONS.map((opt) => {
                const active = urlStage === opt.value;
                return (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateParam("stage", opt.value)}
                    className={cn(
                      "h-8 cursor-pointer px-3 body-sm whitespace-nowrap transition-colors duration-150 focus-ring",
                      active
                        ? "bg-brand-navy font-semibold text-on-brand"
                        : "text-ink-muted hover:text-brand-navy",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor={typeSelectId} className="sr-only">
                专利类型
              </label>
              <select
                id={typeSelectId}
                value={urlType}
                onChange={(e) => updateParam("type", e.target.value)}
                className="h-8 cursor-pointer rounded-sm border border-border-strong bg-surface px-2.5 body-sm text-ink focus-ring"
              >
                {TYPE_OPTIONS.map((opt) => (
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
            统计口径（指标 35）：围绕医疗器械注册人与生产企业收录专利申请与授权记录，按申请号去重统计，严格区分专利申请与发明授权，PCT 国际申请不视同海外授权。
          </p>
        </div>
      </div>

      <div className="bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-6 md:px-8 md:py-8">
          <div className="overflow-x-auto border border-border bg-surface">
            <Table>
              <TableCaption className="sr-only">医疗器械专利目录表</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead className="w-52">申请人</TableHead>
                  <TableHead className="w-44">申请号 / 公开号</TableHead>
                  <TableHead className="w-28 text-right">公开日</TableHead>
                  <TableHead className="w-28">状态</TableHead>
                  <TableHead className="w-32">来源</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody />
            </Table>

            <div className="border-t border-border p-4">
              <EmptyState
                title="暂无已收录专利"
                description={
                  hasFilters
                    ? "当前检索条件下未匹配到已收录专利。专利目录将在核验国家知识产权局公开著录项后分批入库。"
                    : "当前尚未导入经核验的医疗器械专利申请与授权记录，待官方专利数据核验入库后展示。"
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
            <TextLink to="/papers" className="font-semibold">
              论文
            </TextLink>
            <TextLink to="/standards" className="font-semibold">
              标准
            </TextLink>
            <TextLink to="/enterprises" className="font-semibold">
              企业档案
            </TextLink>
          </div>
        </div>
      </div>
    </div>
  );
}
