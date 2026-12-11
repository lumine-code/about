const { CompositeDisposable, Disposable } = require("lumine");

let updateManager;
const commandPalettes = new Set();
const updateCheckers = new Set();

// The local storage key for the available update version.
const AboutURI = "lumine://about";

module.exports = {
  initialize() {
    this.activationGeneration ??= 0;
    this.active = false;
    this.model = undefined;
    this.subscriptions = new CompositeDisposable(
      lumine.workspace.addOpener((uriToOpen) => {
        if (uriToOpen === AboutURI) return this.ensureModel().deserialize();
      }),
      lumine.commands.add("lumine-workspace", "about:view-release-notes", {
        description: "Open the release notes for this version in a browser.",
        didDispatch: () => {
          const model = this.ensureModel();
          lumine.shell.openExternal(
            model.state.updateManager.getReleaseNotesURLForCurrentVersion(),
          );
        },
      }),
    );
  },

  activate({ signal, cause } = {}) {
    signal?.throwIfAborted();

    const generation = ++this.activationGeneration;
    this.active = true;

    if (lumine.config.get("about.showOnStartup") && cause?.type !== "workspace-opener") {
      // Rendering About imports Etch and builds the complete view. Keep the
      // opener and commands synchronous, then open the startup pane after the
      // activation measurement has ended. The generation guard cancels a
      // queued open when the package is deactivated or reloaded first.
      queueMicrotask(async () => {
        if (!this.active || generation !== this.activationGeneration || signal?.aborted) return;

        try {
          const aboutView = this.ensureModel().deserialize();
          await lumine.workspace.open(aboutView, { signal });
        } catch (error) {
          if (this.active && generation === this.activationGeneration && !signal?.aborted) {
            console.error(`Failed to open About: ${error.message}`);
          }
        }
      });
    }
  },

  deactivate() {
    this.active = false;
    this.activationGeneration++;
    this.model?.destroy();
    this.model = undefined;

    this.subscriptions?.dispose();
    this.subscriptions = null;

    if (updateManager) {
      updateManager = undefined;
    }
  },

  deserializeAboutView(state) {
    return this.ensureModel().deserialize(state);
  },

  consumeCommandPalette(service) {
    const registration = { service };
    commandPalettes.add(registration);
    return new Disposable(() => commandPalettes.delete(registration));
  },

  consumeUpdateChecker(service) {
    const registration = { service };
    updateCheckers.add(registration);
    if (updateCheckers.size === 1) this.model?.didChange();
    return new Disposable(() => {
      updateCheckers.delete(registration);
      if (updateCheckers.size === 0) this.model?.didChange();
    });
  },

  ensureModel() {
    if (this.model) return this.model;
    const UpdateManager = require("./update-manager");
    const About = require("./about");
    const etch = require("@lumine-code/etch");
    // Etch holds its scheduler per copy of the library, and this package
    // resolves its own copy, so point it at the editor view registry before
    // the first About view is rendered.
    etch.setScheduler(lumine.views);
    updateManager = updateManager || new UpdateManager();

    this.model = new About(
      {
        uri: AboutURI,
        currentLumineVersion: lumine.application.getVersion(),
        currentElectronVersion: process.versions.electron,
        currentChromeVersion: process.versions.chrome,
        currentNodeVersion: process.version,
        updateManager: updateManager,
      },
      {
        getCommandPalette: () => commandPalettes.values().next().value?.service,
        getUpdateChecker: () => updateCheckers.values().next().value?.service,
      },
    );
    return this.model;
  },

  createModel() {
    return this.ensureModel();
  },
};
