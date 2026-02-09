# Group By Sort 5000 (Thunderbird)

A small Thunderbird extension using the [MailExtension and Experiment APIs](https://developer.thunderbird.net/add-ons/mailextensions) 
that lets you toggle the setting:

**View → Sort By → Grouped by Sort**

using a configurable hotkey (default: **g**).

## Features

- Default hotkey: **g** (single-key)
- Configurable modifiers: Ctrl / Alt / Shift / Meta
- Option to ignore keypresses while typing in input fields
- Works in the main 3-pane window (`mail:3pane`)

## Build 

You need to run the build process to generate the manifest and bundle the extension into an `.xpi` file.
You will need node.js and npm installed.  The output will live in the `dist/` directory.

1. 
```bash
npm install
npm run build
```

## Install 

1. **Tools → Add-ons and Themes**
2. Gear icon → **Install Add-on From File…**
3. Select `group-by-sort-5000.xpi`

## Preferences / Options

Open:
**Add-ons and Themes → Extensions → Group By Sort 5000 → Preferences/Options**

You can change:
- Key (single character)
- Modifiers
- “Don’t trigger while typing”

Changes apply immediately.

