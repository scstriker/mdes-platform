import { expect, test } from "@playwright/test";
import { useTheme } from "./support";

const EXPECTED_TOP_NAV_LABELS: (string | RegExp)[] = [
  /^总览$/,
  /^报告与统计$/,
  /^注册准入$/,
  /^产品与采购/,
  /^企业与机构/,
  /^政策监管/,
  /^知识产权/,
  /^进出口贸易$/,
  /^SWG26 工作组/,
];

/** 阶段 5 九槽两行顶栏、原生 Disclosure、6 视口容量、常驻搜索、窄屏抽屉、路由高亮与主题 */
test.describe("外框 · 桌面", () => {
  test("页眉按阶段 5 展示九槽两级顶栏与 query 感知互斥高亮，支持原生 Disclosure 键盘交互；/search、/__design 与 404 无业务高亮", async ({
    page,
  }) => {
    const headerNav = page.getByRole("banner").getByRole("navigation", { name: "主导航" });
    const headerNavCurrent = headerNav.locator("[aria-current=page]");

    await page.goto("/");
    await expect(headerNav.locator("a, button")).toHaveText(EXPECTED_TOP_NAV_LABELS);
    await expect(headerNavCurrent).toHaveText("总览");
    await expect(headerNav.locator('[role="menu"], [role="menuitem"]')).toHaveCount(0);

    // 原生 Disclosure 交互：展开 -> Tab 移入 -> Escape 收起并焦点归还触发按钮
    const productTrigger = headerNav.getByRole("button", { name: "产品与采购" });
    await expect(productTrigger).toHaveAttribute("aria-expanded", "false");
    await productTrigger.click();
    await expect(productTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(headerNav.locator('[role="menu"], [role="menuitem"]')).toHaveCount(0);

    const productPanelId = await productTrigger.getAttribute("aria-controls");
    expect(productPanelId).toBeTruthy();
    const productPanel = page.locator(`#${productPanelId!}`);
    await expect(productPanel).toBeVisible();
    await expect(productPanel.getByRole("link", { name: "产品型号与唯一标识" })).toBeVisible();
    await expect(productPanel.getByRole("link", { name: "采购成交与临床启用" })).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(productPanel.getByRole("link", { name: "产品型号与唯一标识" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(productTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(productPanel).toHaveCount(0);
    await expect(productTrigger).toBeFocused();

    // 同刻至多一开：展开「产品与采购」再点击「注册准入」，前者自动关闭；点击指导原则进入 ?tab=guideline 且唯一高亮「注册准入」
    await productTrigger.click();
    await expect(productTrigger).toHaveAttribute("aria-expanded", "true");
    const regTrigger = headerNav.getByRole("button", { name: "注册准入" });
    await regTrigger.click();
    await expect(productTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(regTrigger).toHaveAttribute("aria-expanded", "true");

    await headerNav.getByRole("link", { name: "注册审查指导原则" }).click();
    await expect(page).toHaveURL(/\/regulation\/registrations\?tab=guideline/);
    await expect(regTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(headerNavCurrent).toHaveText("注册准入");

    // 报告与统计下拉展示 6 项一期直达入口
    const reportsStatsTrigger = headerNav.getByRole("button", { name: "报告与统计" });
    await reportsStatsTrigger.click();
    await expect(headerNav.getByRole("link", { name: "2025医疗器械注册报告" })).toHaveAttribute(
      "href",
      "/reports/mdes-2025-medical-device-registration-report",
    );
    await expect(headerNav.getByRole("link", { name: "2025医疗器械进出口分析报告" })).toHaveAttribute(
      "href",
      "/reports/mdes-2025-medical-device-trade-report",
    );
    await expect(headerNav.getByRole("link", { name: "研究报告目录" })).toHaveAttribute("href", "/reports");
    await expect(headerNav.getByRole("link", { name: "统计成果库" })).toHaveAttribute("href", "/statistics");
    await expect(headerNav.getByRole("link", { name: "企业名录（275 家）" })).toHaveAttribute(
      "href",
      "/statistics/STAT-ENT-BENCHMARK-POOL",
    );
    await expect(headerNav.getByRole("link", { name: "指标与统计口径" })).toHaveAttribute("href", "/system");
    await page.keyboard.press("Escape");

    // 知识产权下拉展示并列的论文、专利、标准
    const ipTrigger = headerNav.getByRole("button", { name: "知识产权" });
    await ipTrigger.click();
    await expect(headerNav.getByRole("link", { name: "论文" })).toBeVisible();
    await expect(headerNav.getByRole("link", { name: "专利" })).toBeVisible();
    await expect(headerNav.getByRole("link", { name: "标准" })).toBeVisible();
    await headerNav.getByRole("link", { name: "论文" }).click();
    await expect(page).toHaveURL(/\/papers$/);
    await expect(headerNavCurrent).toContainText("知识产权");

    await page.goto("/trade");
    await expect(headerNavCurrent).toHaveText("进出口贸易");

    await page.goto("/swg26");
    await expect(headerNavCurrent).toContainText("SWG26 工作组");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("全国医疗装备产业与应用标准化工作组正在建设中");

    await page.goto("/swg26?preview=1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("全国医疗装备产业与应用标准化工作组");

    await page.goto("/markets");
    await expect(headerNavCurrent).toContainText("产品与采购");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("采购成交与临床启用正在建设中");

    await page.goto("/markets?preview=1");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("品类市场");

    await page.goto("/system");
    await expect(headerNavCurrent).toHaveText("报告与统计");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("指标目录");

    // /search、/__design 与未知路径无任何业务高亮
    await page.goto("/search?q=磁共振");
    await expect(headerNavCurrent).toHaveCount(0);

    await page.goto("/__design");
    await expect(headerNavCurrent).toHaveCount(0);

    await page.goto("/no-such-page");
    await expect(headerNavCurrent).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("页面不存在");
  });

  test("6 视口（1440/1280/1200/1024/768/390）× 浅深主题顶栏容量零截断、零换行、零碰撞、零溢出", async ({
    page,
  }) => {
    const viewports = [
      { width: 1440, height: 900, desktop: true },
      { width: 1280, height: 900, desktop: true },
      { width: 1200, height: 900, desktop: true },
      { width: 1024, height: 768, desktop: true },
      { width: 768, height: 900, desktop: false },
      { width: 390, height: 844, desktop: false },
    ] as const;

    for (const theme of ["light", "dark"] as const) {
      await useTheme(page, theme);
      await page.goto("/");
      await page.waitForLoadState("networkidle");

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const label = `${vp.width}px/${theme}`;

        const report = await page.evaluate((isDesktop) => {
          const header = document.querySelector("header")!;
          const row = header.firstElementChild as HTMLElement;
          const logo = row.children[0] as HTMLElement;
          const title = row.children[1] as HTMLElement;
          const searchForm = header.querySelector('form[role="search"]') as HTMLElement;
          const nav = header.querySelector('nav[aria-label="主导航"]') as HTMLElement;
          const actions = row.lastElementChild as HTMLElement;
          const menuBtn = header.querySelector('button[aria-label="打开全站导航菜单"]') as HTMLElement;
          const footer = document.querySelector("footer") as HTMLElement;

          const rect = (el: Element) => {
            const r = el.getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
          };

          const titleRange = document.createRange();
          titleRange.selectNodeContents(title);
          const titleTextRect = titleRange.getBoundingClientRect();

          const navItems = isDesktop
            ? [...nav.querySelectorAll(":scope > a, :scope > div > button")].map((el) => rect(el))
            : [];

          return {
            docScrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            headerHeight: rect(header).height,
            logoRect: rect(logo),
            titleRect: rect(title),
            titleScrollWidth: title.scrollWidth,
            titleClientWidth: title.clientWidth,
            titleTextRight: titleTextRect.right,
            searchVisible: Boolean(searchForm && getComputedStyle(searchForm).display !== "none"),
            searchRect: rect(searchForm),
            navVisible: nav.offsetParent !== null && getComputedStyle(nav).display !== "none",
            navRect: rect(nav),
            navItems,
            actionsRect: rect(actions),
            menuBtnVisible: getComputedStyle(menuBtn).display !== "none",
            menuBtnRect: rect(menuBtn),
            footerVisible: getComputedStyle(footer).display !== "none",
          };
        }, vp.desktop);

        expect(report.docScrollWidth, `${label} 零横向溢出`).toBeLessThanOrEqual(vp.width);
        expect(report.titleScrollWidth, `${label} 标题零截断(scrollWidth)`).toBeLessThanOrEqual(
          report.titleClientWidth + 1,
        );
        expect(report.titleTextRight, `${label} 标题文本未超出容器`).toBeLessThanOrEqual(report.titleRect.right + 1);
        expect(report.titleRect.height, `${label} 标题单行无换行`).toBeLessThanOrEqual(32);
        expect(report.logoRect.right, `${label} 标志与标题无碰撞`).toBeLessThanOrEqual(report.titleRect.left + 1);
        expect(report.actionsRect.right, `${label} 右侧工具区未出视口`).toBeLessThanOrEqual(vp.width + 1);
        expect(report.searchVisible, `${label} 常驻全站搜索框可见`).toBe(true);
        expect(report.searchRect.right, `${label} 搜索框未出视口`).toBeLessThanOrEqual(vp.width + 1);

        if (vp.desktop) {
          expect(report.headerHeight, `${label} 桌面两行页眉紧凑高度 <= 104px`).toBeLessThanOrEqual(104);
          expect(report.navVisible, `${label} 桌面主导航可见`).toBe(true);
          expect(report.menuBtnVisible, `${label} 桌面菜单按钮隐藏`).toBe(false);
          expect(report.footerVisible, `${label} 桌面页脚可见`).toBe(true);
          expect(report.titleRect.right, `${label} 标题与搜索框无碰撞`).toBeLessThanOrEqual(report.searchRect.left + 1);
          expect(report.searchRect.right, `${label} 搜索框与工具区无碰撞`).toBeLessThanOrEqual(report.actionsRect.left + 1);
          expect(report.navItems, `${label} 9 槽完整渲染`).toHaveLength(9);
          const firstTop = report.navItems[0]!.top;
          for (let i = 0; i < report.navItems.length; i += 1) {
            const cur = report.navItems[i]!;
            expect(cur.height, `${label} 槽位 ${i} 单行无换行`).toBeLessThanOrEqual(40);
            expect(Math.abs(cur.top - firstTop), `${label} 槽位 ${i} 与首槽同行`).toBeLessThanOrEqual(4);
            if (i > 0) {
              expect(report.navItems[i - 1]!.right, `${label} 槽位 ${i - 1}/${i} 无碰撞`).toBeLessThanOrEqual(
                cur.left + 1,
              );
            }
          }
        } else {
          expect(report.navVisible, `${label} 窄屏桌面导航隐藏`).toBe(false);
          expect(report.menuBtnVisible, `${label} 窄屏菜单按钮可见`).toBe(true);
          expect(report.menuBtnRect.width, `${label} 菜单按钮 40px 触控宽`).toBeGreaterThanOrEqual(39);
          expect(report.menuBtnRect.height, `${label} 菜单按钮 40px 触控高`).toBeGreaterThanOrEqual(39);
          expect(report.footerVisible, `${label} 窄屏页脚隐藏`).toBe(false);
          expect(report.titleRect.right, `${label} 标题与工具区无碰撞`).toBeLessThanOrEqual(
            report.actionsRect.left + 1,
          );
        }
      }
    }
  });

  test("页脚对齐 1200px 主轴、右段文字不被斜切装饰遮住，且公开页脚不含 /admin", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.locator('a[href="/admin"]')).toHaveCount(0);
    await expect(footer.getByRole("link", { name: "研究报告" })).toBeVisible();
    const deco = await footer.locator("[aria-hidden=true]").first().boundingBox();
    const textRight = await footer.locator("span").last().evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return r.getBoundingClientRect().right;
    });
    expect(textRight).toBeLessThanOrEqual(deco!.x + 0.5);
  });

  test("全站公共页常驻页眉搜索框（输入名称、主题或编号），/ 快捷键聚焦、Escape 收起建议面板", async ({
    page,
  }) => {
    await page.goto("/markets");
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.locator('form[role="search"]')).toHaveCount(1);

    const searchInput = page.getByRole("banner").getByRole("combobox", { name: "检索关键词" });
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toHaveAttribute("placeholder", "输入名称、主题或编号");

    await page.keyboard.press("/");
    await expect(searchInput).toBeFocused();
    await expect(searchInput).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("listbox", { name: "搜索建议" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(searchInput).toHaveAttribute("aria-expanded", "false");
    await expect(searchInput).toBeFocused();
  });

  test("宽屏由文档滚动，滚动条在视口右缘，仅第 2 行导航栏吸顶", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.goto("/__design?theme=light");
    await page.getByRole("heading", { level: 1, name: "组件验收" }).waitFor();
    await page.waitForLoadState("networkidle");
    const innerScrollers = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((el) => {
        const s = getComputedStyle(el);
        return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 300;
      }).length,
    );
    expect(innerScrollers).toBe(0);
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
    const navRowTop = (await page.locator('header nav[aria-label="主导航"]').first().boundingBox())!.y;
    expect(Math.abs(navRowTop)).toBeLessThanOrEqual(2);
  });
});

test.describe("外框 · 窄屏", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("窄屏无底部 TabBar，顶栏菜单抽屉直达全站 14 公开目的地与 /statistics、/system、/admin，关闭焦点归还", async ({
    page,
  }) => {
    await page.goto("/");
    // 公开门户移除底部 TabBar：无障碍树中无可见「主导航」，DOM 仅保留页眉内 1 个隐藏的桌面 <nav>，页脚在 <1024px 隐藏
    await expect(page.getByRole("navigation", { name: "主导航" })).toHaveCount(0);
    await expect(page.locator('nav[aria-label="主导航"]')).toHaveCount(1);
    await expect(page.locator('nav[aria-label="主导航"]')).toBeHidden();
    await expect(page.getByRole("contentinfo")).toBeHidden();
    expect(await page.evaluate(() => window.innerWidth)).toBe(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const menuBtn = page.getByRole("banner").getByRole("button", { name: "打开全站导航菜单" });
    const menuBtnDom = page.locator('header button[aria-label="打开全站导航菜单"]');
    await expect(menuBtn).toBeVisible();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "false");

    // 打开菜单抽屉并校验完整目的地与当前项标注（模态 Sheet 展开时背景 header 置 aria-hidden，用 DOM 定位验触发器属性）
    await menuBtn.tap();
    await expect(menuBtnDom).toHaveAttribute("aria-expanded", "true");
    const drawerNav = page.getByRole("navigation", { name: "全站导航菜单" });
    await expect(drawerNav).toBeVisible();
    await expect(drawerNav.locator("[aria-current=page]")).toContainText("总览");
    await expect(drawerNav.getByRole("link", { name: "统计成果库" })).toHaveAttribute("href", "/statistics");
    await expect(drawerNav.getByRole("link", { name: "指标与统计口径" })).toHaveAttribute("href", "/system");
    await expect(drawerNav.getByRole("link", { name: "论文" })).toHaveAttribute("href", "/papers");
    await expect(drawerNav.getByRole("link", { name: "专利" })).toHaveAttribute("href", "/patents");
    await expect(drawerNav.getByRole("link", { name: "SWG26 工作组" })).toHaveAttribute("href", "/swg26");
    await expect(drawerNav.getByRole("link", { name: "数据管理" })).toHaveAttribute("href", "/admin");

    // Escape 关闭并归还焦点至菜单按钮
    await page.keyboard.press("Escape");
    await expect(drawerNav).toBeHidden();
    await expect(menuBtn).toHaveAttribute("aria-expanded", "false");
    await expect(menuBtn).toBeFocused();

    // 通过抽屉直达 /trade、/system、/statistics 与 /admin
    await menuBtn.tap();
    await expect(drawerNav).toBeVisible();
    await drawerNav.getByRole("link", { name: "进出口贸易" }).tap();
    await expect(page).toHaveURL(/\/trade$/);
    await expect(drawerNav).toBeHidden();

    await menuBtn.tap();
    await expect(drawerNav).toBeVisible();
    await expect(drawerNav.locator("[aria-current=page]")).toContainText("进出口贸易");
    await drawerNav.getByRole("link", { name: "指标与统计口径" }).tap();
    await expect(page).toHaveURL(/\/system$/);
    await expect(drawerNav).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("指标目录");

    await menuBtn.tap();
    await expect(drawerNav).toBeVisible();
    await drawerNav.getByRole("link", { name: "统计成果库" }).tap();
    await expect(page).toHaveURL(/\/statistics$/);
    await expect(drawerNav).toBeHidden();

    await menuBtn.tap();
    await expect(drawerNav).toBeVisible();
    await drawerNav.getByRole("link", { name: "数据管理" }).tap();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(drawerNav).toBeHidden();
  });

  test("观测值页：窄屏只露出「指标」，其余条件收进「更多条件」", async ({ page }) => {
    await page.goto("/observations");
    await expect(page.getByLabel("起始期间")).toBeHidden();
    await page.getByRole("button", { name: /更多条件/ }).tap();
    await expect(page.getByLabel("起始期间")).toBeVisible();
  });

  test("底部无常驻 TabBar 遮挡：滚到底部时主体区完整可见且无固定底栏", async ({ page }) => {
    await page.goto("/system");
    await expect(page.getByRole("heading", { name: /指标目录/ })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const fixedBottomNavs = await page.evaluate(
      () =>
        [...document.querySelectorAll("nav")].filter((el) => {
          const s = getComputedStyle(el);
          return s.display !== "none" && s.position === "fixed";
        }).length,
    );
    expect(fixedBottomNavs).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("窄屏核心页面 390px 零横向溢出（含型号详情、市场、贸易与报告）", async ({ page }) => {
    for (const route of ["/products/umr-jupiter", "/markets", "/trade", "/reports"]) {
      await page.goto(route);
      await expect(page.locator("main h1")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `${route} scrollWidth=${scrollWidth}`).toBeLessThanOrEqual(390);
    }
  });
});

test.describe("主题", () => {
  test("深色主题：页眉不放彩色标志，改用文字 ITEI；刷新后保持", async ({ page }) => {
    await useTheme(page, "dark");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("header img[alt=ITEI]")).toBeHidden();
    await expect(page.locator("header .itei-logo-text")).toBeVisible();
  });

  test("主题菜单（原生 Disclosure）切换并持久化", async ({ page }) => {
    await page.goto("/");
    const themeBtn = page.getByRole("button", { name: /主题/ });
    await themeBtn.click();
    await expect(page.locator('[role="menu"], [role="menuitemradio"]')).toHaveCount(0);
    await page.getByRole("button", { name: "深色" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await themeBtn.click();
    await page.getByRole("button", { name: "跟随系统" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  });
});
