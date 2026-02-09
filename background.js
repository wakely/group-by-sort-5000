// Named listener so we can remove it
function onSettingsChanged(changes) {
  if (changes.settings) {
    browser.groupBySort5000.updateSettings(changes.settings.newValue);
  }
}

// Load settings from storage and initialize
async function initialize() {
  try {
    const { settings } = await browser.storage.local.get("settings");

    // Initialize the experiment API
    browser.groupBySort5000.init();

    // If we have settings, update the experiment API
    if (settings) {
      browser.groupBySort5000.updateSettings(settings);
    }

    // Listen for settings changes
    browser.storage.local.onChanged.addListener(onSettingsChanged);

  } catch (err) {
    console.error("[groupBySort5000] Initialization failed:", err);
  }
}

// Clean up when background script is suspended to prevent conduit errors
browser.runtime.onSuspend.addListener(() => {
  browser.storage.local.onChanged.removeListener(onSettingsChanged);
});

initialize();
