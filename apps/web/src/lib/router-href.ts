import { useCallback } from "react";
import { createPath, resolvePath, useHref, useLocation } from "react-router";

const EXTERNAL_URL_RE = /^(?:[a-z][a-z\d+\-.]*:|\/\/)/i;

/**
 * 将目标路径解析为可直接传给 `window.open` 的 href，行为与 React Router `<Link to={to}>` 保持一致：
 * - 外部协议 URL（`http(s):`、`mailto:`、`//` 等）原样返回，不附加 `#` 或 basename；
 * - HashRouter（如 `MODE === "demo"`）下 `rootHref` 形如 `#/` 或 `<base>#/`，自动保留当前 HTML 文档与 `#` 路由前缀；
 * - BrowserRouter / MemoryRouter 下保留 basename 并将相对路径规范化。
 */
export function resolveRouterHref(rootHref: string, currentPathname: string, to: string): string {
  const trimmed = to.trim();
  if (!trimmed || EXTERNAL_URL_RE.test(trimmed)) {
    return trimmed;
  }
  const resolved = resolvePath(trimmed, currentPathname);
  const pathStr = createPath(resolved);
  const normalizedRoot = rootHref.endsWith("/") ? rootHref.slice(0, -1) : rootHref;
  if (!normalizedRoot) {
    return pathStr;
  }
  return `${normalizedRoot}${pathStr.startsWith("/") ? pathStr : `/${pathStr}`}`;
}

/**
 * 在 React Router 上下文内返回一个将路由路径解析为浏览器外部跳转 href 的函数（适配 BrowserRouter 与 HashRouter）。
 */
export function useResolveRouterHref(): (to: string) => string {
  const rootHref = useHref("/");
  const { pathname } = useLocation();
  return useCallback(
    (to: string) => resolveRouterHref(rootHref, pathname, to),
    [rootHref, pathname],
  );
}
