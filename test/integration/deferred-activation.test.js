const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const PACKAGE_NAME = "about";
const PACKAGE_PATH = path.join(__dirname, "../..");

describe("about bootstrap activation", () => {
  let pack;
  let previousShowOnStartup;

  beforeEach(async () => {
    if (lumine.packages.isPackageLoaded(PACKAGE_NAME)) {
      await lumine.packages.unloadPackage(PACKAGE_NAME);
    }
    previousShowOnStartup = lumine.config.get("about.showOnStartup");
    lumine.config.set("about.showOnStartup", false);
    pack = await lumine.packages.startPackage(PACKAGE_PATH);
  });

  afterEach(async () => {
    if (lumine.packages.isPackageLoaded(PACKAGE_NAME)) {
      await lumine.packages.unloadPackage(PACKAGE_NAME);
    }
    lumine.config.set("about.showOnStartup", previousShowOnStartup);
  });

  it("activates its lightweight facade before workspace restore", () => {
    assert.equal(lumine.packages.getPackageLifecycleState(PACKAGE_NAME), "active");
    assert.notEqual(pack.mainModule, null);
    assert.equal(pack.mainActivated, true);
  });

  it("activates through the cold About URI opener", async () => {
    lumine.config.set("about.showOnStartup", true);
    const item = await lumine.workspace.open("lumine://about");

    assert.equal(lumine.packages.getPackageLifecycleState(PACKAGE_NAME), "active");
    assert.equal(item.getURI(), "lumine://about");
    assert.equal(pack.mainActivated, true);
  });

  it("defers the default About view beyond the synchronous activation bootstrap", async () => {
    await lumine.packages.deactivatePackage(PACKAGE_NAME);
    lumine.config.set("about.showOnStartup", true);

    const activation = lumine.packages.activatePackage(PACKAGE_NAME);
    const main = lumine.packages.getLoadedPackage(PACKAGE_NAME).mainModule;

    assert.equal(main.model, undefined);

    await activation;
    assert.notEqual(main.model, undefined);
    assert.equal(lumine.workspace.getActivePaneItem().getURI(), "lumine://about");
  });

  it("cancels a deferred startup view when deactivated first", async () => {
    await lumine.packages.deactivatePackage(PACKAGE_NAME);
    lumine.config.set("about.showOnStartup", true);

    const activation = lumine.packages.activatePackage(PACKAGE_NAME);
    const main = lumine.packages.getLoadedPackage(PACKAGE_NAME).mainModule;
    const deactivation = lumine.packages.deactivatePackage(PACKAGE_NAME);

    await Promise.all([activation, deactivation]);
    assert.equal(main.model, undefined);
  });
});
