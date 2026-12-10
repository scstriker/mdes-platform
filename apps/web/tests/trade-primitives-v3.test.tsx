import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "../src/components/itei/data-table";
import { buildStatistaFigureCsv, StatistaFigure } from "../src/components/layout/statista-figure";
import { Table, TableBody, TableCell, TableRow } from "../src/components/ui/table";
import { echarts } from "../src/lib/charts/echarts";
import * as svgPngExporter from "../src/lib/charts/exporters/export-svg-png";
import { LazyChart } from "../src/lib/charts/lazy-chart";
import { PUBLICATION_LIGHT_THEME } from "../src/lib/charts/publication-theme";
import * as downloadModule from "../src/lib/download";
import { formatKpiUsdYi } from "../src/lib/trade-format";

const mountedRoots: ReturnType<typeof createRoot>[] = [];

function mountRoot(container: HTMLElement) {
  const root = createRoot(container);
  mountedRoots.push(root);
  return root;
}

afterEach(async () => {
  while (mountedRoots.length > 0) {
    const r = mountedRoots.pop()!;
    await act(async () => {
      r.unmount();
    });
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * 轻量交互 DOM 桩（兼容 React 19 createRoot、事件冒泡、focus/blur、select.value、IntersectionObserver）
 */
function installInteractiveDom(opts: { withIntersectionObserver?: boolean } = {}) {
  const docListeners = new Map<string, Set<(e: unknown) => void>>();
  const ioRecords: Array<{
    callback: IntersectionObserverCallback;
    options?: IntersectionObserverInit;
    observed: StubNode[];
    disconnected: boolean;
  }> = [];

  class StubNode {
    nodeType = 1;
    tagName: string;
    namespaceURI = "http://www.w3.org/1999/xhtml";
    style: Record<string, unknown> = {};
    dataset: Record<string, string> = {};
    children: StubNode[] = [];
    parentNode: StubNode | null = null;
    ownerDocument: unknown;
    attributes = new Map<string, string>();
    listeners = new Map<string, Set<(e: unknown) => void>>();
    value = "";
    textContent = "";
    selected = false;
    defaultSelected = false;
    disabled = false;
    tabIndex = 0;
    type = "";
    name = "";

    constructor(tagName: string, ownerDoc: unknown) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDoc;
    }

    get nodeName() {
      return this.tagName;
    }
    get parentElement() {
      return this.parentNode;
    }
    get childNodes() {
      return this.children;
    }
    get className() {
      return this.attributes.get("class") ?? "";
    }
    set className(v: string) {
      this.attributes.set("class", v);
    }
    get id() {
      return this.attributes.get("id") ?? "";
    }
    set id(v: string) {
      this.attributes.set("id", v);
    }
    get colSpan() {
      const raw = this.attributes.get("colspan");
      return raw ? Number(raw) : 1;
    }
    set colSpan(v: number) {
      this.attributes.set("colspan", String(v));
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }
    setAttribute(k: string, v: string) {
      const key = k.toLowerCase();
      this.attributes.set(key, String(v));
      if (key === "name") this.name = String(v);
      if (key === "type") this.type = String(v);
      if (key === "value") this.value = String(v);
    }
    removeAttribute(k: string) {
      this.attributes.delete(k.toLowerCase());
    }
    getAttribute(k: string) {
      return this.attributes.get(k.toLowerCase()) ?? null;
    }
    hasAttribute(k: string) {
      return this.attributes.has(k.toLowerCase());
    }
    appendChild<T extends StubNode>(child: T): T {
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild<T extends StubNode>(child: T): T {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      const owner = this.ownerDocument as { activeElement?: StubNode; body?: StubNode } | null;
      if (owner?.activeElement && child.contains(owner.activeElement)) {
        owner.activeElement = owner.body;
      }
      child.parentNode = null;
      return child;
    }
    insertBefore<T extends StubNode>(child: T, refNode: StubNode | null): T {
      if (child === refNode) return child;
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = this;
      if (!refNode) {
        this.children.push(child);
        return child;
      }
      const idx = this.children.indexOf(refNode);
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(cb);
    }
    removeEventListener(type: string, cb: (e: unknown) => void) {
      this.listeners.get(type)?.delete(cb);
    }
    dispatchEvent(event: Record<string, unknown> & { type: string }) {
      let prevented = Boolean(event.defaultPrevented);
      let stopped = false;
      const evt: Record<string, unknown> & {
        target: unknown;
        currentTarget: StubNode;
        readonly defaultPrevented: boolean;
        preventDefault: () => void;
        stopPropagation: () => void;
      } = {
        ...event,
        target: event.target ?? this,
        currentTarget: this as StubNode,
        get defaultPrevented() {
          return prevented;
        },
        preventDefault: () => {
          prevented = true;
          if (typeof event.preventDefault === "function") (event.preventDefault as () => void)();
        },
        stopPropagation: () => {
          stopped = true;
        },
      };
      let node: StubNode | null = this;
      while (node && !stopped) {
        evt.currentTarget = node;
        for (const cb of [...(node.listeners.get(event.type) ?? [])]) {
          cb(evt);
        }
        if (event.bubbles === false) break;
        node = node.parentNode;
      }
      if (!stopped && event.bubbles !== false) {
        for (const cb of [...(docListeners.get(event.type) ?? [])]) {
          cb(evt);
        }
      }
      return !prevented;
    }
    focus() {
      const owner = this.ownerDocument as { activeElement: StubNode | null } | null;
      const prev = owner?.activeElement ?? null;
      if (owner) owner.activeElement = this;
      if (prev && prev !== this) {
        prev.dispatchEvent({ type: "focusout", bubbles: true, relatedTarget: this });
      }
      this.dispatchEvent({ type: "focusin", bubbles: true, relatedTarget: prev });
    }
    blur() {
      const owner = this.ownerDocument as { activeElement: StubNode | null; body: StubNode } | null;
      if (owner && owner.activeElement === this) {
        owner.activeElement = owner.body;
        this.dispatchEvent({ type: "focusout", bubbles: true, relatedTarget: owner.body });
      }
    }
    contains(other: StubNode | null): boolean {
      if (!other) return false;
      if (other === this) return true;
      return this.children.some((c) => c instanceof StubNode && c.contains(other));
    }
    getContext() {
      return {
        font: "",
        measureText: (text: string) => ({ width: String(text ?? "").length * 7 }),
      };
    }
    getAllText(): string {
      const parts: string[] = [];
      if (this.textContent) parts.push(this.textContent);
      for (const ch of this.children) {
        if (ch instanceof StubNode) parts.push(ch.getAllText());
        else if (typeof (ch as unknown as { nodeValue?: string }).nodeValue === "string") {
          parts.push((ch as unknown as { nodeValue: string }).nodeValue);
        }
      }
      return parts.join("");
    }
    findAll(pred: (n: StubNode) => boolean): StubNode[] {
      const out: StubNode[] = [];
      if (pred(this)) out.push(this);
      for (const ch of this.children) {
        if (ch instanceof StubNode) out.push(...ch.findAll(pred));
      }
      return out;
    }
    find(pred: (n: StubNode) => boolean): StubNode | undefined {
      return this.findAll(pred)[0];
    }
  }

  class StubHTMLIFrameElement extends StubNode {}

  const doc: Record<string, unknown> = {
    nodeType: 9,
    documentElement: null as unknown,
    body: null as unknown,
    activeElement: null as unknown,
    defaultView: null as unknown,
    createElement(tag: string) {
      return new StubNode(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new StubNode(tag, doc);
    },
    createTextNode(text: string) {
      return { nodeType: 3, nodeValue: text, ownerDocument: doc };
    },
    createComment(text: string) {
      return { nodeType: 8, nodeValue: text, ownerDocument: doc };
    },
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      docListeners.get(type)?.delete(cb);
    },
  };

  const docEl = new StubNode("html", doc);
  const bodyEl = new StubNode("body", doc);
  doc.documentElement = docEl;
  doc.body = bodyEl;
  doc.activeElement = bodyEl;
  docEl.appendChild(bodyEl);

  const tokenMap: Record<string, string> = {
    "--chart-1": PUBLICATION_LIGHT_THEME.series[0]!,
    "--chart-2": PUBLICATION_LIGHT_THEME.series[1]!,
    "--chart-3": PUBLICATION_LIGHT_THEME.series[2]!,
    "--chart-4": PUBLICATION_LIGHT_THEME.series[3]!,
    "--chart-5": PUBLICATION_LIGHT_THEME.series[4]!,
    "--brand-navy": PUBLICATION_LIGHT_THEME.brandNavy,
    "--brand-sky": PUBLICATION_LIGHT_THEME.brandSky,
    "--brand-red": PUBLICATION_LIGHT_THEME.brandRed,
    "--info-bg": PUBLICATION_LIGHT_THEME.infoBg,
    "--surface-sunken": PUBLICATION_LIGHT_THEME.surfaceSunken,
    "--ink": PUBLICATION_LIGHT_THEME.ink,
    "--ink-muted": PUBLICATION_LIGHT_THEME.muted,
    "--border": PUBLICATION_LIGHT_THEME.border,
    "--border-strong": PUBLICATION_LIGHT_THEME.borderStrong,
    "--surface-raised": PUBLICATION_LIGHT_THEME.surface,
    "--font-sans": PUBLICATION_LIGHT_THEME.fontFamily,
  };

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  class MockIntersectionObserver {
    record: (typeof ioRecords)[number];
    constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      this.record = { callback: cb, options, observed: [], disconnected: false };
      ioRecords.push(this.record);
    }
    observe(target: unknown) {
      this.record.observed.push(target as StubNode);
    }
    unobserve() {}
    disconnect() {
      this.record.disconnected = true;
    }
  }

  const win: Record<string, unknown> = {
    IS_REACT_ACT_ENVIRONMENT: true,
    document: doc,
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLIFrameElement: StubHTMLIFrameElement,
    matchMedia: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }),
    getComputedStyle: () => ({
      getPropertyValue: (prop: string) => tokenMap[prop] ?? "",
    }),
  };
  doc.defaultView = win;

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("self", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("Node", StubNode);
  vi.stubGlobal("Element", StubNode);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubHTMLIFrameElement);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);
  vi.stubGlobal("ResizeObserver", MockResizeObserver);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(16);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});

  if (opts.withIntersectionObserver !== false) {
    win.IntersectionObserver = MockIntersectionObserver;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  } else {
    delete win.IntersectionObserver;
    vi.stubGlobal("IntersectionObserver", undefined);
  }

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);

  return {
    doc,
    bodyEl,
    container,
    ioRecords,
    click(node: StubNode) {
      node.dispatchEvent({ type: "click", bubbles: true, button: 0 });
    },
    mouseDown(node: StubNode) {
      node.dispatchEvent({ type: "mousedown", bubbles: true, button: 0 });
    },
    keyDown(node: StubNode, key: string) {
      node.dispatchEvent({ type: "keydown", key, bubbles: true });
    },
    changeSelect(selectEl: StubNode, value: string) {
      selectEl.value = value;
      selectEl.dispatchEvent({ type: "change", bubbles: true, target: selectEl });
    },
    triggerIntersect(isIntersecting: boolean, index = 0) {
      const rec = ioRecords[index];
      if (!rec) throw new Error(`IntersectionObserver #${index} not registered`);
      rec.callback(
        rec.observed.map(
          (target) =>
            ({
              target,
              isIntersecting,
              intersectionRatio: isIntersecting ? 1 : 0,
            }) as unknown as IntersectionObserverEntry,
        ),
        {} as IntersectionObserver,
      );
    },
  };
}

function mockSsrEchartsInit() {
  const realInit = echarts.init.bind(echarts);
  return vi.spyOn(echarts, "init").mockImplementation((_dom, theme, opts) =>
    realInit(null, theme, {
      ...(opts ?? {}),
      renderer: "svg",
      ssr: true,
      width: 640,
      height: 280,
      locale: "ZH",
    }),
  );
}

type SampleRow = {
  hs8: string;
  name: string;
  amount: number;
  note: string;
};

const SAMPLE_COLUMNS: DataTableColumn<SampleRow>[] = [
  { key: "hs8", title: "8 位海关税号", type: "code" },
  { key: "name", title: "商品名称", primary: true },
  { key: "amount", title: "金额", type: "number", sortable: true, digits: 2 },
];

function makeSampleRows(count: number): SampleRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    hs8: `9018${String(1000 + idx)}`,
    name: `医疗器械样例-${String(idx + 1).padStart(2, "0")}`,
    amount: (idx + 1) * 10,
    note: `详细说明-${idx + 1}`,
  }));
}

describe("Batch 3 公共原语（TDD）", () => {
  describe("1. formatKpiUsdYi 单阈值跨精度规则", () => {
    it("严格满足跨阈值算例与边界精度：|yi| >= 10 留 2 位、< 10 留 4 位，支持 signed 正负号", () => {
      // 文档 §4.2 跨阈值标准算例
      expect(formatKpiUsdYi(5_664_155_000)).toBe("56.64");
      expect(formatKpiUsdYi(4_821_845_000)).toBe("48.22");
      expect(formatKpiUsdYi(10_486_000_000)).toBe("104.86");
      expect(formatKpiUsdYi(842_310_000, { signed: true })).toBe("+8.4231");
      expect(formatKpiUsdYi(2_442_000_000, { signed: true })).toBe("+24.42");

      // 同阈值核对例 64.64 - 40.22 = +24.42
      expect(formatKpiUsdYi(6_464_000_000)).toBe("64.64");
      expect(formatKpiUsdYi(4_022_000_000)).toBe("40.22");
      expect(formatKpiUsdYi(6_464_000_000 - 4_022_000_000, { signed: true })).toBe("+24.42");

      // 小额 4 位小数
      expect(formatKpiUsdYi(110_098_472)).toBe("1.1010");
      expect(formatKpiUsdYi(89_723_246)).toBe("0.8972");
      expect(formatKpiUsdYi(20_375_226)).toBe("0.2038");
      expect(formatKpiUsdYi(69_348_020, { signed: true })).toBe("+0.6935");

      // 精确阈值边界 10 亿与负数与 0
      expect(formatKpiUsdYi(1_000_000_000)).toBe("10.00");
      expect(formatKpiUsdYi(1_000_000_000, { signed: true })).toBe("+10.00");
      expect(formatKpiUsdYi(-1_000_000_000)).toBe("-10.00");
      expect(formatKpiUsdYi(-1_000_000_000, { signed: true })).toBe("-10.00");
      expect(formatKpiUsdYi(999_990_000)).toBe("9.9999");
      expect(formatKpiUsdYi(-842_310_000)).toBe("-8.4231");
      expect(formatKpiUsdYi(-842_310_000, { signed: true })).toBe("-8.4231");
      expect(formatKpiUsdYi(-2_442_000_000, { signed: true })).toBe("-24.42");
      expect(formatKpiUsdYi(0)).toBe("0.0000");
      expect(formatKpiUsdYi(0, { signed: true })).toBe("0.0000");
      expect(formatKpiUsdYi(-0, { signed: true })).toBe("0.0000");
      expect(formatKpiUsdYi(Number.NaN)).toBe("—");
      expect(formatKpiUsdYi(Number.POSITIVE_INFINITY)).toBe("—");
    });
  });

  describe("2. TableBody manualStripe 与排除 [data-detail-row]", () => {
    it("未传 manualStripe 时保留偶数行斑马纹并排除 [data-skeleton] 与 [data-detail-row]；传 manualStripe 时关闭 :nth-child(even)", () => {
      const defaultHtml = renderToStaticMarkup(
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>A</TableCell>
            </TableRow>
          </TableBody>
        </Table>,
      );
      expect(defaultHtml).toContain("nth-child(even):not([data-skeleton]):not([data-detail-row])");
      expect(defaultHtml).not.toContain("data-manual-stripe");

      const manualHtml = renderToStaticMarkup(
        <Table>
          <TableBody manualStripe>
            <TableRow data-row-parity="odd">
              <TableCell>A</TableCell>
            </TableRow>
          </TableBody>
        </Table>,
      );
      expect(manualHtml).not.toContain("nth-child(even)");
      expect(manualHtml).toContain('data-manual-stripe="true"');
      expect(manualHtml).not.toContain("manualStripe=");
    });
  });

  describe("3. DataTable 客户端分页与可展开详情行（桌面 + 移动）", () => {
    it("全量排序后再客户端分页切片（12/20/50），桌面与移动共享同一状态；排序或 resetDeps 变化时归第 0 页", async () => {
      const env = installInteractiveDom();
      const rows = makeSampleRows(30);
      const root = mountRoot(env.container as unknown as HTMLElement);

      await act(async () => {
        root.render(
          createElement(DataTable<SampleRow>, {
            columns: SAMPLE_COLUMNS,
            data: rows,
            getRowId: (r) => r.hs8,
            caption: "客户端分页测试表",
            clientPagination: {
              defaultPageSize: 12,
              pageSizeOptions: [12, 20, 50],
              resetDeps: ["filter-a"],
            },
          }),
        );
      });

      const getDesktopDataRows = () =>
        env.container.findAll((n) => n.tagName === "TR" && n.hasAttribute("data-row-parity"));
      const getMobileCards = () =>
        env.container.findAll((n) => n.tagName === "LI");
      const getPagerNav = () =>
        env.container.find((n) => n.tagName === "NAV" && n.getAttribute("aria-label") === "分页")!;

      // 第 1 页：桌面与移动均切片 12 行
      expect(getDesktopDataRows()).toHaveLength(12);
      expect(getMobileCards()).toHaveLength(12);
      expect(getPagerNav().getAllText()).toContain("共 30 条");
      expect(getPagerNav().getAllText()).toContain("第 1 / 3 页");
      expect(getDesktopDataRows()[0]!.getAllText()).toContain("90181000");

      // 翻到第 2 页：桌面与移动同步显示第 13–24 条
      const nextBtn = getPagerNav().find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下一页"))!;
      await act(async () => {
        env.click(nextBtn);
      });
      expect(getPagerNav().getAllText()).toContain("第 2 / 3 页");
      expect(getDesktopDataRows()).toHaveLength(12);
      expect(getMobileCards()).toHaveLength(12);
      expect(getDesktopDataRows()[0]!.getAllText()).toContain("90181012");
      expect(getMobileCards()[0]!.getAllText()).toContain("医疗器械样例-13");

      // 排序：在全量 30 条上降序排序并自动归回第 0 页（样例-30 排第 1）
      const sortBtn = env.container.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("金额"))!;
      await act(async () => {
        env.click(sortBtn); // desc（TanStack numeric 默认先降序或升序，连点按需核验）
      });
      expect(getPagerNav().getAllText()).toContain("第 1 / 3 页");
      const firstAfterFirstSort = getDesktopDataRows()[0]!.getAllText();
      // 若首次点击是升序，再点一次切降序，确保全量 30 条参与排序
      if (firstAfterFirstSort.includes("90181000")) {
        await act(async () => {
          env.click(sortBtn);
        });
      }
      expect(getPagerNav().getAllText()).toContain("第 1 / 3 页");
      expect(getDesktopDataRows()[0]!.getAllText()).toContain("90181029");
      expect(getMobileCards()[0]!.getAllText()).toContain("医疗器械样例-30");

      // 翻到第 2 页后变更 resetDeps：必须自动归第 0 页（即便总行数仍为 30）
      await act(async () => {
        env.click(nextBtn);
      });
      expect(getPagerNav().getAllText()).toContain("第 2 / 3 页");

      await act(async () => {
        root.render(
          createElement(DataTable<SampleRow>, {
            columns: SAMPLE_COLUMNS,
            data: rows,
            getRowId: (r) => r.hs8,
            caption: "客户端分页测试表",
            clientPagination: {
              defaultPageSize: 12,
              pageSizeOptions: [12, 20, 50],
              resetDeps: ["filter-b"],
            },
          }),
        );
      });
      expect(getPagerNav().getAllText()).toContain("第 1 / 3 页");

      // 切换每页条数 12 -> 20 -> 50
      const pageSizeSelect = getPagerNav().find((n) => n.tagName === "SELECT")!;
      await act(async () => {
        env.changeSelect(pageSizeSelect, "20");
      });
      expect(getDesktopDataRows()).toHaveLength(20);
      expect(getMobileCards()).toHaveLength(20);
      expect(getPagerNav().getAllText()).toContain("第 1 / 2 页");

      await act(async () => {
        env.changeSelect(pageSizeSelect, "50");
      });
      expect(getDesktopDataRows()).toHaveLength(30);
      expect(getMobileCards()).toHaveLength(30);
      expect(getPagerNav().getAllText()).toContain("第 1 / 1 页");

      await act(async () => {
        root.unmount();
      });
    });

    it("展开详情行时保持 data-row-parity 斑马纹与粘滞首列不反转、colSpan 覆盖全列、移动端嵌在 li 内部且全局 ID 唯一", async () => {
      const env = installInteractiveDom();
      const rows = makeSampleRows(4);
      const root = mountRoot(env.container as unknown as HTMLElement);

      await act(async () => {
        root.render(
          createElement(
            "div",
            null,
            createElement(DataTable<SampleRow>, {
              columns: SAMPLE_COLUMNS,
              data: rows,
              getRowId: (r) => r.hs8,
              caption: "表一",
              stickyFirstColumn: true,
              renderDetail: (r) => createElement("p", null, `详情内容：${r.note}`),
              detailToggleLabel: (r) => `查看 ${r.hs8} 详情`,
            }),
            createElement(DataTable<SampleRow>, {
              columns: SAMPLE_COLUMNS,
              data: rows.slice(0, 2),
              getRowId: (r) => r.hs8,
              caption: "表二",
              renderDetail: (r) => createElement("p", null, `表二详情：${r.note}`),
              detailToggleLabel: (r) => `查看表二 ${r.hs8} 详情`,
            }),
          ),
        );
      });

      const firstTableBody = env.container.find((n) => n.tagName === "TBODY")!;
      expect(firstTableBody.getAttribute("data-manual-stripe")).toBe("true");
      expect(firstTableBody.className).not.toContain("nth-child(even)");

      // 校验初始 4 行奇偶属性与粘滞首列类名
      const dataRowsBefore = firstTableBody.findAll((n) => n.tagName === "TR" && n.hasAttribute("data-row-parity"));
      expect(dataRowsBefore.map((r) => r.getAttribute("data-row-parity"))).toEqual(["odd", "even", "odd", "even"]);
      expect(dataRowsBefore[1]!.className).toContain("data-[row-parity=even]:bg-surface-sunken");
      const firstStickyCell = dataRowsBefore[0]!.find((n) => n.tagName === "TD")!;
      expect(firstStickyCell.className).toContain("group-data-[row-parity=even]/row:bg-surface-sunken");

      // 展开表一的第 1 行（rowIndex = 0）以及表二的第 1 行（同 rowId 90181000）
      const t1Toggle = firstTableBody.find(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "查看 90181000 详情",
      )!;
      expect(t1Toggle.getAttribute("aria-expanded")).toBe("false");

      const allTbodies = env.container.findAll((n) => n.tagName === "TBODY");
      const t2Toggle = allTbodies[1]!.find(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "查看表二 90181000 详情",
      )!;

      await act(async () => {
        env.click(t1Toggle);
        env.click(t2Toggle);
      });

      expect(t1Toggle.getAttribute("aria-expanded")).toBe("true");

      // 桌面端插入 <tr data-detail-row="true"><td colSpan={4}>，且后续所有数据行 parity 纹丝不动！
      const detailTrs = firstTableBody.findAll((n) => n.tagName === "TR" && n.getAttribute("data-detail-row") === "true");
      expect(detailTrs).toHaveLength(1);
      const detailTd = detailTrs[0]!.find((n) => n.tagName === "TD")!;
      expect(detailTd.getAttribute("colspan")).toBe(String(SAMPLE_COLUMNS.length + 1));
      expect(detailTd.getAllText()).toContain("详情内容：详细说明-1");

      const dataRowsAfter = firstTableBody.findAll((n) => n.tagName === "TR" && n.hasAttribute("data-row-parity"));
      expect(dataRowsAfter.map((r) => r.getAttribute("data-row-parity"))).toEqual(["odd", "even", "odd", "even"]);

      // 移动端：详情直接嵌在同一张 <li> 卡片内部底部
      const firstTableMobileUl = env.container.find((n) => n.tagName === "UL")!;
      const firstCardLi = firstTableMobileUl.children[0]!;
      expect(firstCardLi.tagName).toBe("LI");
      const mobileToggle = firstCardLi.find(
        (n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "查看 90181000 详情",
      )!;
      expect(mobileToggle.getAttribute("aria-expanded")).toBe("true");
      const mobilePanelId = mobileToggle.getAttribute("aria-controls")!;
      expect(mobilePanelId).toContain("-mobile-detail-90181000");
      const mobilePanel = firstCardLi.find((n) => n.getAttribute("id") === mobilePanelId);
      expect(mobilePanel).toBeDefined();
      expect(mobilePanel!.getAllText()).toContain("详情内容：详细说明-1");

      // 桌面与移动面板 ID 必须区分视口域，且同页两张表的全部 id 零重复（防止 axe duplicate-id）
      const desktopPanelId = t1Toggle.getAttribute("aria-controls")!;
      expect(desktopPanelId).toContain("-desktop-detail-90181000");
      expect(desktopPanelId).not.toBe(mobilePanelId);
      expect(detailTd.find((n) => n.getAttribute("id") === desktopPanelId)).toBeDefined();

      const allIds = env.container
        .findAll((n) => n.hasAttribute("id") && Boolean(n.getAttribute("id")))
        .map((n) => n.getAttribute("id")!);
      expect(allIds.length).toBeGreaterThanOrEqual(4);
      expect(new Set(allIds).size).toBe(allIds.length);

      // 再次点击收起
      await act(async () => {
        env.click(t1Toggle);
      });
      expect(t1Toggle.getAttribute("aria-expanded")).toBe("false");
      expect(firstTableBody.findAll((n) => n.getAttribute("data-detail-row") === "true")).toHaveLength(0);

      await act(async () => {
        root.unmount();
      });
    });

    it("外层网格容器与桌面表格包裹容器具备 min-w-0，恢复内部 overflow-x-auto 横向滚动边界防止撑破页面宽度", () => {
      const html = renderToStaticMarkup(
        <DataTable
          columns={SAMPLE_COLUMNS}
          data={makeSampleRows(2)}
          getRowId={(r) => r.hs8}
          caption="防横向溢出回归测试表"
        />,
      );
      expect(html).toMatch(/^<div class="[^"]*\bgrid\b[^"]*\bmin-w-0\b[^"]*">/);
      expect(html).toMatch(/<div class="[^"]*\bhidden\b[^"]*\bmin-w-0\b[^"]*\bmd:block\b[^"]*">/);
      expect(html).toContain('data-slot="table-container"');
      expect(html).toContain("overflow-x-auto");
    });
  });

  describe("4. LazyChart 视口懒加载与无 aria-busy 约束", () => {
    it("deferUntilVisible=true 时未入视口渲染 aria-hidden 等高静态占位、严禁 aria-busy、echarts.init 为 0；入视口后仅初始化一次", async () => {
      const env = installInteractiveDom({ withIntersectionObserver: true });
      const initSpy = mockSsrEchartsInit();
      const root = mountRoot(env.container as unknown as HTMLElement);

      const opt1 = () => ({
        xAxis: { type: "category" as const, data: ["2024", "2025"] },
        yAxis: { type: "value" as const },
        series: [{ type: "bar" as const, data: [10, 20] }],
      });
      const opt2 = () => ({
        xAxis: { type: "category" as const, data: ["2024", "2025"] },
        yAxis: { type: "value" as const },
        series: [{ type: "bar" as const, data: [15, 25] }],
      });

      await act(async () => {
        root.render(
          createElement(LazyChart, {
            option: opt1,
            ariaLabel: "懒加载柱图",
            height: 320,
            deferUntilVisible: true,
          }),
        );
      });

      // 未入视口：已注册 IntersectionObserver (rootMargin: 200px)，0 次 echarts.init，无 aria-busy
      expect(env.ioRecords).toHaveLength(1);
      expect(env.ioRecords[0]!.options?.rootMargin).toBe("200px");
      expect(initSpy).toHaveBeenCalledTimes(0);

      const placeholder = env.container.find((n) => n.getAttribute("data-slot") === "lazy-chart-placeholder")!;
      expect(placeholder).toBeDefined();
      expect(placeholder.getAttribute("aria-hidden")).toBe("true");
      expect(placeholder.style.height).toBe("320px");
      expect(env.container.findAll((n) => n.hasAttribute("aria-busy"))).toHaveLength(0);

      // 非相交回调不触发初始化
      await act(async () => {
        env.triggerIntersect(false, 0);
      });
      expect(initSpy).toHaveBeenCalledTimes(0);

      // 滚入视口：触发一次初始化并断开 observer
      await act(async () => {
        env.triggerIntersect(true, 0);
        await import("../src/lib/charts/chart");
        await Promise.resolve();
      });
      expect(env.ioRecords[0]!.disconnected).toBe(true);
      expect(initSpy).toHaveBeenCalledTimes(1);
      expect(env.container.findAll((n) => n.hasAttribute("aria-busy"))).toHaveLength(0);

      // 后续更新 option 不得重新初始化 ECharts
      await act(async () => {
        root.render(
          createElement(LazyChart, {
            option: opt2,
            ariaLabel: "懒加载柱图",
            height: 320,
            deferUntilVisible: true,
          }),
        );
      });
      expect(initSpy).toHaveBeenCalledTimes(1);

      await act(async () => {
        root.unmount();
      });
    });

    it("无 IntersectionObserver 环境或 SSR 立即渲染且不含 aria-busy", async () => {
      // SSR 不报错、无 aria-busy
      const ssrHtml = renderToStaticMarkup(
        <LazyChart
          option={() => ({ series: [] })}
          ariaLabel="SSR 图表"
          height={260}
          deferUntilVisible
        />,
      );
      expect(ssrHtml).not.toContain("aria-busy");

      // 无 IntersectionObserver 立即挂载
      const env = installInteractiveDom({ withIntersectionObserver: false });
      const initSpy = mockSsrEchartsInit();
      const root = mountRoot(env.container as unknown as HTMLElement);

      await act(async () => {
        root.render(
          createElement(LazyChart, {
            option: () => ({
              xAxis: { type: "category" as const, data: ["A"] },
              yAxis: { type: "value" as const },
              series: [{ type: "bar" as const, data: [1] }],
            }),
            ariaLabel: "无 IO 回退图",
            deferUntilVisible: true,
          }),
        );
        await import("../src/lib/charts/chart");
        await Promise.resolve();
      });

      expect(initSpy).toHaveBeenCalledTimes(1);
      await act(async () => {
        root.unmount();
      });
    });
  });

  describe("5. StatistaFigure 原生 Disclosure 下载菜单、displaySource 与单 BOM 溯源 CSV", () => {
    it("精简展示 displaySource，收敛为原生 Disclosure「下载」菜单（无 role=menu，支持 Escape 归还焦点与外部点击关闭）并保持零破坏兼容", async () => {
      const env = installInteractiveDom({ withIntersectionObserver: true });
      const initSpy = mockSsrEchartsInit();
      const dlSpy = vi.spyOn(downloadModule, "downloadText").mockImplementation(() => {});
      const root = mountRoot(env.container as unknown as HTMLElement);

      const outsideBtn = env.container.ownerDocument
        ? (env.doc.createElement as (t: string) => typeof env.container)("button")
        : null;
      if (outsideBtn) {
        env.bodyEl.appendChild(outsideBtn);
      }

      await act(async () => {
        root.render(
          createElement(StatistaFigure, {
            id: "fig-test-trade",
            eyebrow: "图 1 · 测试",
            title: "年度医疗器械进出口规模",
            subtitle: "2022–2025 年（单位：亿美元）",
            option: () => ({
              xAxis: { type: "category" as const, data: ["2024", "2025"] },
              yAxis: { type: "value" as const },
              series: [{ type: "bar" as const, data: [100, 120] }],
            }),
            ariaLabel: "年度进出口图",
            source: "中国海关总署 · 字典 202601 · 版本 rel-2026-01",
            displaySource: "中国海关月度统计",
            deferChartUntilVisible: true,
            exportName: "trade-annual-test",
            tableColumns: [
              { key: "period", title: "统计期间", align: "left" },
              { key: "exportYi", title: "出口额(亿美元)", align: "right" },
            ],
            tableRows: [
              { period: "2024", exportYi: "56.6416" },
              { period: "2025", exportYi: "64.6400" },
            ],
            csvMetaLines: [
              "# 图表标题=年度医疗器械进出口规模",
              "# 统计期间=2025",
              "字典版本=202601",
              "发布版本=rel-2026-01",
            ],
          }),
        );
      });

      // 1) deferChartUntilVisible 生效：未入视口不初始化 ECharts
      expect(initSpy).toHaveBeenCalledTimes(0);

      // 2) 底栏展示精简 displaySource，而非冗长 source
      const figcaption = env.container.find((n) => n.tagName === "FIGCAPTION")!;
      expect(figcaption.getAllText()).toContain("中国海关月度统计");
      expect(figcaption.getAllText()).not.toContain("rel-2026-01");

      // 3) 底部收敛为单个原生 Disclosure 触发按钮，无平铺的三个导出按钮，无 role="menu"
      const downloadBtn = figcaption.find(
        (n) => n.tagName === "BUTTON" && n.getAllText().trim() === "下载",
      )!;
      expect(downloadBtn).toBeDefined();
      expect(downloadBtn.getAttribute("type")).toBe("button");
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("false");
      const panelId = downloadBtn.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      expect(figcaption.findAll((n) => n.getAttribute("role") === "menu" || n.getAttribute("role") === "menuitem")).toHaveLength(0);
      expect(figcaption.find((n) => n.getAllText().includes("导出数据(CSV)"))).toBeUndefined();

      // 4) 点击展开后呈现语义化 <ul><li><button>（高清图片 / 出版矢量图 / 本图统计数据），无 role="menu"
      await act(async () => {
        env.click(downloadBtn);
      });
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("true");
      const panel = figcaption.find((n) => n.getAttribute("id") === panelId)!;
      expect(panel).toBeDefined();
      expect(panel.find((n) => n.tagName === "UL")).toBeDefined();
      expect(panel.findAll((n) => n.getAttribute("role") === "menu" || n.getAttribute("role") === "menuitem")).toHaveLength(0);

      const svgBtn = panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载出版矢量图"))!;
      const pngBtn = panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载高清图片"))!;
      const csvBtn = panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载本图统计数据"))!;
      expect(svgBtn).toBeDefined();
      expect(pngBtn).toBeDefined();
      expect(csvBtn).toBeDefined();

      // 5) Escape 关闭并归还焦点给「下载」按钮，且按钮 DOM 节点稳定未重挂
      await act(async () => {
        svgBtn.focus();
        env.keyDown(svgBtn, "Escape");
      });
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("false");
      expect(env.doc.activeElement).toBe(downloadBtn);

      // 6) 再次打开并点击外部元素关闭
      await act(async () => {
        env.click(downloadBtn);
      });
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("true");
      await act(async () => {
        env.mouseDown(outsideBtn!);
      });
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("false");

      // 7) 打开菜单并点击 CSV 导出：验证仅第 0 字节有唯一 UTF-8 BOM + 首部 # 溯源注释 + RFC 4180 数据行
      await act(async () => {
        env.click(downloadBtn);
      });
      const csvBtn2 = figcaption.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载本图统计数据"))!;
      await act(async () => {
        env.click(csvBtn2);
      });
      expect(downloadBtn.getAttribute("aria-expanded")).toBe("false");
      expect(dlSpy).toHaveBeenCalledTimes(1);

      const [filename, csvContent] = dlSpy.mock.calls[0]!;
      expect(filename).toBe("trade-annual-test.csv");
      expect(csvContent.charCodeAt(0)).toBe(0xfeff);
      expect(csvContent.match(/\uFEFF/g)).toHaveLength(1);

      const lines = csvContent.slice(1).split("\r\n").filter(Boolean);
      expect(lines[0]).toBe("# 图表标题=年度医疗器械进出口规模");
      expect(lines[1]).toBe("# 统计期间=2025");
      expect(lines[2]).toBe("# 字典版本=202601");
      expect(lines[3]).toBe("# 发布版本=rel-2026-01");
      expect(lines[4]).toBe("统计期间,出口额(亿美元)");
      expect(lines[5]).toBe("2024,56.6416");
      expect(lines[6]).toBe("2025,64.6400");

      await act(async () => {
        root.unmount();
      });
    });

    it("未传 displaySource / csvMetaLines 时零破坏兼容：底栏显示 source，CSV 默认附 # 图表标题 与 # 数据来源 且仅首字节单 BOM", async () => {
      const env = installInteractiveDom({ withIntersectionObserver: false });
      mockSsrEchartsInit();
      const dlSpy = vi.spyOn(downloadModule, "downloadText").mockImplementation(() => {});
      const root = mountRoot(env.container as unknown as HTMLElement);

      await act(async () => {
        root.render(
          createElement(StatistaFigure, {
            title: "默认兼容图卡",
            subtitle: "2024 年",
            option: () => ({ series: [] }),
            ariaLabel: "默认兼容图卡",
            source: "国家药监局年度报告",
            exportName: "legacy-fig",
            tableColumns: [
              { key: "k", title: "指标" },
              { key: "v", title: "数值", align: "right" },
            ],
            tableRows: [{ k: "含,逗号项", v: 42 }],
          }),
        );
      });

      const figcaption = env.container.find((n) => n.tagName === "FIGCAPTION")!;
      expect(figcaption.getAllText()).toContain("国家药监局年度报告");

      const downloadBtn = figcaption.find(
        (n) => n.tagName === "BUTTON" && n.getAllText().trim() === "下载",
      )!;
      await act(async () => {
        env.click(downloadBtn);
      });
      const csvBtn = figcaption.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载本图统计数据"))!;
      await act(async () => {
        env.click(csvBtn);
      });

      expect(dlSpy).toHaveBeenCalledTimes(1);
      const [, csvContent] = dlSpy.mock.calls[0]!;
      expect(csvContent.charCodeAt(0)).toBe(0xfeff);
      expect(csvContent.match(/\uFEFF/g)).toHaveLength(1);
      expect(csvContent).toContain("# 图表标题=默认兼容图卡\r\n");
      expect(csvContent).toContain("# 数据来源=国家药监局年度报告\r\n");
      expect(csvContent).toContain('指标,数值\r\n"含,逗号项",42');

      await act(async () => {
        root.unmount();
      });
    });

    it("SVG 导出保留完整 source（非 displaySource），无底层表时菜单隐藏 CSV 项，且 buildStatistaFigureCsv 剥离任意内层 BOM 与换行", async () => {
      const env = installInteractiveDom({ withIntersectionObserver: false });
      mockSsrEchartsInit();
      const svgSpy = vi.spyOn(svgPngExporter, "exportOptionFigureSvg").mockImplementation(() => "");
      const root = mountRoot(env.container as unknown as HTMLElement);

      await act(async () => {
        root.render(
          createElement(StatistaFigure, {
            title: "纯图表无底层表",
            subtitle: "2025 年",
            option: () => ({ series: [] }),
            ariaLabel: "纯图表无底层表",
            source: "中国海关总署 · 字典 202601 · 发布版本 rel-full-source",
            displaySource: "中国海关",
            exportName: "pure-chart-fig",
          }),
        );
      });

      const figcaption = env.container.find((n) => n.tagName === "FIGCAPTION")!;
      expect(figcaption.getAllText()).toContain("中国海关");
      expect(figcaption.getAllText()).not.toContain("rel-full-source");

      const downloadBtn = figcaption.find(
        (n) => n.tagName === "BUTTON" && n.getAllText().trim() === "下载",
      )!;
      await act(async () => {
        env.click(downloadBtn);
      });

      const panel = figcaption.find((n) => n.getAttribute("data-slot") === "figure-download-menu")!;
      expect(panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载出版矢量图"))).toBeDefined();
      expect(panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载高清图片"))).toBeDefined();
      expect(panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载本图统计数据"))).toBeUndefined();

      const svgBtn = panel.find((n) => n.tagName === "BUTTON" && n.getAllText().includes("下载出版矢量图"))!;
      await act(async () => {
        env.click(svgBtn);
        await Promise.resolve();
      });

      expect(svgSpy).toHaveBeenCalledTimes(1);
      expect(svgSpy.mock.calls[0]?.[0]?.source).toBe("中国海关总署 · 字典 202601 · 发布版本 rel-full-source");

      // 直接验证 buildStatistaFigureCsv 剥离 meta 行内误带 BOM 与换行
      const built = buildStatistaFigureCsv({
        title: "测试图",
        source: "完整来源",
        headers: ["期间", "数值"],
        rows: [["2025", 10]],
        csvMetaLines: ["\uFEFF# 统计期间=2025\n补充说明", "  ", "字典版本=202601"],
      });
      expect(built.charCodeAt(0)).toBe(0xfeff);
      expect(built.match(/\uFEFF/g)).toHaveLength(1);
      expect(built.slice(1)).toBe("# 统计期间=2025 补充说明\r\n# 字典版本=202601\r\n期间,数值\r\n2025,10\r\n");
    });
  });
});
