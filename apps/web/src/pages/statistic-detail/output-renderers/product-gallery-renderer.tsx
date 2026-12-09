import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { Statistic, StatisticProductGalleryItem } from "@mdes/shared";
import { IconArrowUpRight, IconPhotoOff, IconRotate, IconSearch, IconX } from "@tabler/icons-react";
import { EmptyState } from "@/components/itei";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

type ChannelFilter = "all" | StatisticProductGalleryItem["channel_type"];
const ALL_CATEGORIES = "__ALL_CATEGORIES__";

export function downloadProductGalleryCsv(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "product_gallery") return;
  const header = ["产品名称", "规格型号", "注册人/申请人", "审批通道", "阶段", "产品领域", "地区", "注册证号"];
  const rows = payload.items.map((item) => [
    item.product_name,
    item.model_spec ?? "",
    item.enterprise_name,
    item.channel_label,
    item.stage_label,
    item.product_category,
    item.region,
    item.reg_no ?? "",
  ]);
  downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.csv`, toCsv(header, rows));
}

export function ProductGalleryRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_CATEGORIES);
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const isComposingRef = useRef(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, true>>({});

  const items = payload?.kind === "product_gallery" ? payload.items : [];

  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const item of items) {
      if (item.product_category) seen.add(item.product_category);
    }
    return Array.from(seen);
  }, [items]);

  const channelCounts = useMemo(() => {
    let innovation = 0;
    let priority = 0;
    let regular = 0;
    for (const item of items) {
      if (item.channel_type === "innovation") innovation += 1;
      else if (item.channel_type === "priority") priority += 1;
      else regular += 1;
    }
    return { all: items.length, innovation, priority, regular };
  }, [items]);

  const filteredItems = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (channelFilter !== "all" && item.channel_type !== channelFilter) return false;
      if (categoryFilter !== ALL_CATEGORIES && item.product_category !== categoryFilter) return false;
      if (!kw) return true;
      const haystack = [
        item.product_name,
        item.model_spec ?? "",
        item.enterprise_name,
        item.reg_no ?? "",
        item.product_category,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(kw);
    });
  }, [items, channelFilter, categoryFilter, searchQuery]);

  if (!payload || payload.kind !== "product_gallery") return null;

  const hasActiveFilters =
    channelFilter !== "all" || categoryFilter !== ALL_CATEGORIES || searchQuery.trim() !== "";

  const resetFilters = () => {
    setChannelFilter("all");
    setCategoryFilter(ALL_CATEGORIES);
    setInputValue("");
    setSearchQuery("");
  };

  const channelTabs: { key: ChannelFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: channelCounts.all },
    { key: "innovation", label: "创新审查", count: channelCounts.innovation },
    { key: "priority", label: "优先审批", count: channelCounts.priority },
    { key: "regular", label: "常规注册", count: channelCounts.regular },
  ];

  return (
    <div aria-label="产品实拍图鉴" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <div role="tablist" aria-label="按审批通道筛选" className="flex flex-wrap items-center gap-6">
          {channelTabs.map((tab) => {
            const active = channelFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setChannelFilter(tab.key)}
                className={cn(
                  "-mb-px cursor-pointer border-b-2 pb-2.5 body-sm tabular-nums transition-colors focus-ring",
                  active
                    ? "border-brand-navy font-semibold text-brand-navy"
                    : "border-transparent text-ink-muted hover:text-brand-navy",
                )}
              >
                {tab.label}（{tab.count}）
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger size="sm" aria-label="按产品领域筛选" className="h-8 w-40 rounded-sm border-border-strong caption">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>全部产品领域</SelectItem>
              {categoryOptions.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative flex items-center">
            <IconSearch size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 text-ink-muted" />
            <Input
              type="search"
              aria-label="按产品名称、型号、企业或注册证号检索"
              value={inputValue}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = e.currentTarget.value;
                setInputValue(val);
                setSearchQuery(val);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setInputValue(val);
                const nativeComposing = Boolean((e.nativeEvent as { isComposing?: boolean }).isComposing);
                if (!isComposingRef.current && !nativeComposing) {
                  setSearchQuery(val);
                }
              }}
              placeholder="检索产品名、型号或企业…"
              className="h-8 w-52 rounded-sm border-border-strong pr-7 pl-8 body-sm"
            />
            {inputValue && (
              <button
                type="button"
                aria-label="清空检索词"
                onClick={() => {
                  setInputValue("");
                  setSearchQuery("");
                }}
                className="absolute right-2 inline-flex size-4 cursor-pointer items-center justify-center text-ink-muted hover:text-brand-navy focus-ring"
              >
                <IconX size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink hover:border-brand-navy hover:text-brand-navy focus-ring"
            >
              <IconRotate size={13} aria-hidden="true" />
              重置
            </button>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title="未找到匹配的产品记录"
          description="请调整审批通道、产品领域或清空检索关键词。"
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-brand-navy bg-brand-navy px-3 body-sm font-semibold text-on-brand focus-ring"
              >
                清空筛选
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 border-t border-l border-border sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isBroken = Boolean(brokenImages[item.id]);
            return (
              <article
                key={item.id}
                className="flex min-w-0 flex-col gap-3 border-r border-b border-border bg-surface p-4 transition-colors duration-150 hover:bg-surface-sunken"
              >
                <div className="flex h-40 items-center justify-center bg-surface p-2">
                  {!isBroken ? (
                    <img
                      src={item.image_url}
                      alt={item.image_caption || item.product_name}
                      loading="lazy"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <IconPhotoOff size={22} className="text-ink-muted" aria-hidden="true" />
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 caption text-ink-muted">
                    <span className="font-semibold text-brand-navy">{item.channel_label}</span>
                    <span>{item.stage_label}</span>
                  </div>

                  <Link
                    to={item.drill_href}
                    className="inline-flex items-start justify-between gap-1 body-sm font-semibold text-ink hover:text-brand-navy hover:underline focus-ring"
                  >
                    <span className="line-clamp-2">{item.product_name}</span>
                    <IconArrowUpRight size={14} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  </Link>

                  <div className="truncate caption text-ink-muted">{item.enterprise_name}</div>
                  {item.reg_no && <div className="truncate caption tabular-nums text-ink-muted">{item.reg_no}</div>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
