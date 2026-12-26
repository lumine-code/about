const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("About scrollbar navigation", () => {
  let view, bind;

  beforeEach((t) => {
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
    assert.deepEqual(
      bind.mock.calls.map((call) => call.arguments),
      [[view.element]],
    );
    const reveal = t.mock.method(lumine.scrollbars, "reveal", () => {});
    lumine.commands.dispatch(view.element, "core:page-down");
    assert.deepEqual(
      reveal.mock.calls.map((call) => call.arguments),
      [[view.element]],
    );
    reveal.mock.resetCalls();
    lumine.commands.dispatch(view.element.querySelector("button"), "core:page-down");
    await view.update({ currentLumineVersion: "1.0.1" });
    assert.equal(reveal.mock.callCount(), 0);
    assert.equal(bind.mock.callCount(), 1);
  });

  it("releases its navigation binding when the view closes", () => {
    const binding = bind.mock.calls.at(-1).result;
    view.destroy();
    assert.equal(binding.disposed, true);
    assert.equal(view.element.hasAttribute("data-lumine-scroll-navigation"), false);
  });
});
