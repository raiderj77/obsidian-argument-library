# Argument Library 0.1.1 verification on Jason’s MacBook Air

The original 0.1.0 archive was unavailable on the Air. This local recovery release uses source recovered from the Codex build record and reconstructed modules and library entries. It is a distinct build. The bundled dataset passed checks for 120 distinct bodies, all required purposes, all six minimum counts (15/20/20/15/15/35) and at least four transitions per relationship group.

Environment: macOS 27.2.1 (26B131), Node 24.11.1, Obsidian desktop 1.15.1 from its official read-only disk image. The executable ran with a dedicated user-data directory. Tests touched only the project’s disposable vault. The installed plugin comprised the three files from release/argument-library.

## Commands and observed outcomes

- `npm install --cache .build-cache --package-lock-only`, `npm test`, `npm run build`. Five test groups passed: coverage and validation, search ranking and filter intersection, standalone placeholders, import conflicts and migration, serialized persistence and recoverable write failures. TypeScript and esbuild completed successfully.
- `node runtime-test.mjs seed` exercised registered commands and rendered controls in the real Obsidian app with the renderer offline. Both sidebar and quick modal inserted Unicode and multiline templates in Source mode and Live Preview. Insert-after and explicit replacement preserved the intended text. First placeholder selection, caret after a placeholder-free insertion, undo, redo, two-note isolation and focus in same-file panes passed. Stale, renamed, closed, Reading view and multi-selection targets disabled insertion.
- The harness customized a template through the personal form, saved an HTML-shaped body and favorited it. The preview displayed literal text and made zero requests to the test image destination.
- On a 320 px sidebar with plugin content at 200% CSS zoom, search, filter, body preview and Insert were reachable by scrolling and stayed inside the horizontal bounds. Measured horizontal overflow was zero. The accessibility tree exposed Search templates, section, purpose, Favorites only, and Clear filters.
- The isolated app process exited with code 0. A separate launch opened the same disposable profile. `node runtime-test.mjs check` confirmed the saved personal entry and its favorite relationship by stable ID.
- `unzip -t` verified archive integrity. The install ZIP has main.js, manifest.json and styles.css at its root. The source archive includes content, code, reproducible build files, tests, and documentation.

## Repeating the desktop checks

Use a fresh disposable vault at `.runtime/vault` inside a project folder named argument-library, with First.md and Second.md. Copy the install folder into its configured plugins directory and enable it in this vault. Launch an isolated Obsidian profile pointed at that vault with `--user-data-dir=<absolute isolated profile directory> --remote-debugging-address=127.0.0.1 --remote-debugging-port=19321`. Run the seed command from the project. After a clean full quit and relaunch of that same profile, run the check command. The harness checks the exact vault path before making changes.

## Remaining limits

VoiceOver was not running. Spoken output was not tested and system accessibility settings were unchanged. Zoom checks measured layout and reachability, not subjective readability or OS-level magnification. The command tests invoked registered command IDs rather than driving the global palette using physical keys. File-picker round-trip, manual screen-reader navigation, mobile, other OS versions and third-party themes remain unverified. Simulated write failure and migration coverage ran outside Obsidian. No screenshots were captured.

