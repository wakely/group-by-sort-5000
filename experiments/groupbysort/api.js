// globals: ChromeUtils, ExtensionCommon, Services

var { ExtensionCommon } = ChromeUtils.importESModule("resource://gre/modules/ExtensionCommon.sys.mjs");
// Services is a global in experiment APIs, no need to import
// Reference: https://developer.thunderbird.net/add-ons/mailextensions/experiments

// DEFAULTS loaded from defaults.json - kept in sync with options.js
// This is loaded synchronously at module load time via the extension's base URL
let DEFAULTS = {
  key: "g",
  modifiers: { ctrl: false, alt: false, shift: false, meta: false },
  ignoreTyping: true
};

// Try to load defaults from JSON file (will be initialized properly in getAPI)
function loadDefaults(extensionBaseURL) {
  try {
    const url = extensionBaseURL + "defaults.json";
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url, false); // synchronous
    xhr.send();
    if (xhr.status === 200) {
      DEFAULTS = JSON.parse(xhr.responseText);
    }
  } catch (e) {
    // Fall back to hardcoded defaults if loading fails
    console.warn("[groupBySort5000] Could not load defaults.json, using hardcoded defaults");
  }
}

function normalizeSettings(s) {
  let key = (s?.key ?? DEFAULTS.key).toString().slice(0, 1).toLowerCase();
  // Validate key is alphanumeric, fallback to default if invalid
  if (!key || !/^[a-z0-9]$/.test(key)) {
    key = DEFAULTS.key;
  }
  return {
    key,
    modifiers: {
      ctrl: !!s?.modifiers?.ctrl,
      alt: !!s?.modifiers?.alt,
      shift: !!s?.modifiers?.shift,
      meta: !!s?.modifiers?.meta
    },
    ignoreTyping: s?.ignoreTyping ?? DEFAULTS.ignoreTyping
  };
}

// State that persists across background script restarts
// (module-level variables survive while Thunderbird is running)
let gSettings = normalizeSettings(DEFAULTS);
let gInitialized = false;
// Use Map instead of WeakMap to prevent GC from removing our references
const gListenersByWindow = new Map();
let gWindowListener = null;

function isTypingContext(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;

  let tag = (target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;

  let role = (target.getAttribute && target.getAttribute("role")) || "";
  if (role === "textbox" || role === "combobox") return true;

  return false;
}

// Call the actual command on the window
function toggleGroupedBySort(win) {
  try {
    // Modern Thunderbird (115+): about:3pane is in a browser element
    // Get the tabmail and find the active mail tab
    const tabmail = win.document.getElementById("tabmail");
    if (!tabmail) {
      console.warn("[groupBySort5000] No tabmail found");
      return;
    }

    const currentTab = tabmail.currentTabInfo;
    if (currentTab?.mode?.name !== "mail3PaneTab") {
      return; // Silently ignore if not on mail tab
    }

    // In modern Thunderbird, the about:3pane content is in a chromeBrowser
    // The regular "browser" property points to the message pane, not about:3pane
    // We need to find the about:3pane browser specifically

    let about3PaneWin = null;

    // Method 1: Try chromeBrowser (this should be the about:3pane)
    if (currentTab.chromeBrowser?.contentWindow) {
      const url = currentTab.chromeBrowser.currentURI?.spec || "";
      if (url.includes("about:3pane")) {
        about3PaneWin = currentTab.chromeBrowser.contentWindow.wrappedJSObject ||
                        currentTab.chromeBrowser.contentWindow;
      }
    }

    // Method 2: Look for the about:3pane browser by ID in the tab's panel
    if (!about3PaneWin && currentTab.panel) {
      const browser3pane = currentTab.panel.querySelector("browser[src*='about:3pane']") ||
                           currentTab.panel.querySelector("#mail3PaneTabBrowser");
      if (browser3pane?.contentWindow) {
        about3PaneWin = browser3pane.contentWindow.wrappedJSObject || browser3pane.contentWindow;
      }
    }

    // Method 3: Try to find it in the main window document
    if (!about3PaneWin) {
      const browser3pane = win.document.getElementById("mail3PaneTabBrowser1");
      if (browser3pane?.contentWindow) {
        about3PaneWin = browser3pane.contentWindow.wrappedJSObject || browser3pane.contentWindow;
      }
    }

    // Method 4: Enumerate all browsers and find one with about:3pane
    if (!about3PaneWin) {
      const browsers = win.document.querySelectorAll("browser");
      for (const browser of browsers) {
        const url = browser.currentURI?.spec || browser.getAttribute("src") || "";
        if (url.includes("about:3pane")) {
          about3PaneWin = browser.contentWindow?.wrappedJSObject || browser.contentWindow;
          if (about3PaneWin) break;
        }
      }
    }

    if (!about3PaneWin) {
      console.warn("[groupBySort5000] Could not find about:3pane window");
      return;
    }

    const gViewWrapper = about3PaneWin.gViewWrapper;

    if (!gViewWrapper) {
      console.warn("[groupBySort5000] gViewWrapper is null/undefined - is a folder selected?");
      return;
    }

    if (typeof gViewWrapper.showGroupedBySort !== "undefined") {
      gViewWrapper.showGroupedBySort = !gViewWrapper.showGroupedBySort;
    }
  } catch (e) {
    console.error("[groupBySort5000] toggle failed:", e);
  }
}

function eventMatches(ev) {
  if (!!ev.ctrlKey !== gSettings.modifiers.ctrl) return false;
  if (!!ev.altKey !== gSettings.modifiers.alt) return false;
  if (!!ev.shiftKey !== gSettings.modifiers.shift) return false;
  if (!!ev.metaKey !== gSettings.modifiers.meta) return false;

  const k = (ev.key || "").toLowerCase();
  return k === gSettings.key;
}

function attachToWindow(win) {
  if (!win || gListenersByWindow.has(win)) {
    return; // Already attached or invalid
  }

  const handler = (ev) => {
    if (ev.defaultPrevented) return;
    if (!eventMatches(ev)) return;

    if (gSettings.ignoreTyping && isTypingContext(ev.target)) {
      return;
    }

    ev.preventDefault();
    ev.stopPropagation();
    toggleGroupedBySort(win);
  };

  win.addEventListener("keydown", handler, true);
  gListenersByWindow.set(win, handler);
}

function detachFromWindow(win) {
  const handler = gListenersByWindow.get(win);
  if (handler) {
    win.removeEventListener("keydown", handler, true);
    gListenersByWindow.delete(win);
  }
}

function createWindowListener() {
  return {
    onOpenWindow(xulWin) {
      const win = xulWin?.docShell?.domWindow;
      if (!win) return;
      win.addEventListener(
        "load",
        () => {
          if (win.document?.documentElement?.getAttribute("windowtype") === "mail:3pane") {
            attachToWindow(win);
          }
        },
        { once: true }
      );
    },
    onCloseWindow(xulWin) {
      const win = xulWin?.docShell?.domWindow;
      if (!win) return;
      detachFromWindow(win);
    },
    onWindowTitleChange() {}
  };
}

function initializeListeners() {
  if (gInitialized) {
    return; // Already initialized
  }

  let windowCount = 0;
  for (let win of Services.wm.getEnumerator("mail:3pane")) {
    windowCount++;
    attachToWindow(win);
  }

  gWindowListener = createWindowListener();
  Services.wm.addListener(gWindowListener);

  console.log(`[groupBySort5000] Initialized, attached to ${windowCount} window(s)`);
  gInitialized = true;
}

function cleanupListeners() {
  if (!gInitialized) return;

  console.log("[groupBySort5000] cleanupListeners called");

  if (gWindowListener) {
    Services.wm.removeListener(gWindowListener);
    gWindowListener = null;
  }
  for (let win of Services.wm.getEnumerator("mail:3pane")) {
    detachFromWindow(win);
  }
  gListenersByWindow.clear();
  gInitialized = false;
}

///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
/// Main boi
var groupBySort5000 = class extends ExtensionCommon.ExtensionAPI {
  // onShutdown is called when the extension is actually unloaded (disabled/removed),
  // NOT when the background script suspends. This is the key difference from context.callOnClose.
  onShutdown(isAppShutdown) {
    if (!isAppShutdown) {
      console.log("[groupBySort5000] Extension shutting down, cleaning up");
      cleanupListeners();
    }
  }

  getAPI(context) {
    // Load defaults from shared JSON file on first API access
    loadDefaults(context.extension.baseURL);

    return {
      groupBySort5000: {
        init() {
          try {
            initializeListeners();
          } catch (e) {
            console.error("[groupBySort5000] init failed:", e);
          }
        },
        updateSettings(newSettings) {
          gSettings = normalizeSettings(newSettings);
        }
      }
    };
  }
};
