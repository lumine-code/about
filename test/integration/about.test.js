const { describe, beforeEach, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const AboutView = require("../../lib/about-view");

describe("About", () => {
  let workspaceElement;

  beforeEach(async () => {
    workspaceElement = lumine.views.getView(lumine.workspace);
    lumine.config.set("about.showOnStartup", false);
    await lumine.packages.activatePackage("about");
  });

  describe("introduction", () => {
    it("opens projects, files and personal configuration through workspace commands", async (t) => {
      const item = await lumine.workspace.open("lumine://about");
      t.mock.method(lumine.commands, "dispatch", () => {});
      const actions = item.element.querySelectorAll(".about-introduction-action");
      assert.equal(actions.length, 12);
      for (const index of [0, 1, 2, 8, 9, 10, 11]) actions[index].click();
      assert.deepEqual(
        lumine.commands.dispatch.mock.calls.map((call) => call.arguments),
        [
          [workspaceElement, "application:open-folder"],
          [workspaceElement, "application:open-file"],
          [workspaceElement, "application:new-file"],
          [workspaceElement, "application:open-your-keymap"],
          [workspaceElement, "application:open-your-stylesheet"],
          [workspaceElement, "application:open-your-snippets"],
          [workspaceElement, "application:open-your-init-script"],
        ],
      );
    });

    it("opens the package installer and themes without requesting pane splits", async (t) => {
      const item = await lumine.workspace.open("lumine://about");
      t.mock.method(lumine.workspace, "open", async () => ({}));
      const actions = item.element.querySelectorAll(".about-introduction-action");
      for (const index of [4, 5, 6, 7]) actions[index].click();
      assert.deepEqual(
        lumine.workspace.open.mock.calls.map((call) => call.arguments),
        [
          ["lumine://config/install", { fallbackToTextEditor: false }],
          ["lumine://config/themes", { fallbackToTextEditor: false }],
          ["lumine://config", { fallbackToTextEditor: false }],
          ["lumine://config/keybindings", { fallbackToTextEditor: false }],
        ],
      );
    });

    it("opens settings with a substitute URI opener and reports when none is available", async (t) => {
      const { workspace, packages } = lumine;
      const settingsWereActive = packages.isPackageActive("settings-view");
      await packages.deactivatePackage("settings-view");
      const wasDisabled = packages.isPackageDisabled.bind(packages);
      const disabled = t.mock.method(
        packages,
        "isPackageDisabled",
        (name) => name === "settings-view" || wasDisabled(name),
      );
      const uri = "lumine://config/install";
      const substitute = document.createElement("div");
      substitute.getURI = () => uri;
      const opener = workspace.addOpener((candidate) =>
        candidate === uri ? substitute : undefined,
      );
      try {
        globalThis.attachToDOM(workspaceElement);
        const item = await workspace.open("lumine://about");
        const button = item.element.querySelectorAll(".about-introduction-action")[4];
        const openSettings = t.mock.method(item, "openSettings");
        const warning = t.mock.method(lumine.notifications, "addWarning", () => {});

        button.click();
        assert.equal(await openSettings.mock.calls.at(-1).result, substitute);
        assert.notEqual(workspace.paneForItem(substitute), undefined);
        assert.equal(warning.mock.callCount(), 0);

        opener.dispose();
        await workspace.paneForItem(substitute).destroyItem(substitute);
        const items = workspace.getPaneItems();
        button.click();
        assert.equal(await openSettings.mock.calls.at(-1).result, undefined);
        assert.deepEqual(workspace.getPaneItems(), items);
        assert.deepEqual(
          warning.mock.calls.map((call) => call.arguments),
          [
            [
              "Settings are unavailable.",
              {
                window: workspace.getMainWindow(),
              },
            ],
          ],
        );
      } finally {
        opener.dispose();
        await workspace.paneForItem(substitute)?.destroyItem(substitute);
        disabled.mock.restore();
        if (settingsWereActive) await packages.activatePackage("settings-view");
      }
    });

    it("releases its configuration observer on close", async (t) => {
      const item = await lumine.workspace.open("lumine://about");
      await lumine.workspace.paneForItem(item).destroyItem(item);
      t.mock.method(item, "update", () => {});
      lumine.config.set("about.showOnStartup", true);
      assert.equal(item.update.mock.callCount(), 0);
    });
  });

  describe("startup", () => {
    it("opens About by default", async () => {
      await lumine.packages.deactivatePackage("about");
      lumine.config.unset("about.showOnStartup");

      await lumine.packages.activatePackage("about");

      assert.equal(lumine.workspace.getActivePaneItem().getURI(), "lumine://about");
    });

    it("stores the startup checkbox preference", async () => {
      lumine.config.set("about.showOnStartup", true);
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      const checkbox = workspaceElement.querySelector(".about-startup .input-checkbox");
      assert.equal(checkbox.checked, true);

      checkbox.checked = false;
      checkbox.dispatchEvent(new Event("change", { bubbles: true }));

      assert.equal(lumine.config.get("about.showOnStartup"), false);
    });
  });

  it("deserializes correctly", () => {
    let deserializedAboutView = lumine.deserializers.deserialize({
      deserializer: "AboutView",
      uri: "lumine://about",
    });

    assert.ok(deserializedAboutView);
  });

  it("reuses the model created for restore when activation follows", async () => {
    await lumine.packages.deactivatePackage("about");
    const main = lumine.packages.getLoadedPackage("about").mainModule;
    const restored = main.deserializeAboutView({ uri: "lumine://about" });
    const restoredModel = main.model;

    await main.activate();

    assert.equal(main.model, restoredModel);
    assert.equal(main.model.views.aboutView, restored);
    main.deactivate();
  });

  it("uses the mode-appropriate Lumine logo", async () => {
    await lumine.workspace.open("lumine://about");
    globalThis.attachToDOM(workspaceElement);
    const logo = workspaceElement.querySelector(".about-logo");

    // `--test` forces devMode on (parse-command-line.js), so every spec run
    // is a dev-mode run and the dev-colored mark is genuinely what's shown.
    assert.equal(logo.tagName, "IMG");
    assert.match(logo.src.replace(/\\/g, "/"), /\/resources\/app-icons\/lumine-dev\.svg$/);
  });

  it("picks the logo file for each mode, safe outranking dev", () => {
    assert.equal(AboutView.resolveLogoFile({ devMode: false, safeMode: false }), "lumine.svg");
    assert.equal(AboutView.resolveLogoFile({ devMode: true, safeMode: false }), "lumine-dev.svg");
    assert.equal(AboutView.resolveLogoFile({ devMode: false, safeMode: true }), "lumine-safe.svg");
    assert.equal(AboutView.resolveLogoFile({ devMode: true, safeMode: true }), "lumine-safe.svg");
  });

  describe("when the About view is opened", () => {
    it("shows the About Lumine view", async () => {
      // Attaching the workspaceElement to the DOM is required to allow the
      // `toBeVisible()` matchers to work. Anything testing visibility or focus
      // requires that the workspaceElement is on the DOM. Tests that attach the
      // workspaceElement to the DOM are generally slower than those off DOM.
      globalThis.attachToDOM(workspaceElement);

      assert.ok(!(workspaceElement.querySelector(".about") instanceof HTMLElement));
      await lumine.workspace.open("lumine://about");

      let aboutElement = workspaceElement.querySelector(".about");
      assert.ok(aboutElement.offsetWidth !== 0 || aboutElement.offsetHeight !== 0);
    });
  });

  describe("when the About view is already open in another pane", () => {
    it("activates the existing view instead of adding a duplicate", async () => {
      const item = await lumine.workspace.open("lumine://about", { split: "left" });
      const aboutPane = lumine.workspace.paneForItem(item);
      const otherPane = aboutPane.splitRight();
      assert.equal(lumine.workspace.getActivePane(), otherPane);

      const reopened = await lumine.workspace.open("lumine://about");
      assert.equal(reopened, item);
      assert.equal(lumine.workspace.getActivePane(), aboutPane);
      assert.equal(lumine.workspace.getPaneItems().filter((i) => i === item).length, 1);
    });
  });

  describe("when the About view is reopened after being destroyed", () => {
    it("creates a fresh view", async () => {
      const item = await lumine.workspace.open("lumine://about");
      const pane = lumine.workspace.paneForItem(item);
      pane.destroyItem(item);
      assert.equal(item.isDestroyed(), true);

      const reopened = await lumine.workspace.open("lumine://about");
      assert.notEqual(reopened, item);
      assert.equal(reopened.isDestroyed(), false);
      assert.equal(reopened.getURI(), "lumine://about");
    });
  });

  describe("when the Lumine version number is clicked", () => {
    it("copies the version number to the clipboard", async () => {
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      let aboutElement = workspaceElement.querySelector(".about");
      let versionContainer = aboutElement.querySelector(".lumine");
      versionContainer.click();
      assert.equal(lumine.clipboard.read(), lumine.application.getVersion());
    });
  });

  describe("the additional version numbers", () => {
    it("are shown by default", async () => {
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      let aboutElement = workspaceElement.querySelector(".about");
      assert.ok(
        aboutElement.querySelector(".electron").offsetWidth !== 0 ||
          aboutElement.querySelector(".electron").offsetHeight !== 0,
      );
      assert.ok(
        aboutElement.querySelector(".chrome").offsetWidth !== 0 ||
          aboutElement.querySelector(".chrome").offsetHeight !== 0,
      );
      assert.ok(
        aboutElement.querySelector(".node").offsetWidth !== 0 ||
          aboutElement.querySelector(".node").offsetHeight !== 0,
      );
    });
  });

  it("makes every version copy control focusable and names the version it copies", async () => {
    const item = await lumine.workspace.open("lumine://about");
    globalThis.attachToDOM(workspaceElement);
    const controls = item.element.querySelectorAll(".about-version-container");
    assert.equal(controls.length, 4);
    for (const control of controls) {
      assert.equal(control.tagName, "BUTTON");
      assert.ok(
        control
          .getAttribute("aria-label")
          .includes(control.querySelector(".about-version").textContent),
      );
      control.focus();
      assert.equal(document.activeElement, control);
      control.click();
      assert.equal(lumine.clipboard.read(), control.querySelector(".about-version").textContent);
    }
  });

  it("confirms copies with one temporary tooltip and cleans it up on close", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const item = await lumine.workspace.open("lumine://about");
    globalThis.attachToDOM(workspaceElement);
    const buttons = item.element.querySelectorAll(".about-version-container");
    for (const button of buttons) {
      button.click();
      assert.equal(lumine.clipboard.read(), button.querySelector(".about-version").textContent);
      assert.equal(document.querySelectorAll(".about-copy-feedback").length, 1);
      assert.equal(document.querySelector(".about-copy-feedback").textContent, "Copied");
    }
    t.mock.timers.tick(1600);
    assert.equal(document.querySelector(".about-copy-feedback"), null);
    assert.equal(buttons[3].title, "Copy Node.js version");
    buttons[0].click();
    await lumine.workspace.paneForItem(item).destroyItem(item);
    assert.equal(document.querySelector(".about-copy-feedback"), null);
    assert.equal(lumine.tooltips.findTooltips(buttons[0]).length, 0);
  });

  it("keeps the full view within a narrow split pane", async () => {
    const item = await lumine.workspace.open("lumine://about");
    const root = item.element;
    root.style.cssText = "width: 320px; height: 700px; flex: none;";
    globalThis.attachToDOM(root);
    assert.equal(root.getBoundingClientRect().width, 320);
    assert.ok(root.scrollWidth <= root.clientWidth);
    assert.equal(
      getComputedStyle(root.querySelector(".about-introduction-actions")).gridTemplateColumns.split(
        " ",
      ).length,
      1,
    );
    assert.equal(
      getComputedStyle(root.querySelector(".about-header-info")).gridTemplateColumns.split(" ")
        .length,
      1,
    );
    assert.equal(
      getComputedStyle(root.querySelector(".about-actions")).gridTemplateColumns.split(" ").length,
      1,
    );
    for (const cell of root.querySelectorAll(".about-grid > *")) {
      assert.equal(getComputedStyle(cell).borderLeftWidth, "0px");
    }
    assert.ok(
      root.querySelector(".about-startup-label").getBoundingClientRect().right <=
        root.getBoundingClientRect().right,
    );
  });

  it("aligns the logo divider with the version and resource columns", async () => {
    const item = await lumine.workspace.open("lumine://about");
    const root = item.element;
    globalThis.attachToDOM(root);
    for (const [width, column] of [
      [1200, 3],
      [680, 1],
    ]) {
      root.style.cssText = `width: ${width}px; height: 1000px; flex: none;`;
      const logo = root.querySelector(".about-homepage").getBoundingClientRect().left;
      for (const selector of [".about-version-container", ".about-actions > *"]) {
        const cell = root.querySelectorAll(selector)[column].getBoundingClientRect().left;
        assert.ok(Math.abs(logo - cell) < 1);
      }
    }
  });

  it("shares one border with the footer in short panes and retains the gap in tall panes", async () => {
    const item = await lumine.workspace.open("lumine://about");
    const root = item.element;
    globalThis.attachToDOM(root);
    for (const width of [1200, 680]) {
      root.style.cssText = `width: ${width}px; height: 350px; flex: none;`;
      const lastRow = root.querySelector(".about-introduction-actions").getBoundingClientRect();
      const footer = root.querySelector(".about-footer").getBoundingClientRect();
      assert.ok(Math.abs(footer.top - (lastRow.bottom - 1)) < 0.0005);
    }
    root.style.cssText = "width: 1200px; height: 1800px; flex: none;";
    const lastRow = root.querySelector(".about-introduction-actions").getBoundingClientRect();
    const footer = root.querySelector(".about-footer").getBoundingClientRect();
    assert.ok(footer.top > lastRow.bottom + 20);
    assert.ok(Math.abs(footer.bottom - root.getBoundingClientRect().bottom) < 0.0005);
  });

  it("uses the same labels, spacing and first-line icons across all tile groups", async () => {
    const item = await lumine.workspace.open("lumine://about");
    const root = item.element;
    root.style.cssText = "width: 1200px; height: 1000px; flex: none;";
    globalThis.attachToDOM(root);
    const selectors = [
      [".about-version-container", ".about-version-name", ".about-copy-version"],
      [".about-action", ".about-resource-label", ".about-resource-arrow"],
      [".about-introduction-action", ".about-introduction-title", ".about-introduction-arrow"],
    ];
    const treatments = selectors.map(([tileSelector, labelSelector, iconSelector]) => {
      const tile = root.querySelector(tileSelector);
      const label = tile.querySelector(labelSelector);
      const icon = tile.querySelector(iconSelector);
      const labelStyle = getComputedStyle(label);
      const tileStyle = getComputedStyle(tile);
      const labelRect = label.getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      assert.ok(Math.abs(labelRect.top - iconRect.top) < 1);
      return [
        labelStyle.fontSize,
        labelStyle.fontWeight,
        labelStyle.color,
        tileStyle.paddingTop,
        tileStyle.paddingBottom,
        tileStyle.columnGap,
        getComputedStyle(icon).color,
      ];
    });
    assert.deepEqual(treatments[1], treatments[0]);
    assert.deepEqual(treatments[2], treatments[0]);
  });

  describe("when the Electron version number is clicked", () => {
    it("copies the version number to the clipboard", async () => {
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      let aboutElement = workspaceElement.querySelector(".about");
      let versionContainer = aboutElement.querySelector(".electron");
      versionContainer.click();
      assert.equal(lumine.clipboard.read(), process.versions.electron);
    });
  });

  describe("when the Chrome version number is clicked", () => {
    it("copies the version number to the clipboard", async () => {
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      let aboutElement = workspaceElement.querySelector(".about");
      let versionContainer = aboutElement.querySelector(".chrome");
      versionContainer.click();
      assert.equal(lumine.clipboard.read(), process.versions.chrome);
    });
  });

  describe("when the Node version number is clicked", () => {
    it("copies the version number to the clipboard", async () => {
      await lumine.workspace.open("lumine://about");
      globalThis.attachToDOM(workspaceElement);

      let aboutElement = workspaceElement.querySelector(".about");
      let versionContainer = aboutElement.querySelector(".node");
      versionContainer.click();
      assert.equal(lumine.clipboard.read(), process.version);
    });
  });

  describe("optional services", () => {
    let registrations;

    beforeEach(() => {
      registrations = [];
      globalThis.attachToDOM(workspaceElement);
    });

    afterEach(() => {
      for (const registration of registrations) registration.dispose();
    });

    function provide(name, service) {
      const registration = lumine.packages.serviceHub.provide(name, "1.0.0", service);
      registrations.push(registration);
      return registration;
    }

    it("opens the palette from its own button and releases each provider independently", async (t) => {
      const item = await lumine.workspace.open("lumine://about");
      const button = item.element.querySelectorAll(".about-introduction-action")[3];
      const warning = t.mock.method(lumine.notifications, "addWarning", () => {});
      const dispatch = t.mock.method(lumine.commands, "dispatch", () => {});
      button.click();
      assert.deepEqual(
        warning.mock.calls.map((call) => call.arguments),
        [
          [
            "The Command Palette is unavailable.",
            {
              window: lumine.workspace.getMainWindow(),
            },
          ],
        ],
      );

      const first = t.mock.fn(async () => {});
      const second = t.mock.fn(async () => {});
      const firstRegistration = provide("command-palette.open", { open: first });
      const secondRegistration = provide("command-palette.open", { open: second });
      button.click();
      firstRegistration.dispose();
      button.click();
      assert.deepEqual(
        first.mock.calls.map((call) => call.arguments),
        [[button]],
      );
      assert.deepEqual(
        second.mock.calls.map((call) => call.arguments),
        [[button]],
      );

      secondRegistration.dispose();
      button.click();
      assert.equal(second.mock.callCount(), 1);
      assert.equal(warning.mock.callCount(), 2);
      assert.equal(dispatch.mock.callCount(), 0);
    });

    it("refreshes manual update availability when the provider appears and disappears", async (t) => {
      const item = await lumine.workspace.open("lumine://about");
      const checkButton = () => item.element.querySelector(".about-update-action-button");
      const unavailable = () => item.element.querySelector(".about-updates-item");
      assert.equal(checkButton(), null);
      assert.ok(unavailable().textContent.includes("Updates unavailable"));

      const checker = { checkForUpdates: t.mock.fn(async () => {}) };
      const registration = provide("lumine-updater.check", checker);
      await lumine.views.getNextUpdatePromise();
      const button = checkButton();
      assert.ok(button.textContent.includes("Check for updates"));
      assert.equal(unavailable(), null);
      const dispatch = t.mock.method(lumine.commands, "dispatch", () => {});
      const windowLookup = t.mock.method(lumine.workspace, "getWindowForElement");
      button.click();
      assert.deepEqual(
        windowLookup.mock.calls.map((call) => call.arguments),
        [[button]],
      );
      assert.deepEqual(
        checker.checkForUpdates.mock.calls.map((call) => call.arguments),
        [[lumine.workspace.getMainWindow()]],
      );
      assert.equal(dispatch.mock.callCount(), 0);

      registration.dispose();
      button.click();
      assert.equal(checker.checkForUpdates.mock.callCount(), 1);
      await lumine.views.getNextUpdatePromise();
      assert.equal(checkButton(), null);
      assert.ok(unavailable().textContent.includes("Updates unavailable"));
    });

    it("does not render a closed view when an update checker is withdrawn", async (t) => {
      const registration = provide("lumine-updater.check", {
        checkForUpdates: t.mock.fn(async () => {}),
      });
      const item = await lumine.workspace.open("lumine://about");
      assert.ok(item.element.querySelector(".about-update-action-button"));

      await lumine.workspace.paneForItem(item).destroyItem(item);
      const update = t.mock.method(item, "update", () => {});
      registration.dispose();
      assert.equal(update.mock.callCount(), 0);
    });
  });
});
