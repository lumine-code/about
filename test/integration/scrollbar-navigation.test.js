const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const { ipcRenderer } = require("electron");
describe("About scrollbar navigation", () => {
  let view, bind;

  beforeEach((t) => {
    lumine.config.set("core.smoothScrolling", true);
    lumine.config.set("core.wheelScrollDuration", 120);
    lumine.config.set("core.wheelScrollMultiplier", 1);
    const media = window.matchMedia.bind(window);
    const motion = media("(prefers-reduced-motion: reduce)");
    Object.defineProperty(motion, "matches", { value: false });
    t.mock.method(window, "matchMedia", (query) =>
      query === motion.media ? motion : media(query),
    );
    bind = t.mock.method(lumine.scrollbars, "bindNavigation");
    const AboutView = require("../../lib/about-view");
    view = new AboutView({
      uri: "lumine://about",
      currentLumineVersion: "1.0.0",
      currentElectronVersion: process.versions.electron,
      currentChromeVersion: process.versions.chrome,
      currentNodeVersion: process.versions.node,
    });
    globalThis.attachToDOM(view.element);
  });

  afterEach(() => {
    if (view && !view.isDestroyed()) view.destroy();
  });

  it("owns navigation on its actual scrollport and leaves action buttons native", async (t) => {
    assert.deepEqual(globalThis.callArgs(bind), [[view.element, { wheel: true }]]);
    const reveal = t.mock.method(lumine.scrollbars, "reveal", () => {});
    lumine.commands.dispatch(view.element, "core:page-down");
    assert.deepEqual(globalThis.callArgs(reveal), [[view.element]]);
    reveal.mock.resetCalls();
    lumine.commands.dispatch(view.element.querySelector("button"), "core:page-down");
    await view.update({ currentLumineVersion: "1.0.1" });
    assert.equal(reveal.mock.callCount(), 0);
    assert.equal(bind.mock.callCount(), 1);
  });

  it("uses passive wheel input and tracks the live Core multiplier", async () => {
    const port = view.element;
    port.style.cssText =
      "position:fixed;left:10px;top:10px;width:420px;height:180px;overflow:auto;z-index:1000";
    port.firstElementChild.style.minHeight = "1600px";
    const wheel = [];
    port.addEventListener("wheel", (event) => wheel.push(event), { passive: true });
    const point = { x: 45, y: 45 };
    const send = (input) =>
      ipcRenderer.invoke("lumine:window", "sendInputEvent", { ...point, ...input });
    const pulse = () =>
      send({ type: "mouseWheel", deltaX: 0, deltaY: -80, modifiers: [], canScroll: true });
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    await send({ type: "mouseMove" });
    await globalThis.waitForFrames(() => port.matches(":hover"));
    await pulse();
    await globalThis.waitForFrames(() => wheel.length === 1 && port.scrollTop >= 79, {
      frames: 120,
      description: "the first Chromium wheel impulse to reach its destination",
    });
    await view.scrollbarNavigation.finished;
    assert.equal(wheel[0].isTrusted, true);
    assert.equal(wheel[0].defaultPrevented, false);
    assert.ok(Math.abs(port.scrollTop - 80) <= 1);
    lumine.config.set("core.smoothScrolling", false);
    lumine.config.set("core.wheelScrollMultiplier", 0.5);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const previous = port.scrollTop;
    await pulse();
    await globalThis.waitForFrames(() => wheel.length === 2);
    await view.scrollbarNavigation.finished;
    assert.equal(wheel[1].defaultPrevented, true);
    assert.ok(Math.abs(port.scrollTop - previous - 40) <= 1);
  });

  it("releases its navigation binding when the view closes", () => {
    const binding = bind.mock.calls.at(-1).result;
    view.destroy();
    assert.equal(binding.disposed, true);
    assert.equal(view.element.hasAttribute("data-lumine-scroll-navigation"), false);
  });
});
