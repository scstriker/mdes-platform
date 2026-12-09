import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider, useNavigate } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IconCertificate, IconChartBar, IconFileText, IconScale } from "@tabler/icons-react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 在导入使用 Radix Dialog/Sheet 的组件前预加载，确保 Portal 绑定真实 useLayoutEffect
await vi.hoisted(async () => {
  if (typeof globalThis.document === "undefined") {
    (globalThis as Record<string, unknown>).document = {};
    try {
      await import("radix-ui");
    } finally {
      delete (globalThis as Record<string, unknown>).document;
    }
  }
});

import { AdminShell } from "../src/app/admin-shell";
import { AppShell } from "../src/app/app-shell";
import {
  buildMobileDrawerGroups,
  isNavDestinationCurrent,
  resolveActiveNavKey,
  TOP_NAV_SLOTS,
} from "../src/app/nav";
import { NavDisclosure } from "../src/components/itei";
import { resolveRegistrationTab } from "../src/lib/registrations/tab-resolver";
import { useDocumentTitle } from "../src/lib/theme";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 轻量交互 DOM 桩（兼容 React 19 事件委托、focusin/focusout、mousedown、keydown、scrollIntoView 与 Radix Sheet） */
function installDomStub() {
  const windowListeners = new Map<string, Set<(e: unknown) => void>>();
  const docListeners = new Map<string, Set<(e: unknown) => void>>();

  class StubNode {
    nodeType = 1;
    tagName: string;
    namespaceURI = "http://www.w3.org/1999/xhtml";
    style: Record<string, unknown> = {};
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
    scrolledCount = 0;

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
    get isConnected(): boolean {
      const root = (this.ownerDocument as { documentElement?: StubNode } | null)?.documentElement;
      let cur: StubNode | null = this;
      while (cur) {
        if (cur === root) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    get options() {
      return this.children.filter((c) => c.tagName === "OPTION");
    }
    get firstElementChild(): StubNode | null {
      return this.children.find((c) => c instanceof StubNode) ?? null;
    }
    get lastElementChild(): StubNode | null {
      for (let i = this.children.length - 1; i >= 0; i -= 1) {
        if (this.children[i] instanceof StubNode) return this.children[i]!;
      }
      return null;
    }
    insertAdjacentElement(position: string, el: StubNode) {
      if (position === "afterbegin") this.insertBefore(el, this.firstChild);
      else this.appendChild(el);
      return el;
    }
    remove() {
      this.parentNode?.removeChild(this);
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === "name") this.name = String(v);
      if (k === "type") this.type = String(v);
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    matches() {
      return false;
    }
    querySelectorAll() {
      return [];
    }
    getBoundingClientRect() {
      return { top: 0, left: 0, right: 100, bottom: 32, width: 100, height: 32 };
    }
    scrollIntoView() {
      this.scrolledCount += 1;
    }
    appendChild<T extends StubNode>(child: T): T {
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
      if (owner) {
        owner.activeElement = this;
      }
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
  }

  class StubIFrame extends StubNode {}

  type StubDoc = {
    nodeType: number;
    documentElement: StubNode;
    head: StubNode;
    body: StubNode;
    activeElement: StubNode | null;
    defaultView: unknown;
    title: string;
    createElement(tag: string): StubNode;
    createElementNS(_ns: string, tag: string): StubNode;
    createTextNode(text: string): { nodeType: number; nodeValue: string; ownerDocument: StubDoc };
    createComment(text: string): { nodeType: number; nodeValue: string; ownerDocument: StubDoc };
    getElementsByTagName(tag: string): StubNode[];
    getElementById(id: string): StubNode | null;
    createTreeWalker(root: StubNode): { currentNode: StubNode | null; nextNode(): StubNode | null };
    addEventListener(type: string, cb: (e: unknown) => void): void;
    removeEventListener(type: string, cb: (e: unknown) => void): void;
    dispatchEvent(event: Record<string, unknown> & { type: string }): boolean;
    querySelectorAll(): StubNode[];
  };

  const doc: StubDoc = {
    nodeType: 9,
    documentElement: null as unknown as StubNode,
    head: null as unknown as StubNode,
    body: null as unknown as StubNode,
    activeElement: null,
    defaultView: null,
    title: "",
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
    getElementsByTagName(tag: string) {
      const upper = tag.toUpperCase();
      return doc.documentElement.findAll((n) => n.tagName === upper);
    },
    getElementById(id: string) {
      return doc.documentElement.findAll((n) => n.getAttribute("id") === id)[0] ?? null;
    },
    createTreeWalker(root: StubNode) {
      const flat = root.findAll(() => true).slice(1);
      let idx = -1;
      return {
        currentNode: root as StubNode | null,
        nextNode() {
          idx += 1;
          const next = flat[idx] ?? null;
          this.currentNode = next;
          return next;
        },
      };
    },
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      docListeners.get(type)?.delete(cb);
    },
    dispatchEvent(event: Record<string, unknown> & { type: string }) {
      for (const cb of [...(docListeners.get(event.type) ?? [])]) {
        cb(event);
      }
      return !event.defaultPrevented;
    },
    querySelectorAll() {
      return [];
    },
  };

  const docEl = new StubNode("html", doc);
  const headEl = new StubNode("head", doc);
  const bodyEl = new StubNode("body", doc);
  doc.documentElement = docEl;
  doc.head = headEl;
  doc.body = bodyEl;
  doc.activeElement = bodyEl;
  docEl.appendChild(headEl);
  docEl.appendChild(bodyEl);

  const win = {
    document: doc,
    Node: StubNode,
    Element: StubNode,
    HTMLElement: StubNode,
    HTMLIFrameElement: StubIFrame,
    CustomEvent: globalThis.CustomEvent,
    Event: globalThis.Event,
    innerWidth: 1440,
    innerHeight: 900,
    location: { hash: "#/trade" },
    history: { scrollRestoration: "auto" },
    scrollTo: () => {},
    scrollY: 0,
    sessionStorage: { getItem: () => null, setItem: () => {} },
    localStorage: { getItem: () => null, setItem: () => {} },
    getComputedStyle: () => ({
      visibility: "visible",
      animationName: "none",
      paddingRight: "0px",
      marginRight: "0px",
      paddingLeft: "0px",
      marginLeft: "0px",
      paddingTop: "0px",
      marginTop: "0px",
      getPropertyValue: () => "",
    }),
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      windowListeners.get(type)?.delete(cb);
    },
    matchMedia: () => ({
      matches: false,
      media: "",
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
    }),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(16);
      return 1;
    },
    cancelAnimationFrame: () => {},
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  doc.defaultView = win;

  class StubMutationObserver {
    observe() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("Node", StubNode);
  vi.stubGlobal("Element", StubNode);
  vi.stubGlobal("HTMLElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", StubIFrame);
  vi.stubGlobal("MutationObserver", StubMutationObserver);
  vi.stubGlobal("NodeFilter", { SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_SKIP: 3, FILTER_REJECT: 2 });
  vi.stubGlobal("sessionStorage", win.sessionStorage);
  vi.stubGlobal("localStorage", win.localStorage);
  vi.stubGlobal("getComputedStyle", win.getComputedStyle);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  const container = new StubNode("div", doc);
  bodyEl.appendChild(container);
  return { win, doc, bodyEl, container, StubNode };
}

describe("resolveRegistrationTab（共享注册页签解析）", () => {
  it("严格遵循 tab > subkind > channel 显式参数优先级且忽略参数顺序", () => {
    expect(resolveRegistrationTab("?tab=guideline")).toBe("guideline");
    expect(resolveRegistrationTab("?subkind=guideline")).toBe("guideline");
    expect(resolveRegistrationTab("?channel=priority")).toBe("priority");
    expect(resolveRegistrationTab("?channel=innov")).toBe("innovation");
    expect(resolveRegistrationTab("?channel=reg")).toBe("cert");

    // tab 优先于 subkind 和 channel
    expect(resolveRegistrationTab("?tab=cert&subkind=guideline")).toBe("cert");
    expect(resolveRegistrationTab("?subkind=guideline&tab=cert")).toBe("cert");
    expect(resolveRegistrationTab("?tab=innovation&channel=priority")).toBe("innovation");

    // subkind 优先于 channel
    expect(resolveRegistrationTab("?subkind=guideline&channel=reg")).toBe("guideline");
    expect(resolveRegistrationTab("?channel=reg&subkind=priority")).toBe("priority");

    // 无效 tab 回退到 subkind/channel，支持大小写与首尾空格
    expect(resolveRegistrationTab("?tab=unknown&subkind=%20GUIDELINE%20")).toBe("guideline");
    expect(resolveRegistrationTab("?q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141&tab=cert")).toBe("cert");
    expect(resolveRegistrationTab("?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141")).toBe("cert");
  });

  it("支持全部 id 前缀推断：regular:/priority:/reg-priority-/reg-cert-/cert-/gd-/reg-gd-/innov:", () => {
    expect(resolveRegistrationTab("?id=regular:国械注准20213060700")).toBe("regular");
    expect(resolveRegistrationTab("?id=priority:CQZ2400150")).toBe("priority");
    expect(resolveRegistrationTab("?id=reg-priority-spin-mri")).toBe("priority");
    expect(resolveRegistrationTab("?id=reg-cert-umr-jupiter")).toBe("cert");
    expect(resolveRegistrationTab("?id=cert-20223061141")).toBe("cert");
    expect(resolveRegistrationTab("?id=gd-01")).toBe("guideline");
    expect(resolveRegistrationTab("?id=reg-gd-mri-2024")).toBe("guideline");
    expect(resolveRegistrationTab("?id=innov:CQZ2200057")).toBe("innovation");

    // 显式参数仍高于 id 前缀
    expect(resolveRegistrationTab("?tab=cert&id=reg-gd-mri-2024")).toBe("cert");
    expect(resolveRegistrationTab("?subkind=guideline&id=priority:CQZ2400150")).toBe("guideline");
    expect(resolveRegistrationTab("?tab=regular")).toBe("regular");
    expect(resolveRegistrationTab("?tab=all")).toBe("all");
  });

  it("支持 q 注册证号回退与默认 all（全部三通道），接受 URLSearchParams", () => {
    const opts = {
      isValidRegNo: (q: string) => q.startsWith("国械注准"),
      hasInnovationSeedMatch: (q: string) => q === "国械注准20223061141",
    };

    // 有效注册证号且不在创新审批种子中 -> cert
    expect(resolveRegistrationTab(new URLSearchParams({ q: "国械注准20233060001" }), opts)).toBe("cert");
    // 有效注册证号但在创新审批种子中 -> all（可在全部三通道直接命中）
    expect(resolveRegistrationTab(new URLSearchParams({ q: "国械注准20223061141" }), opts)).toBe("all");
    // 普通关键词 -> all
    expect(resolveRegistrationTab("?q=磁共振", opts)).toBe("all");
    // 无 opts 或空查询 -> all
    expect(resolveRegistrationTab("?q=国械注准20233060001")).toBe("all");
    expect(resolveRegistrationTab("")).toBe("all");
  });
});

describe("V3.0 八槽顶栏导航定义与 resolveActiveNavKey", () => {
  it("定义 8 个顶栏槽位、5 个 Disclosure 面板与准确的一期范围真值提示", () => {
    expect(TOP_NAV_SLOTS.map((s) => [s.key, s.label, s.kind])).toEqual([
      ["overview", "总览", "link"],
      ["registration", "注册准入", "link"],
      ["product", "产品", "disclosure"],
      ["enterprise", "企业机构", "disclosure"],
      ["policy", "政策监管", "disclosure"],
      ["ip-standard", "知产标准", "disclosure"],
      ["trade", "进出口贸易", "link"],
      ["report-system", "报告与口径", "disclosure"],
    ]);

    const disclosures = TOP_NAV_SLOTS.filter((s) => s.kind === "disclosure");
    expect(disclosures).toHaveLength(5);

    // 右侧两槽右对齐（right-0）
    expect(disclosures.find((d) => d.key === "ip-standard")?.align).toBe("end");
    expect(disclosures.find((d) => d.key === "report-system")?.align).toBe("end");
    expect(disclosures.find((d) => d.key === "product")?.align).toBe("start");
    expect(disclosures.find((d) => d.key === "enterprise")?.align).toBe("start");
    expect(disclosures.find((d) => d.key === "policy")?.align).toBe("start");

    // 校验各 Disclosure 子项路由与 §2.1 真值表口径（绝不把 06、14-16 误标为一期，23 标「一期部分」）
    const allChildren = disclosures.flatMap((d) => d.children);
    expect(allChildren.map((c) => [c.label, c.href])).toEqual([
      ["产品型号与 UDI", "/products"],
      ["招采与临床装机", "/markets"],
      ["企业研究档案", "/enterprises"],
      ["研发与服务机构", "/institutions"],
      ["产业政策条款", "/policies"],
      ["注册审查指导原则", "/regulation/registrations?tab=guideline"],
      ["官方年报与来源", "/sources"],
      ["国家与行业标准", "/standards"],
      ["技术路线与前沿文献", "/technologies"],
      ["ITEI 研判 · 成果库", "/statistics"],
      ["权威发布 · 深度报告", "/reports"],
      ["V3.0 指标与口径", "/system"],
    ]);

    const policyItem = allChildren.find((c) => c.href === "/policies")!;
    expect(policyItem.description).toContain("23");
    expect(policyItem.description).toContain("一期部分");

    const productsItem = allChildren.find((c) => c.href === "/products")!;
    expect(productsItem.description).toContain("05");
    expect(productsItem.description).not.toMatch(/06.*一期/);

    const enterprisesItem = allChildren.find((c) => c.href === "/enterprises")!;
    expect(enterprisesItem.description).toContain("12");
    expect(enterprisesItem.description).toContain("13");
    expect(enterprisesItem.description).not.toMatch(/14.*一期/);

    const standardsItem = allChildren.find((c) => c.href === "/standards")!;
    expect(standardsItem.description).toContain("非一期");
  });

  it("resolveActiveNavKey 全路径与注册页 query 感知互斥高亮，/search、/__design、/admin*、404 返回 null", () => {
    expect(resolveActiveNavKey("/", "")).toBe("overview");

    // 注册页：仅 guideline 归 policy，其余全部归 registration
    expect(resolveActiveNavKey("/regulation/registrations", "")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=innovation")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=priority")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=cert")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=cert&subkind=guideline")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141&tab=cert")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?id=priority:CQZ2400150")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?id=reg-cert-01")).toBe("registration");
    expect(resolveActiveNavKey("/regulation/registrations", "?tab=guideline")).toBe("policy");
    expect(resolveActiveNavKey("/regulation/registrations", "?subkind=guideline")).toBe("policy");
    expect(resolveActiveNavKey("/regulation/registrations", "?id=gd-01")).toBe("policy");
    expect(resolveActiveNavKey("/regulation/registrations", "?id=reg-gd-mri-2024")).toBe("policy");
    // 独立专页路由：注册证书归 registration，注册审查指导原则归 policy
    expect(resolveActiveNavKey("/regulation/certificates", "")).toBe("registration");
    expect(resolveActiveNavKey("/policies/guidelines", "")).toBe("policy");

    // 其他六域与报告口径
    expect(resolveActiveNavKey("/products", "")).toBe("product");
    expect(resolveActiveNavKey("/products/umr-jupiter", "")).toBe("product");
    expect(resolveActiveNavKey("/markets", "")).toBe("product");
    expect(resolveActiveNavKey("/markets/mri", "")).toBe("product");

    expect(resolveActiveNavKey("/enterprises", "")).toBe("enterprise");
    expect(resolveActiveNavKey("/enterprises/united-imaging", "")).toBe("enterprise");
    expect(resolveActiveNavKey("/institutions", "")).toBe("enterprise");

    expect(resolveActiveNavKey("/policies", "")).toBe("policy");
    expect(resolveActiveNavKey("/sources", "")).toBe("policy");

    expect(resolveActiveNavKey("/standards", "")).toBe("ip-standard");
    expect(resolveActiveNavKey("/technologies", "")).toBe("ip-standard");
    expect(resolveActiveNavKey("/technologies/mri", "")).toBe("ip-standard");

    expect(resolveActiveNavKey("/trade", "")).toBe("trade");
    expect(resolveActiveNavKey("/trade", "?period=2025")).toBe("trade");

    expect(resolveActiveNavKey("/reports", "")).toBe("report-system");
    expect(resolveActiveNavKey("/reports/mdes-2026q3-high-end-imaging-report", "")).toBe("report-system");
    expect(resolveActiveNavKey("/statistics", "")).toBe("report-system");
    expect(resolveActiveNavKey("/statistics/STAT-ENT-UIH-RD-RATIO", "")).toBe("report-system");
    expect(resolveActiveNavKey("/system", "")).toBe("report-system");
    expect(resolveActiveNavKey("/system/38", "")).toBe("report-system");

    // 非业务路由返回 null
    expect(resolveActiveNavKey("/search", "?q=磁共振")).toBeNull();
    expect(resolveActiveNavKey("/__design", "")).toBeNull();
    expect(resolveActiveNavKey("/admin", "")).toBeNull();
    expect(resolveActiveNavKey("/admin/batches", "")).toBeNull();
    expect(resolveActiveNavKey("/not-a-real-route", "")).toBeNull();
    expect(resolveActiveNavKey("/products-unknown", "")).toBeNull();
  });

  it("isNavDestinationCurrent 精确区分注册准入与指导原则，移动端抽屉覆盖全部 14 公开目的地及 /admin", () => {
    expect(isNavDestinationCurrent("/regulation/registrations", "/regulation/registrations", "")).toBe(true);
    expect(isNavDestinationCurrent("/regulation/registrations", "/regulation/registrations", "?tab=guideline")).toBe(false);
    expect(isNavDestinationCurrent("/regulation/registrations?tab=guideline", "/regulation/registrations", "?tab=guideline")).toBe(true);
    expect(isNavDestinationCurrent("/regulation/registrations?tab=guideline", "/regulation/registrations", "?id=reg-gd-mri-2024")).toBe(true);
    expect(isNavDestinationCurrent("/regulation/registrations?tab=guideline", "/regulation/registrations", "?tab=cert&subkind=guideline")).toBe(false);

    const groups = buildMobileDrawerGroups("/regulation/registrations", "?tab=guideline");
    const allItems = groups.flatMap((g) => g.items);
    const hrefs = allItems.map((i) => i.href);
    expect(hrefs).toEqual([
      "/",
      "/regulation/registrations",
      "/products",
      "/markets",
      "/enterprises",
      "/institutions",
      "/policies",
      "/regulation/registrations?tab=guideline",
      "/sources",
      "/standards",
      "/technologies",
      "/trade",
      "/statistics",
      "/reports",
      "/system",
      "/admin",
    ]);
    // 当前仅精确高亮「注册审查指导原则」一项
    expect(allItems.filter((i) => i.current).map((i) => i.href)).toEqual([
      "/regulation/registrations?tab=guideline",
    ]);
  });
});

describe("NavDisclosure（原生 WAI-ARIA Disclosure）", () => {
  it("稳定挂载触发按钮（不因开合与切 query 重挂 DOM）、禁用 role=menu、支持 Escape/移出焦点/外部点击/同路径切 query 关闭与同刻至多一开", async () => {
    const { doc, bodyEl, container } = installDomStub();
    let triggerNavigate: ((to: string) => void) | null = null;

    function Harness() {
      const [openKey, setOpenKey] = useState<string | null>(null);
      const navigate = useNavigate();
      triggerNavigate = navigate;

      return (
        <div>
          <nav aria-label="测试主导航">
            <NavDisclosure
              label="产品"
              heading="二、产品（05–08）"
              align="start"
              open={openKey === "product"}
              onOpenChange={(next) => setOpenKey(next ? "product" : null)}
              items={[
                { href: "/products", label: "产品型号与 UDI", description: "05 真实磁共振 UDI-DI（一期）", icon: IconCertificate },
                { href: "/markets", label: "招采与临床装机", description: "07 政府招采成交（非一期扩展）", icon: IconChartBar },
              ]}
            />
            <NavDisclosure
              label="政策监管"
              heading="四、政策与监管（23–32）"
              align="end"
              open={openKey === "policy"}
              onOpenChange={(next) => setOpenKey(next ? "policy" : null)}
              items={[
                { href: "/policies", label: "产业政策条款", description: "23 产业政策条款（一期部分）", icon: IconScale },
                {
                  href: "/regulation/registrations?tab=guideline",
                  label: "注册审查指导原则",
                  description: "24 现行指导原则（一期）",
                  icon: IconFileText,
                },
              ]}
            />
          </nav>
          <button type="button" id="outside-btn">
            外部按钮
          </button>
        </div>
      );
    }

    const router = createMemoryRouter(
      [
        { path: "/", element: <Harness /> },
        { path: "/regulation/registrations", element: <Harness /> },
      ],
      { initialEntries: ["/regulation/registrations"] },
    );

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(<RouterProvider router={router} />);
    });

    const findTrigger = (label: string) =>
      container.findAll((n) => n.tagName === "BUTTON" && n.getAllText().includes(label))[0]!;

    const productBtnBefore = findTrigger("产品");
    const policyBtnBefore = findTrigger("政策监管");
    const outsideBtn = container.findAll((n) => n.getAttribute("id") === "outside-btn")[0]!;

    expect(productBtnBefore.getAttribute("type")).toBe("button");
    expect(productBtnBefore.getAttribute("aria-expanded")).toBe("false");
    expect(productBtnBefore.getAttribute("aria-controls")).toBeTruthy();
    expect(container.findAll((n) => n.getAttribute("role") === "menu" || n.getAttribute("role") === "menuitem")).toHaveLength(0);

    // 1. 点击展开「产品」，DOM 引用保持不变，渲染语义化 <ul><li><a> 且无 role="menu"
    await act(async () => {
      productBtnBefore.focus();
      productBtnBefore.dispatchEvent({ type: "click", bubbles: true });
    });
    const productBtnAfterOpen = findTrigger("产品");
    expect(productBtnAfterOpen).toBe(productBtnBefore);
    expect(productBtnBefore.getAttribute("aria-expanded")).toBe("true");
    const panelId = productBtnBefore.getAttribute("aria-controls")!;
    const panel = doc.getElementById(panelId) as typeof productBtnBefore | null;
    expect(panel).not.toBeNull();
    expect(panel!.className).toContain("left-0");
    expect(panel!.findAll((n) => n.tagName === "UL")).toHaveLength(1);
    expect(panel!.findAll((n) => n.tagName === "A")).toHaveLength(2);
    expect(container.findAll((n) => n.getAttribute("role") === "menu" || n.getAttribute("role") === "menuitem")).toHaveLength(0);

    // 2. 点击展开右侧「政策监管」，同一时刻至多一开且面板右对齐 right-0
    await act(async () => {
      policyBtnBefore.focus();
      policyBtnBefore.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(productBtnBefore.getAttribute("aria-expanded")).toBe("false");
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("true");
    const policyPanel = doc.getElementById(policyBtnBefore.getAttribute("aria-controls")!) as typeof policyBtnBefore;
    expect(policyPanel.className).toContain("right-0");

    // 3. 焦点进入面板内链接时保持展开；按 Escape 收起并将焦点归还触发按钮
    const firstPolicyLink = policyPanel.findAll((n) => n.tagName === "A")[0]!;
    await act(async () => {
      firstPolicyLink.focus();
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("true");

    await act(async () => {
      firstPolicyLink.dispatchEvent({ type: "keydown", key: "Escape", bubbles: true });
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(policyBtnBefore);
    expect(findTrigger("政策监管")).toBe(policyBtnBefore);

    // 4. 展开后 Tab 移出容器自动收起
    await act(async () => {
      policyBtnBefore.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      outsideBtn.focus();
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("false");

    // 5. 展开后外部点击收起
    await act(async () => {
      productBtnBefore.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(productBtnBefore.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      bodyEl.dispatchEvent({ type: "mousedown", bubbles: true, target: outsideBtn });
    });
    expect(productBtnBefore.getAttribute("aria-expanded")).toBe("false");

    // 6. 同路径切换 query（/regulation/registrations -> ?tab=guideline）自动关闭且触发按钮 DOM 不重挂
    await act(async () => {
      policyBtnBefore.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      triggerNavigate!("/regulation/registrations?tab=guideline");
    });
    expect(policyBtnBefore.getAttribute("aria-expanded")).toBe("false");
    expect(findTrigger("政策监管")).toBe(policyBtnBefore);

    await act(async () => {
      root.unmount();
    });
  });
});

describe("AppHeader / AppFooter / AppShell / AdminShell / useDocumentTitle", () => {
  const renderAppShellHtml = (initialEntry: string) => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [
            { index: true, element: <h1>产业总览</h1>, handle: { title: "产业总览" } },
            { path: "regulation/registrations", element: <h1>注册与准入</h1>, handle: { title: "注册与准入" } },
            { path: "search", element: <h1>全站检索</h1>, handle: { title: "全站检索" } },
            { path: "__design", element: <h1>组件验收</h1>, handle: { title: "组件验收" } },
            { path: "*", element: <h1>页面不存在</h1>, handle: { title: "页面不存在" } },
          ],
        },
      ],
      { initialEntries: [initialEntry] },
    );
    return renderToStaticMarkup(<RouterProvider router={router} />);
  };

  it("AppShell 渲染 V3.0 八槽顶栏与 §2.2 容量类，移除公开 TabBar 与 pb-tabbar，AppFooter 切换 lg:flex", () => {
    const homeHtml = renderAppShellHtml("/");

    // 不再渲染公开 TabBar 与 pb-tabbar
    expect(homeHtml).not.toContain("pb-tabbar");
    const headerMatch = homeHtml.match(/<header\b[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    const outsideHeader = homeHtml.replace(headerMatch![0], "");
    expect(outsideHeader).not.toMatch(/<nav\b[^>]*aria-label="主导航"/);

    // 校验 §2.2 生产容量标准 Tailwind 类
    expect(headerMatch![0]).toContain("mx-auto flex h-14 w-full max-w-content items-center gap-2 px-3 md:px-4 xl:gap-4 xl:px-8");
    expect(headerMatch![0]).toContain("min-w-0 flex-1 truncate title-nav text-brand-navy md:title-header");
    expect(headerMatch![0]).toContain("hidden h-full shrink-0 items-center lg:flex lg:gap-1.5 xl:gap-4");
    expect(headerMatch![0]).toContain("flex shrink-0 items-center gap-0 md:gap-1");
    expect(headerMatch![0]).toContain('aria-label="打开全站导航菜单"');

    // 校验 8 槽文案与唯一高亮
    const navHtml = headerMatch![0].match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/)![0];
    const slotTexts = [...navHtml.matchAll(/<(?:a|button)\b[^>]*>([\s\S]*?)<\/(?:a|button)>/g)].map((m) =>
      m[1]!.replace(/<[^>]+>/g, "").trim(),
    );
    expect(slotTexts).toEqual(["总览", "注册准入", "产品", "企业机构", "政策监管", "知产标准", "进出口贸易", "报告与口径"]);

    // AppFooter 使用 hidden ... lg:flex 而非 md:flex
    const footerMatch = homeHtml.match(/<footer\b[^>]*>/);
    expect(footerMatch).not.toBeNull();
    expect(footerMatch![0]).toContain("hidden");
    expect(footerMatch![0]).toContain("lg:flex");
    expect(footerMatch![0]).not.toContain("md:flex");

    // /regulation/registrations?tab=guideline 仅高亮「政策监管」；?tab=cert&subkind=guideline 仅高亮「注册准入」
    const extractCurrentLabels = (html: string) => {
      const nav = html.match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/)![0];
      return [...nav.matchAll(/<(?:a|button)\b[^>]*aria-current="page"[^>]*>([\s\S]*?)<\/(?:a|button)>/g)].map((m) =>
        m[1]!.replace(/<[^>]+>/g, "").trim(),
      );
    };
    expect(extractCurrentLabels(renderAppShellHtml("/regulation/registrations?tab=guideline"))).toEqual(["政策监管"]);
    expect(extractCurrentLabels(renderAppShellHtml("/regulation/registrations?tab=cert&subkind=guideline"))).toEqual([
      "注册准入",
    ]);

    // /search、/__design、404 顶栏无任何业务高亮
    expect(extractCurrentLabels(renderAppShellHtml("/search?q=磁共振"))).toEqual([]);
    expect(extractCurrentLabels(renderAppShellHtml("/__design"))).toEqual([]);
    expect(extractCurrentLabels(renderAppShellHtml("/not-a-real-route"))).toEqual([]);
  });

  it("窄屏菜单抽屉直达全部 14 公开目的地与 /statistics、/system、/admin，标注 aria-current 并在关闭时焦点归还菜单按钮", async () => {
    const { doc, bodyEl, container } = installDomStub();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [
            { path: "regulation/registrations", element: <h1>注册与准入</h1>, handle: { title: "注册与准入" } },
          ],
        },
      ],
      { initialEntries: ["/regulation/registrations?tab=guideline"] },
    );

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(<RouterProvider router={router} />);
    });

    const menuBtn = container.findAll((n) => n.getAttribute("aria-label") === "打开全站导航菜单")[0]!;
    expect(menuBtn).toBeDefined();
    expect(menuBtn.getAttribute("aria-expanded")).toBe("false");

    // 点击打开菜单抽屉
    await act(async () => {
      menuBtn.focus();
      menuBtn.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(menuBtn.getAttribute("aria-expanded")).toBe("true");

    const drawerNav = bodyEl.findAll((n) => n.tagName === "NAV" && n.getAttribute("aria-label") === "全站导航菜单")[0]!;
    expect(drawerNav).toBeDefined();
    const drawerLinks = drawerNav.findAll((n) => n.tagName === "A");
    const drawerHrefs = drawerLinks.map((a) => a.getAttribute("href"));
    expect(drawerHrefs).toContain("/statistics");
    expect(drawerHrefs).toContain("/system");
    expect(drawerHrefs).toContain("/admin");
    expect(drawerHrefs).toHaveLength(16);

    const currentDrawerLinks = drawerLinks.filter((a) => a.getAttribute("aria-current") === "page");
    expect(currentDrawerLinks.map((a) => a.getAttribute("href"))).toEqual(["/regulation/registrations?tab=guideline"]);

    // 点击关闭按钮，抽屉关闭且焦点回到菜单按钮
    const closeBtn = bodyEl.findAll((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "关闭")[0]!;
    expect(closeBtn).toBeDefined();
    await act(async () => {
      closeBtn.dispatchEvent({ type: "click", bubbles: true });
    });
    expect(menuBtn.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(menuBtn);

    await act(async () => {
      root.unmount();
    });
  });

  it("AppShell 与 AdminShell 的 useDocumentTitle 不重复追加平台名，AdminShell 读取 handle.title 并对齐 max-w-content，#main 跳链兼容 HashRouter", async () => {
    const { win, doc, container } = installDomStub();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // 1. 验证 AppShell 标题与 #main 跳链不改 location.hash
    win.location.hash = "#/trade";
    const pubRouter = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [{ path: "trade", element: <h1>进出口贸易</h1>, handle: { title: "进出口贸易" } }],
        },
      ],
      { initialEntries: ["/trade"] },
    );

    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(<RouterProvider router={pubRouter} />);
    });

    expect(doc.title).toBe("进出口贸易 · ITEI 医疗器械产业数据系统");
    expect(doc.title).not.toContain("医疗器械产业数据平台");

    const skipLink = container.findAll((n) => n.tagName === "A" && n.getAllText().includes("跳到主要内容"))[0]!;
    const mainEl = doc.getElementById("main") as typeof skipLink;
    expect(skipLink).toBeDefined();
    expect(mainEl).toBeDefined();
    let skipPrevented = false;
    await act(async () => {
      const notCancelled = skipLink.dispatchEvent({ type: "click", bubbles: true });
      skipPrevented = !notCancelled;
    });
    expect(skipPrevented).toBe(true);
    expect(doc.activeElement).toBe(mainEl);
    expect(mainEl.scrolledCount).toBeGreaterThan(0);
    expect(win.location.hash).toBe("#/trade");

    // 2. 验证 AdminShell 读取子路由 handle.title、主容器使用 max-w-content、#main 跳链不改 location.hash
    win.location.hash = "#/admin/batches";
    const adminRouter = createMemoryRouter(
      [
        {
          path: "/admin",
          element: <AdminShell />,
          children: [{ path: "batches", element: <h1>导入记录</h1>, handle: { title: "导入记录" } }],
        },
      ],
      { initialEntries: ["/admin/batches"] },
    );

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <RouterProvider router={adminRouter} />
        </QueryClientProvider>,
      );
    });

    expect(doc.title).toBe("导入记录 · 数据后台 · ITEI 医疗器械产业数据系统");
    expect(doc.title).not.toContain("医疗器械产业数据平台");
    const adminShellContainers = container.findAll((n) => n.className.includes("max-w-content"));
    expect(adminShellContainers.length).toBeGreaterThanOrEqual(2); // AppHeader + AdminShell body
    expect(container.findAll((n) => n.className.includes("max-w-7xl"))).toHaveLength(0);

    const adminSkip = container.findAll((n) => n.tagName === "A" && n.getAllText().includes("跳到主要内容"))[0]!;
    const adminMain = doc.getElementById("main") as typeof adminSkip;
    let adminSkipPrevented = false;
    await act(async () => {
      const notCancelled = adminSkip.dispatchEvent({ type: "click", bubbles: true });
      adminSkipPrevented = !notCancelled;
    });
    expect(adminSkipPrevented).toBe(true);
    expect(doc.activeElement).toBe(adminMain);
    expect(adminMain.scrolledCount).toBeGreaterThan(0);
    expect(win.location.hash).toBe("#/admin/batches");

    // 3. 验证 useDocumentTitle 即使被传入平台名或完整后缀也不重复拼接
    function TitleProbe({ value }: { value: string | undefined }) {
      useDocumentTitle(value);
      return null;
    }
    await act(async () => {
      root.render(<TitleProbe value="产业总览 · 医疗器械产业数据平台" />);
    });
    expect(doc.title).toBe("产业总览 · ITEI 医疗器械产业数据系统");

    await act(async () => {
      root.render(<TitleProbe value="ITEI 医疗器械产业数据系统" />);
    });
    expect(doc.title).toBe("ITEI 医疗器械产业数据系统");

    await act(async () => {
      root.unmount();
    });
  });
});
