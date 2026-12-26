const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const UpdateManager = require("../../lib/update-manager");

describe("UpdateManager", () => {
  let updateManager;

  beforeEach(() => {
    updateManager = new UpdateManager();
  });

  describe("::getReleaseNotesURLForVersion", () => {
    it("returns the page for the release even when a dev version", () => {
      assert.ok(
        updateManager
          .getReleaseNotesURLForVersion("1.100.0-dev")
          .includes("lumine-code/lumine/blob/master/CHANGELOG.md#11000-dev"),
      );
    });

    it('returns the page for the release when a rolling ("nightly") release version', () => {
      assert.ok(
        updateManager
          .getReleaseNotesURLForVersion("1.108.2023090322")
          .includes("lumine-code/lumine/blob/master/CHANGELOG.md#11082023090322"),
      );
    });

    it("returns the page for the release when not a dev version", () => {
      assert.ok(
        updateManager
          .getReleaseNotesURLForVersion("1.129.0")
          .includes("lumine-code/lumine/blob/master/CHANGELOG.md#11290"),
      );
      assert.ok(
        updateManager
          .getReleaseNotesURLForVersion("v1.100.0")
          .includes("lumine-code/lumine/blob/master/CHANGELOG.md#11000"),
      );
    });
  });
});
