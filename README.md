# Argument Library

Argument Library 1.0.0 is a local desktop Obsidian plugin for finding a writing pattern by section and purpose. Its 240 bundled entries include sentence patterns, paragraph frameworks and transitions. Every entry has usage guidance. Selected previews also include an illustrative example.

## Install

1. Open the vault’s configured settings directory. Its default name is `.obsidian`. If you changed the configuration folder in Obsidian, use that folder.
2. Under `plugins`, create `argument-library`. Extract the three files from `release/argument-library.zip` directly into it. Alternatively, copy the prepared `release/argument-library` folder into `plugins`.
3. Reload Obsidian. In **Settings → Community plugins**, enable community plugins for this vault and enable **Argument Library**.

The install directory must directly contain `main.js`, `manifest.json` and `styles.css`. The writing library is embedded in the JavaScript bundle. Opening the plugin requires no account or network connection.

## Write with the library

Place the cursor in a Markdown note in Source mode or Live Preview. Open the command palette and choose **Argument Library: Open library** for the sidebar or **Quick insert** for a modal. **Show favorites** opens the sidebar with that filter on. **Create personal template** opens a blank editor. Assign shortcuts under **Settings → Hotkeys** by searching for Argument Library.

Search for **explain evidence** and preview **Explain the link**. Combine a search with a section, purpose and favorites. Select **Clear filters** to browse the collection again. Select **Transitions** with an empty search to see relationship groups. From search or the results list, use the arrow keys to browse, Enter to insert the highlighted result and Escape to dismiss. Tab moves between controls.

The preview shows the destination path. The sidebar follows the last editable Markdown pane. The modal fixes its target when opened. If a target changes, return to the intended pane and place the cursor again. Close and reopen a quick-insert session to capture a new target. Reading view permits browsing. Use one cursor or selection for insertion.

With a selection, **Insert after selection** preserves the passage. **Replace selection** explicitly replaces it. The plugin inserts the template body verbatim, including any line breaks or trailing space. The first declared placeholder is selected with its brackets. Type to replace it. With no placeholders, continue at the end. Obsidian’s usual undo and redo apply.

## Personal library and recovery

Use **Customize** to copy a bundled template. Personal entries offer **Duplicate**, **Edit**, **Delete** and **Favorite**. A personal entry needs a title, section, at least one purpose, body and usage guidance. Enter aliases one per line. Declare placeholder tokens in first-occurrence order using `[token] | label | optional help`. A repeated token needs one definition. A transition can have none.

Personal data lives in `<vault>/<configured settings directory>/plugins/argument-library/data.json`. The plugin serializes saves and keeps pending edits in memory after a failure. Retry in the editor or plugin settings, or export the pending work before closing Obsidian. An unrecognized stored schema locks changes and offers recovery. If the host cannot read the file itself, back up the file and repair it before reloading.

In **Settings → Argument Library**, export the personal library or choose a JSON file to import. The export contains personal templates, favorite IDs and picker preferences, along with format and bundled-data versions. No editor snapshots are exported. Imports accept up to 2 MiB. Review additions, conflicts and unknown favorite IDs. Existing personal IDs are skipped unless you explicitly select replacement. Applying imports merges known favorites and adopts the imported preferences. Invalid imports leave stored data intact.

To uninstall, export personal work, disable the plugin, then remove its folder from the configured plugins directory. Removing that folder also removes its local personal data. To update, replace only the three installation files.

## Build and maintain

Use npm with the supplied lockfile. Run `npm ci`, `npm test` and `npm run build`. Production runs TypeScript, bundles the source and creates the installation folder and ZIP. Packaging requires a `zip` executable. `npm run dev` watches and rebuilds the root JavaScript bundle. See VERIFICATION.md for desktop test setup and limitations.

The provisional plugin ID is `argument-library`. Keep it stable across releases. The minimum supported version is 1.15.1, the desktop host exercised in the compatibility checks. Mobile is unverified and the manifest restricts installation to desktop.

- `main.ts` registers the commands, view, settings and lifecycle handlers.
- `picker.ts` shares filtering, navigation, inert preview and actions across both surfaces.
- `target.ts` captures the file, path, editor instance, document and selection and validates them before a single content transaction.
- `core.ts`, `taxonomy.json` and `library.json` define validation, search, placeholder handling and the versioned collection.
- `personal.ts` and `storage.ts` implement editing, serialized persistence and import preview. State schema 0 migrates by retaining personal records and favorites and initializing preferences. Unknown versions are preserved for recovery. New bundled versions must retain existing IDs.

The 0.1.1 recovery build retains the original 12-entry prototype and reconstructs missing entries and source from the build record. The collection and interface copy were written for this project. Ref-N-Write informed the browsing workflow, and They Say / I Say informed the broad writing purposes. Argument Library is independent of those products. The proposed release license for the original code and bundled writing is MIT. The Obsidian API declarations and esbuild use MIT. TypeScript uses Apache-2.0. The official sample plugin, consulted as a build reference, uses 0BSD. Obsidian supplies its runtime API. Compiled runtime code imports only that host API.

The local release backlog consists of optional placeholder tab stops, a fill-in form, discipline-specific packs and citation-manager integration.

## Official development references

- [Obsidian editor documentation](https://docs.obsidian.md/Plugins/Editor/Editor)
- [Public API definitions](https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts)
- [Sample plugin, release files and version guidance](https://github.com/obsidianmd/obsidian-sample-plugin)
- [Sample esbuild configuration](https://github.com/obsidianmd/obsidian-sample-plugin/blob/master/esbuild.config.mjs)


## Support

Argument Library is free. If it saves you time, you can support its development through the funding link on this plugin's Obsidian community page, or directly at [Buy Me a Coffee](https://www.buymeacoffee.com/raiderj77t).

## Provenance

Version 1.0.0 merges two independently built editions of the library (240 entries total, no duplicates) and was verified inside Obsidian 1.15.1 on desktop: insertion in Source mode and Live Preview, insert-after and replace, undo and redo, same-file pane targeting, target-safety checks, and personal-library persistence across restart. See VERIFICATION.md.
