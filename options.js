// Defaults will be loaded from defaults.json at startup
let DEFAULTS;

// helper to get DOM elements by ID
function $(id) {
  return document.getElementById(id);
}

// sanitize and validate the hotkey input, defaulting to DEFAULTS.key if invalid
function normalizeKey(k) {
  if (!k) return DEFAULTS.key;
  const key = String(k).slice(0, 1).toLowerCase();
  // Validate key is alphanumeric
  if (!/^[a-z0-9]$/.test(key)) return DEFAULTS.key;
  return key;
}

// fill all the fields with the current settings or the defaults
async function load() {
  const { settings } = await browser.storage.local.get("settings");
  const s = settings ?? DEFAULTS;

  $("hotkey").value = (s.key ?? DEFAULTS.key).slice(0, 1);
  $("modCtrl").checked = !!s.modifiers?.ctrl;
  $("modAlt").checked = !!s.modifiers?.alt;
  $("modShift").checked = !!s.modifiers?.shift;
  $("modMeta").checked = !!s.modifiers?.meta;
  $("ignoreTyping").checked = s.ignoreTyping ?? DEFAULTS.ignoreTyping;
}

async function save(showMessage = true) {
  const key = normalizeKey($("hotkey").value);

  const settings = {
    key,
    modifiers: {
      ctrl: $("modCtrl").checked,
      alt: $("modAlt").checked,
      shift: $("modShift").checked,
      meta: $("modMeta").checked
    },
    ignoreTyping: $("ignoreTyping").checked
  };

  await browser.storage.local.set({ settings });

  if (showMessage) {
    $("msg").textContent = `Saved. Hotkey is ${formatHotkey(settings)}.`;
    setTimeout(() => ($("msg").textContent = ""), 2500);
  }
}

function formatHotkey(s) {
  const mods = [];
  if (s.modifiers.ctrl) mods.push("Ctrl");
  if (s.modifiers.alt) mods.push("Alt");
  if (s.modifiers.shift) mods.push("Shift");
  if (s.modifiers.meta) mods.push("Meta");
  mods.push(s.key.toUpperCase());
  return mods.join("+");
}

async function reset() {
  await browser.storage.local.set({ settings: DEFAULTS });
  await load();
  $("msg").textContent = "Reset to defaults.";
  setTimeout(() => ($("msg").textContent = ""), 2500);
}

document.addEventListener("DOMContentLoaded", async () => {
  // Load defaults from shared JSON file
  DEFAULTS = await fetch("defaults.json").then(r => r.json());

  await load();

  $("save").addEventListener("click", () => save(true));
  $("reset").addEventListener("click", reset);

  // auto-save on change (quietly), but still keep the Save button.
  for (const id of ["hotkey", "modCtrl", "modAlt", "modShift", "modMeta", "ignoreTyping"]) {
    $(id).addEventListener("change", () => save(false));
  }
});
