import { useSearchParams } from "react-router";
import { PageHead } from "@/components/layout/page-head";
import { Gallery } from "./gallery";

/**
 * /__design 组件验收页：逐个展示 ITEI 与 MDES 组件层的各种状态，浅色与深色各一屏。
 * ?theme=light 或 ?theme=dark 只看一种主题。
 */
export default function DesignPage() {
  const [params] = useSearchParams();
  const only = params.get("theme");
  const themes: ("light" | "dark")[] = only === "light" || only === "dark" ? [only] : ["light", "dark"];
  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-6 md:px-8 md:py-8">
      <PageHead title="组件验收" />
      <div className="grid gap-8">
        {themes.map((theme) => (
          <section
            key={theme}
            id={`theme-${theme}`}
            data-theme={theme}
            aria-label={theme === "light" ? "浅色主题" : "深色主题"}
            className="border border-border bg-surface p-4 text-ink md:p-6"
          >
            <p className="mb-6 label text-ink-muted">{theme === "light" ? "浅色主题" : "深色主题"}</p>
            <Gallery theme={theme} />
          </section>
        ))}
      </div>
    </div>
  );
}
