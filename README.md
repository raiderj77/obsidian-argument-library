# Argument Library

Argument Library 1.9.1 is a local desktop Obsidian plugin for finding writing patterns by section and purpose. It includes 326 bundled entries with usage guidance, a 95-headword word bank, a 204-phrase paraphrase library and an 860-template academic phrasebank. Version 1.9.1 is a maintenance release answering the Obsidian directory review of 1.9.0: two unnecessary escape characters flagged in the review are removed from the phrasebank matching code. No entries, gating or behavior change; the library stays at 326 entries and the free starter library is unchanged. Version 1.9.0 added paraphrasing ideas and Academic Word List frequency labels for word suggestions.

Start with 60 free writing entries, personal templates and the free slice of 20 paraphrase phrases. Full access is $3/month or $30/year; eligible students, educators, contributors, reviewers and hardship cases can request a free license. Writing works offline, with online checks for the optional license.

[Install from Obsidian Community plugins](https://community.obsidian.md/plugins/argument-library) · [Install and update instructions](#install) · [Free license policy](#free-licenses-comp-policy) · [Latest release](https://github.com/raiderj77/obsidian-argument-library/releases/tag/1.9.1)

## Earlier release highlights

New in 1.6.0: the panel is reorganized around your selection. Two lead actions sit at the top. Paraphrase matches the selected text against a bundled library of 204 common academic phrases in 15 functional categories (referring to other work, reporting and discussing results, defining terms, being cautious, signposting, and ten more), each with at least three written rewordings; picking one replaces the phrase in place, and a phrase inside a longer selection is replaced on its own, leaving the rest of the sentence untouched. A selection the library does not cover yet is answered honestly, with the existing paraphrase frames offered instead. Synonyms puts the whole word bank behind the selected word: every entry for that headword, across registers and groups, or the headwords that list it as an alternative, each swap decided per occurrence by you. The first 20 paraphrase phrases are free; the rest of the library follows the same unlock as the word bank, and a vesting snapshot taken while running 1.6.0 or later includes it. The panel can also move: a settings dropdown and a header toggle place it in the side panel or lowered at the bottom of the page, and the choice is remembered on the device. Importing your own writing is now the panel's labeled import action; an imported document can be opened as an ordinary note, and the lead actions work over imported text exactly as over any other note. Everything is offline; the paraphrase library is bundled data, not a service.

New in 1.5.1: a maintenance release answering the Obsidian directory review of 1.5.0. The manifest description is shortened to fit the directory's 250 character limit, two unnecessary type assertions are removed, and the export download now uses Obsidian's createEl helper. No entries, gating or behavior change; the library stays at 326 entries and the free starter library is unchanged.

New in 1.5.0: an Academic introductions set of 38 essay introduction sentence templates, filed in their own Introduction section and grouped by the four moves an introduction makes, in the order it makes them: Orient (10), Problem / Question (10), What's at Stake (10), and Thesis (8), which always comes last. Pick the Introduction section with an empty search to browse them under the "Academic introductions" heading, move by move; each template keeps its fill-in slots, such as [topic], [claim] and [X], and inserts like any other entry. The set is part of the subscription unlock described below; the free starter library is unchanged, and installs carried over from 1.0 keep the original 240 entries (see Install).

New in 1.4.0: a word bank of 95 headwords with 366 hand-picked alternatives, grouped by shade of meaning, in two registers: academic (59 headwords: synonyms and connectives) and professional (36 headwords across resume verbs, business language, persuasive speaking, leadership and high-impact business vocabulary). Type a word in the same search box and matching headwords appear under a "Word alternatives" heading; picking an alternative inserts it at the cursor, or replaces the selected word. Most entries carry a short note on which alternative fits which shade, because a wrong-shade swap is worse than no swap. The bank is written for this project and is vocabulary only: no sentence templates ship in it. It is part of the subscription unlock described below; headwords stay visible while locked, like locked entry titles, and Legacy installs do not include it (see Install).

New in 1.3.0: the Classic Moves expansion adds 48 patterns, eight in each section, covering the classic dialogic moves the original library covered thinly: answering critics and sceptical readers, framing a quotation by the job it does, conceding a point and qualifying a claim, agreeing with a twist, and metacommentary that tells the reader what your text is doing. The expansion is part of the subscription unlock described below; the free starter library is unchanged, and installs carried over from 1.0 keep the original 240 entries (see Install).

New in 1.2.0: you can import your own reference documents and research papers (TXT, Markdown, Word .docx, and PDF with a text layer) into named libraries, and the same search box cross-references them while you write: matching passages from your own sources appear beside the bundled patterns, and inserting one names its source. See [Reference documents](#reference-documents-your-own-sources). Imported documents are your own materials: they are never gated by the subscription and are processed entirely on your device.

## Free and full access

The plugin is free with a starter library of 60 entries, 10 from each of the six sections it launched with, enough to write a full essay. A subscription unlocks all 326 entries, the word bank, the paraphrase library beyond its free slice of 20 phrases, the 860-template academic phrasebank added in 1.9.0 (organized by the sections of a research paper, from Introduction to Acknowledgements), and every new entry added while it is active; the library grows by at least 10 new entries every month. Also new in 1.9.0: Paraphrasing ideas reads your selected sentence, names what it is doing in the paper, and routes you to the phrasebank templates written for that job; and word suggestions carry Academic Word List frequency labels, so you can see which alternatives published writing reaches for most. Locked entries stay visible by title and guidance, so you can see exactly what the full library contains before paying. Your personal entries are never gated. Free licenses are available for students, educators, contributors, reviewers and hardship cases; see [Free licenses (comp policy)](#free-licenses-comp-policy).

Two disclosures, stated plainly:

- **Payment is required for full access.** The starter library, search, favorites and the personal library are free. The remaining 266 bundled entries, the word bank, the paraphrase library beyond its first 20 phrases and the 860-template academic phrasebank are part of the full-access unlock described below.
- **Network use.** The plugin works offline, with one exception: if you enter a license key, the plugin contacts Polar (api.polar.sh) once to activate the key, and re-checks it occasionally when you happen to be online. That is the only network call the plugin ever makes. There is no telemetry, no analytics and no other remote service. A failed or unreachable re-check never locks anything; only a definitive answer from Polar (subscription cancelled and ended, key refunded, revoked or expired) re-locks the paid entries, and the starter library and your personal entries are never affected.

## Install

Argument Library is available in Obsidian's Community plugins directory for desktop Obsidian 1.15.1 or later.

1. Open **Settings → Community plugins**. If community plugins are restricted, enable them to continue (they run third-party code).
2. Select **Browse**, search for **Argument Library**, then select **Install** on the matching plugin.
3. Select **Enable**, open or create a Markdown note, and run **Argument Library: Open library** from the command palette. You can use the free starter library before buying anything.

For updates, go to **Settings → Community plugins**, select **Check for updates**, then **Update** next to Argument Library. Keep your existing plugin data to retain personal work and any Legacy or vested access.

### Manual installation (fallback)

1. Open the vault’s configured settings directory. Its default name is `.obsidian`. If you changed the configuration folder in Obsidian, use that folder.
2. Under `plugins`, create `argument-library`. Extract the three files from `release/argument-library.zip` directly into it. Alternatively, copy the prepared `release/argument-library` folder into `plugins`.
3. Reload Obsidian. In **Settings → Community plugins**, enable community plugins for this vault and enable **Argument Library**.

The install directory must directly contain `main.js`, `manifest.json` and `styles.css`. The writing library is embedded in the JavaScript bundle. Opening the plugin requires no account or network connection; the only network use is the optional license check described above.

If you installed the free 1.0 release and update to a current release in place, nothing changes for you: installs carried over from 1.0 keep all 240 original entries unlocked permanently (the plugin recognises the 1.0 data file and marks the install as Legacy). Entries added in later releases, including the 48 Classic Moves patterns, the 1.4.0 word bank, the 38 Academic introductions templates in 1.5.0 and the 1.6.0 paraphrase library beyond its free slice, are part of the paid unlock. The 1.0.1 release remains available as the last fully free version.

## Unlock the full library

Subscribe for $3 a month, or $30 a year (two months free). While you are subscribed you get the full library and every new entry as it is added, at least 10 new entries every month. Subscribers can also request entries by topic or assignment type, and requests go to the front of the writing queue.

1. In **Settings → Argument Library → License**, select **Open the checkout**. Checkout and payment are handled by Polar, which emails you a license key.
2. In Obsidian, open **Settings → Argument Library → License**, paste the key and select **Activate**.
3. The plugin activates the key with Polar, stores it on this device, and re-checks it occasionally when you are online. The full library is unlocked from then on, including offline.

One license covers one person on their own computers.

Cancel anytime from your Polar customer page. No email to us, no phone call, no dark patterns. You keep full access until the end of the period you already paid for. After that, the subscription entries lock again; the free starter library and your personal entries always keep working. If a payment is refunded or charged back, the key stops unlocking at the next successful online check.

One promise that makes renting fair: subscribe for 12 months in a row and the full library, exactly as it stands at that point, becomes yours permanently. Those entries stay unlocked even if you cancel afterwards. Only entries added after that date need an active subscription.

An honest note on what a license is here: the library text ships inside the plugin bundle, as it must for the plugin to work offline, so the license is a normal speed bump for honest buyers, the standard arrangement for indie plugins. It is not a claim that the text cannot be extracted.

## Free licenses (comp policy)

Argument Library is free for the people who teach, learn, and build in the open.

The full library is free, no payment and no catch, if you are:

- A student using it for your own coursework.
- A teacher, tutor, or writing center staffer using it with your students.
- A contributor to this project: you reported a real bug, improved an entry, or helped test a release.
- A reviewer or educator writing about the plugin honestly, good or bad.
- Someone for whom the price is a genuine hardship right now. No proof, no forms, no explanation needed. Ask, and if we can, we will say yes.

How to ask: email us or open a GitHub issue and say which group you are in, in one sentence. You will get a personal code that takes the price to $0 at checkout, and your license key arrives by email like any other order.

Two honest rules. Codes are personal: please do not post yours publicly or hand it to a class list unless we set you up with a group code for that. And comp licenses are the same full subscription as paid ones, with the same new entries every month and the same 12-month ownership promise; the only difference is the price.

Paid subscriptions from everyone else are what fund new entries and keep the plugin maintained. If you got a comp and later the library earns its keep for you, paying then, or tipping through the Buy Me a Coffee link, is welcome and never required.

## Write with the library

Place the cursor in a Markdown note in Source mode or Live Preview. Open the command palette and choose **Argument Library: Open library** for the sidebar or **Quick insert** for a modal. **Show favorites** opens the sidebar with that filter on. **Create personal template** opens a blank editor. Assign shortcuts under **Settings → Hotkeys** by searching for Argument Library.

Search for **explain evidence** and preview **Explain the link**. Combine a search with a section, purpose and favorites. Select **Clear filters** to browse the collection again. Select **Transitions** with an empty search to see relationship groups. Select **Introduction** with an empty search to browse the Academic introductions set by move, in the order an introduction runs: Orient, Problem / Question, What's at Stake, then Thesis last. From search or the results list, use the arrow keys to browse, Enter to insert the highlighted result and Escape to dismiss. Tab moves between controls.

The preview shows the destination path. The sidebar follows the last editable Markdown pane. The modal fixes its target when opened. If a target changes, return to the intended pane and place the cursor again. Close and reopen a quick-insert session to capture a new target. Reading view permits browsing. Use one cursor or selection for insertion.

With a selection, **Insert after selection** preserves the passage. **Replace selection** explicitly replaces it. The plugin inserts the template body verbatim, including any line breaks or trailing space. The first declared placeholder is selected with its brackets. Type to replace it. With no placeholders, continue at the end. Obsidian’s usual undo and redo apply.

Select a sentence or more and the Paraphrase section changes jobs: instead of one phrase's rewordings, it builds three complete options for the whole selection (Light, Moderate, Substantial) and shows them as cards. The path is one press per step: select the text, look at the panel, pick **Use this option** on the card you want (or **Copy** to take an option elsewhere). Light corrects grammar and punctuation and otherwise keeps your wording; Moderate adds sentence restructuring; Substantial restructures the most. Every option is checked against your original before it is shown: numbers, dates, citations, quotations, DOIs and headings must survive exactly, the words that carry your certainty (may, suggests, likely) must not be strengthened, and an option that fails the check is replaced by the safer one below it. When even the substantial option matches your text, the panel says so plainly: no substantial revision is recommended. After applying an option, **Restore original** puts your wording back in one click while the applied text is untouched. A collapsed **Paraphrase settings** disclosure under the options holds the controls: Professor mode (on by default), Preserve my voice (on by default), More concise, Minimal change, a tone picker, and a Do not change list for words and phrases that must stay exactly as written; the settings are stored on this device only. The passage options run on the same gated data as the phrase actions: while the paraphrase library is locked they are built from its free slice of 20 phrases, and while the word bank is locked it contributes nothing, exactly as with Paraphrase and Synonyms.

**Professor mode** is the passage flow's presiding voice, on by default: a professor of English whose instinct, on seeing writing, is to reach for synonyms and teach with them. With it on, word choices are offered at every level instead of being held back by Preserve my voice, and each option card carries **Professor's notes**: every word the option changed, the replacement used, the other alternatives the word bank offers for it, its register, and the bank's usage note where one exists, so you can see how the alternatives differ in shade and register rather than just receiving a swap. Substantial leans on the academic register, and the tone picker works through the bank's register labels at every level. Meaning still comes first: facts, numbers, citations, quotations and terms of art are not vocabulary and stay exactly as written, and every option is verified against your original before it is shown. Turn Professor mode off in Paraphrase settings to return to the quieter behavior, where Preserve my voice holds word choices back at Light and Moderate.

## Reference documents (your own sources)

The library panel doubles as a reference panel that sits beside your manuscript, so you can cross-reference your sources without switching away from your draft.

**Import.** Drag and drop files onto the library panel, or use the **Import references** button and pick files. Supported formats, stated plainly:

- **TXT and Markdown** (.txt, .md, .markdown): read directly.
- **Word** (.docx): the document text is extracted locally.
- **PDF** (.pdf, up to 20 MB): the file's text layer is extracted locally. This works for most text-based PDFs, including PDFs whose fonts use custom encodings. Scanned or image-only PDFs have no text layer, so there is nothing to import; the plugin says so instead of inventing content.

Imported text is stored in the plugin's local data file on this device. Nothing is uploaded anywhere; this feature makes no network use at all. A document longer than about a million characters is imported in its first part only, and the panel notes that.

**Libraries.** Imports land in a library named **My references**. In the sidebar panel you can add and rename libraries, move a document between libraries with its dropdown, and delete a document or a library (deleting a library moves its documents back to My references).

**Search and insert.** The one search box now searches three collections at once: the bundled patterns, your personal templates, and your imported documents. Matches from your documents appear under **From your references** as passages, each labelled with its document and library. Select a passage to preview it, then **Insert** or **Replace selection** as usual. The inserted text is the passage followed by its source in parentheses, for example “(Source: My Paper, paper.docx)”, so a borrowed statement never loses its origin.

**Never gated.** Imported documents and personal templates are yours. They import, search and insert identically whether or not you subscribe; the subscription only concerns the bundled library.

## Personal library and recovery

Use **Customize** to copy a bundled template. Personal entries offer **Duplicate**, **Edit**, **Delete** and **Favorite**. A personal entry needs a title, section, at least one purpose, body and usage guidance. Enter aliases one per line. Declare placeholder tokens in first-occurrence order using `[token] | label | optional help`. A repeated token needs one definition. A transition can have none.

Personal data lives in `<vault>/<configured settings directory>/plugins/argument-library/data.json`. The plugin serializes saves and keeps pending edits in memory after a failure. Retry in the editor or plugin settings, or export the pending work before closing Obsidian. An unrecognized stored schema locks changes and offers recovery. If the host cannot read the file itself, back up the file and repair it before reloading.

In **Settings → Argument Library**, export the personal library or choose a JSON file to import. The export contains personal templates, favorite IDs and picker preferences, along with format and bundled-data versions. No editor snapshots are exported. Imports accept up to 2 MiB. Review additions, conflicts and unknown favorite IDs. Existing personal IDs are skipped unless you explicitly select replacement. Applying imports merges known favorites and adopts the imported preferences. Invalid imports leave stored data intact. Reference documents are not part of this export format: they are your source materials and stay in this device's data file.

To uninstall, export personal work, disable the plugin, then remove its folder from the configured plugins directory. Removing that folder also removes its local personal data. For a manual update, replace only the three installation files; leave `data.json` in place.

## Build and maintain

Use npm with the supplied lockfile. Run `npm ci`, `npm test` and `npm run build`. Production runs TypeScript, bundles the source and creates the installation folder and ZIP; the ZIP is written by the build script itself, so no system `zip` executable is needed. `npm run dev` watches and rebuilds the root JavaScript bundle. See VERIFICATION.md for desktop test setup and limitations.

The community plugin ID is `argument-library`. Keep it stable across releases. The minimum supported version is 1.15.1, the desktop host exercised in the compatibility checks. Mobile is unverified and the manifest restricts installation to desktop.

- `main.ts` registers the commands, view, settings and lifecycle handlers.
- `picker.ts` shares filtering, navigation, inert preview and actions across both surfaces.
- `target.ts` captures the file, path, editor instance, document and selection and validates them before a single content transaction.
- `core.ts`, `taxonomy.json` and `library.json` define validation, search, placeholder handling and the versioned collection.
- `licensing.ts` holds the starter set membership, the lock rule, the Polar activation and re-check flow, and the 12-month rent-to-own vesting rule. Stored state also carries the vested entry ID list once vesting is earned; like the key and the Legacy marker, it is excluded from exports. `starter.json` lists the 60 starter entry IDs; `starter.mjs` regenerates it from `library.json` under the rule recorded in that file. `additions.json` lists the entry IDs added after the original 240 shipped (the 48 Classic Moves entries in 1.3.0 and the 38 Academic introductions templates in 1.5.0); Legacy installs keep the original entries permanently, while additions join the subscription unlock. The Polar organization ID and checkout URL are constants at the top of `licensing.ts`, set when the store opens.
- `personal.ts` and `storage.ts` implement editing, serialized persistence and import preview. State schema 0 migrates by retaining personal records and favorites and initializing preferences. Unknown versions are preserved for recovery. New bundled versions must retain existing IDs. Stored state also carries the license key, the Legacy marker and the vested entry list; exports deliberately exclude all three, so an export can never leak a key or transfer grandfathered or vested status.
- `bank.ts` and `bank.json` hold the word bank: 95 headwords with alternatives and shade notes in academic and professional registers, its structural validation and its headword/alternative lookup. `licensing.ts` holds its lock rule (`bankLocked`): the bank unlocks with an active license, and an install that earns 12-month vesting while running 1.4.0 or later owns it with the rest of the library through the `bank:word-bank` marker in its vested snapshot; Legacy installs and earlier vesting snapshots do not include it.
- `introductions.ts` and `introductions.json` hold the Academic introductions set: 38 essay introduction sentence templates in the Introduction section, grouped by move (Orient, Problem / Question, What's at Stake, Thesis), merged into the bundled list by `main.ts` at load. They are ordinary entries in the library schema; their IDs are listed in `additions.json`, so the standard lock rule gates them like the Classic Moves additions, and a vesting snapshot taken while running 1.5.0 or later includes them.
- `paraphrases.ts` and `paraphrases.json` hold the paraphrase library: 204 base phrases in 15 functional categories with 615 written rewordings, its structural validation, the selection matcher (exact base, listed variant, then a whole phrase contained in a longer selection) and the span locator used to replace just the phrase inside a longer selection. `licensing.ts` holds its lock rule (`paraphraseLocked`): the first 20 phrases are free to every install; the rest unlocks with an active license, and an install that earns 12-month vesting while running 1.6.0 or later owns it through the `paraphrase:library` marker in its vested snapshot; Legacy installs and earlier vesting snapshots do not include it. The library text was written for this project; its categories follow the functional structure of academic phrasebanks, and no phrasebank text ships in it.
- `references.ts` implements reference documents: local text extraction for TXT, Markdown, DOCX (zip/XML via the bundled fflate library) and PDF text layers (a small built-in extractor that follows each font's ToUnicode map), passage splitting, cross-reference search and library-group operations. It makes no network calls and its results are never passed through the license gate.
- `pipeline.ts`, `passage.ts`, `structure.ts`, `pattern.ts` and `protect.ts` implement the passage paraphrase flow, ported from the Reword plugin, which shares this project's paraphrase library and word bank. `pattern.ts` matches library patterns against a sentence with placeholder captures; `structure.ts` reads a sentence's structure and offers conservative restructurings (voice flips, clause moves, combining and splitting) behind a fluency gate; `passage.ts` layers phrase patterns, bank phrases, connectives and word swaps into one reworked passage; `protect.ts` detects protected spans (quotations, citations, numbers with units, dates, DOIs and URLs, headings, and certainty words), supplies the deterministic grammar and punctuation fixes, and verifies a finished option against the original; `pipeline.ts` runs the engine at the three strengths, applies the writer's preferences and tone, checks paragraph, heading and list structure, and substitutes a safer option whenever verification fails. `main.ts` gates the data before the pipeline runs (`gatedData`): a locked paraphrase library contributes only its free slice of 20 phrases and a locked word bank contributes nothing, mirroring the Paraphrase and Synonyms actions. The paraphrase controls are stored in `storage.ts` as a device-local preference, read leniently so older data files load with defaults, and excluded from exports like panel placement. None of these modules makes a network call.

The 0.1.1 recovery build retains the original 12-entry prototype and reconstructs missing entries and source from the build record. The collection and interface copy were written for this project. Ref-N-Write informed the browsing workflow, and They Say / I Say informed the broad writing purposes. Argument Library is independent of those products. The proposed release license for the original code and bundled writing is MIT. The Obsidian API declarations and esbuild use MIT. TypeScript uses Apache-2.0. The official sample plugin, consulted as a build reference, uses 0BSD. Obsidian supplies its runtime API. Compiled runtime code imports only that host API.

The local release backlog consists of optional placeholder tab stops, a fill-in form, discipline-specific packs and citation-manager integration.

## Official development references

- [Obsidian editor documentation](https://docs.obsidian.md/Plugins/Editor/Editor)
- [Public API definitions](https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts)
- [Sample plugin, release files and version guidance](https://github.com/obsidianmd/obsidian-sample-plugin)
- [Sample esbuild configuration](https://github.com/obsidianmd/obsidian-sample-plugin/blob/master/esbuild.config.mjs)


## Support

Argument Library is free with a starter library; the full library is a subscription ($3 a month or $30 a year), and free licenses cover students, educators, contributors, reviewers and hardship cases (see the comp policy above). If the library saves you time and you want to give extra, you can tip through the funding link on this plugin's Obsidian community page.

## Provenance

Version 1.0.0 merges two independently built editions of the library (240 entries total, no duplicates) and was verified inside Obsidian 1.15.1 on desktop: insertion in Source mode and Live Preview, insert-after and replace, undo and redo, same-file pane targeting, target-safety checks, and personal-library persistence across restart. See VERIFICATION.md.
