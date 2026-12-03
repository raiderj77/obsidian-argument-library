import { App, Notice } from "obsidian";
import {
  clear,
  results,
  taxonomy,
  tokens,
  type Entry,
  type Filter,
} from "./core";
import { problem, insert, insertText, type Target } from "./target";
import type { BankEntry } from "./bank";
import {
  firstPlaceholder,
  locatePhrase,
  type ParaphraseEntry,
  type ParaphraseMatch,
} from "./paraphrases";
import {
  INTRODUCTION_SECTION,
  INTRODUCTION_SUBHEADING,
} from "./introductions";
import { confirmWithModal } from "./personal";
import { DEFAULT_GROUP, type PassageHit, type RefDoc } from "./references";
import { isPassageSelection } from "./passage";
import { classifyStatement } from "./ideas";
import {
  filterPhrasebank,
  phrasebankPurposeName,
  phrasebankSectionName,
  PHRASEBANK_PURPOSES,
  PHRASEBANK_SECTIONS,
} from "./phrasebank";
import { AWL_SUBLISTS, frequencyTierLabel } from "./frequency";
import type { ThreeOptions } from "./pipeline";
import type { ParaphrasePrefs } from "./storage";
export interface Host {
  app: App;
  entries(): Entry[];
  favorites(): string[];
  favorite(e: Entry): void;
  edit(e: Entry, copy: boolean): void;
  remove(e: Entry): void;
  locked(e: Entry): boolean;
  unlock(): void;
  filter: Filter;
  changed(): void;
  passages(query: string): PassageHit[];
  passageText(hit: PassageHit): string;
  bankHits(query: string): BankEntry[];
  bankLocked(): boolean;
  bankWord(word: string): BankEntry[];
  paraphraseMatch(selection: string): ParaphraseMatch | null;
  paraphraseLockedEntry(e: ParaphraseEntry): boolean;
  phrasebankEntries(): Entry[];
  phrasebankLocked(): boolean;
  paraphraseFrames(): Entry[];
  optionsFor(selection: string): ThreeOptions;
  optionsGated(): boolean;
  paraphrasePrefsState(): ParaphrasePrefs;
  updateParaphrasePrefs(patch: Partial<ParaphrasePrefs>): void;
  openAsNote(d: RefDoc): void;
  importFiles(files: File[]): void;
  refDocs(): RefDoc[];
  refGroups(): string[];
  createGroup(name: string): void;
  renameGroup(oldName: string, newName: string): void;
  deleteGroup(name: string): void;
  deleteDoc(id: string): void;
  moveDoc(id: string, group: string): void;
}
export class Picker {
  idx = 0;
  matches: Entry[] = [];
  refresh: () => void;
  status: () => void;
  constructor(
    root: HTMLElement,
    host: Host,
    target: () => Target,
    dismiss: () => void,
    afterInsert: () => void,
    manage = false,
  ) {
    root.empty();
    root.addClass("argument-library");
    const filter = host.filter;
    // The lead section sits at the top of the panel and is driven by the
    // current editor selection: Paraphrase first, Synonyms under it. It
    // holds no text input, so the search box below stays the panel's
    // first input. Everything else in the panel follows below it.
    const leadEl = root.createDiv("al-lead");
    // Passage flow state: the range a just-applied option occupies in
    // the note, so the original wording can be restored in one click,
    // and whether the collapsed paraphrase settings are open, so a
    // re-render triggered by changing one does not slam them shut.
    type Applied = {
      editor: NonNullable<Target>["editor"];
      view: NonNullable<Target>["view"];
      from: NonNullable<Target>["from"];
      to: NonNullable<Target>["to"];
      appliedText: string;
      originalText: string;
    };
    let applied: Applied | null = null;
    let settingsOpen = false;
    const selectionText = (t: Target): string => {
      if (!t) return "";
      const lines = t.value.split("\n");
      const off = (pos: { line: number; ch: number }) => {
        let o = 0;
        for (let i = 0; i < pos.line; i++) o += lines[i].length + 1;
        return o + pos.ch;
      };
      return t.value.slice(off(t.from), off(t.to));
    };
    const leadKeyOf = () => {
      const t = target();
      return t ? selectionText(t).trim() : "";
    };
    const input = root.createEl("input", {
      attr: {
        "aria-label": "Search templates",
        placeholder: "Search templates",
        type: "search",
      },
    });
    input.value = filter.query;
    let selectedPassage: PassageHit | null = null;
    const passageKey = (h: PassageHit) => h.docId + ":" + h.index;
    const update = () => {
      this.idx = 0;
      selectedPassage = null;
      this.refresh();
      host.changed();
    };
    input.oninput = () => {
      filter.query = input.value;
      update();
    };
    const selects = [
      ["section", taxonomy.sections],
      ["purpose", taxonomy.purposes],
    ] as const;
    const sync: (() => void)[] = [];
    for (const [key, options] of selects) {
      const sel = root.createEl("select", { attr: { "aria-label": key } });
      sel.createEl("option", { text: "All " + key + "s", value: "" });
      for (const item of options)
        sel.createEl("option", { text: item, value: item });
      sync.push(() => (sel.value = filter[key]));
      sel.onchange = () => {
        filter[key] = sel.value;
        update();
      };
    }
    const action = (parent: HTMLElement, name: string, cb: () => void) => {
      const b = parent.createEl("button", { text: name });
      b.onclick = cb;
      return b;
    };
    const row = root.createDiv("actions");
    const fav = action(row, "Favorites only", () => {
      filter.favorites = !filter.favorites;
      update();
    });
    action(row, "Clear filters", () => {
      Object.assign(filter, clear());
      update();
    });
    // Reference import: a file picker button plus drag-and-drop of files
    // from the operating system onto the panel (Ref-N-Write style). Only
    // OS file drags carry the "Files" type; Obsidian's internal drags do
    // not, so they pass through untouched.
    const importRow = root.createDiv("actions");
    const fileInput = root.createEl("input", {
      cls: "al-hidden",
      attr: {
        type: "file",
        accept: ".txt,.md,.markdown,.docx,.pdf",
        multiple: "",
        "aria-label": "Import your writing or reference documents",
      },
    });
    action(importRow, "Import your writing", () => fileInput.click());
    fileInput.onchange = () => {
      if (fileInput.files?.length) host.importFiles([...fileInput.files]);
      fileInput.value = "";
    };
    root.addEventListener("dragover", (ev) => {
      if (ev.dataTransfer?.types.includes("Files")) {
        ev.preventDefault();
        root.addClass("al-drop-active");
      }
    });
    root.addEventListener("dragleave", () => root.removeClass("al-drop-active"));
    root.addEventListener("drop", (ev) => {
      if (ev.dataTransfer?.types.includes("Files")) {
        ev.preventDefault();
        root.removeClass("al-drop-active");
        if (ev.dataTransfer.files.length) host.importFiles([...ev.dataTransfer.files]);
      }
    });
    const list = root.createDiv("al-results"),
      passagesEl = root.createDiv("al-passages"),
      bankEl = root.createDiv("al-bank"),
      phrasebankEl = root.createDiv("al-phrasebank"),
      preview = root.createDiv(),
      manageEl = manage ? root.createDiv("al-manage") : null;
    let status: HTMLElement,
      primary: HTMLButtonElement,
      replace: HTMLButtonElement,
      selectedLocked = false;
    const commit = (replacing: boolean) => {
      const e = this.matches[this.idx],
        t = target();
      if (!e) return;
      if (host.locked(e)) {
        new Notice(
          "This entry is part of the full library. Unlock it under Settings → Argument Library → License.",
        );
        return;
      }
      if (problem(host.app, t)) return;
      afterInsert();
      try {
        insert(host.app, t, e, replacing);
      } catch (err) {
        new Notice(String(err));
      }
    };
    const commitPassage = (replacing: boolean) => {
      const hit = selectedPassage,
        t = target();
      if (!hit) return;
      const reason = problem(host.app, t);
      if (reason) {
        new Notice(reason);
        return;
      }
      afterInsert();
      try {
        const text = host.passageText(hit);
        const offset = insertText(host.app, t, text, replacing);
        const ed = t!.editor,
          end = ed.offsetToPos(offset + text.length);
        ed.setSelection(end, end);
      } catch (err) {
        new Notice(String(err));
      }
    };
    // Word bank: picking an alternative inserts it at the target. When the
    // writer has text selected (usually the word they want to swap), the
    // alternative replaces the selection; otherwise it inserts at the
    // cursor. The bank is subscription content, so the lock is checked
    // here as well as in the rendering below.
    const commitBank = (text: string) => {
      const t = target();
      if (host.bankLocked()) {
        new Notice(
          "The word bank is part of the full library. Unlock it under Settings → Argument Library → License.",
        );
        return;
      }
      const reason = problem(host.app, t);
      if (reason) {
        new Notice(reason);
        return;
      }
      afterInsert();
      try {
        const replacing =
          JSON.stringify(t!.from) !== JSON.stringify(t!.to);
        const offset = insertText(host.app, t, text, replacing);
        const ed = t!.editor,
          end = ed.offsetToPos(offset + text.length);
        ed.setSelection(end, end);
      } catch (err) {
        new Notice(String(err));
      }
    };
    // Paraphrase: picking a rewording replaces the selected phrase with
    // it. On a contained match the selection is longer than the phrase,
    // so only the phrase's own span inside the selection is replaced and
    // the surrounding text is left exactly as written. The first
    // placeholder in the rewording is selected afterwards, ready to fill
    // in, the way template insertion behaves.
    const commitParaphrase = (text: string, m: ParaphraseMatch) => {
      const t = target();
      const reason = problem(host.app, t);
      if (reason) {
        new Notice(reason);
        return;
      }
      const ed = t!.editor;
      let from = t!.from,
        to = t!.to;
      if (m.kind === "contained") {
        const loc = locatePhrase(selectionText(t), m.matched);
        if (!loc) {
          new Notice(
            "That phrase could not be located in the selection any more. Select it again.",
          );
          return;
        }
        const base = ed.posToOffset(t!.from);
        from = ed.offsetToPos(base + loc.at);
        to = ed.offsetToPos(base + loc.at + loc.length);
      }
      afterInsert();
      try {
        const offset = ed.posToOffset(from);
        ed.transaction({ changes: [{ from, to, text }] }, "argument-library");
        host.app.workspace.setActiveLeaf(t!.view.leaf, { focus: true });
        ed.focus();
        const ph = firstPlaceholder(text);
        if (ph) {
          const s = ed.offsetToPos(offset + ph.at);
          ed.setSelection(s, ed.offsetToPos(offset + ph.at + ph.token.length));
        } else {
          const end = ed.offsetToPos(offset + text.length);
          ed.setSelection(end, end);
        }
      } catch (err) {
        new Notice(String(err));
      }
    };
    // Passage options: picking one replaces the whole selection with
    // the option's text, and the applied range is remembered so the
    // original wording can be restored in one click. The restore is
    // offered only while the note still holds exactly the applied
    // text at that range; any edit, undo, or new selection clears it.
    const commitOption = (text: string) => {
      const t = target();
      const reason = problem(host.app, t);
      if (reason) {
        new Notice(reason);
        return;
      }
      const originalText = selectionText(t);
      afterInsert();
      try {
        const offset = insertText(host.app, t, text, true);
        const ed = t!.editor,
          from = t!.from,
          to = ed.offsetToPos(offset + text.length);
        ed.setSelection(from, to);
        applied = {
          editor: ed,
          view: t!.view,
          from,
          to,
          appliedText: text,
          originalText,
        };
        renderLead();
      } catch (err) {
        new Notice(String(err));
      }
    };
    const restoreOriginal = () => {
      if (!applied) return;
      const current = applied;
      try {
        if (
          current.editor.getRange(current.from, current.to) !==
          current.appliedText
        ) {
          new Notice(
            "The applied text has changed, so the original cannot be restored from here. Undo in the note still works.",
          );
          applied = null;
          renderLead();
          return;
        }
        const ed = current.editor,
          offset = ed.posToOffset(current.from);
        ed.transaction(
          {
            changes: [
              { from: current.from, to: current.to, text: current.originalText },
            ],
          },
          "argument-library",
        );
        host.app.workspace.setActiveLeaf(current.view.leaf, { focus: true });
        ed.focus();
        const end = ed.offsetToPos(offset + current.originalText.length);
        ed.setSelection(current.from, end);
        applied = null;
        new Notice("Original wording restored.");
        renderLead();
      } catch (err) {
        new Notice(String(err));
      }
    };
    // The three passage options as plain cards: the full text, a
    // one-line summary of what changed and how confident the pipeline
    // is in it, and the two things a writer does with an option, use
    // it or copy it. No per-word editing: the options are the unit.
    const renderPassageOptions = (sel: string) => {
      const three = host.optionsFor(sel);
      if (host.optionsGated()) {
        leadEl.createEl("p", {
          cls: "al-locked-note",
          text: "These options are built from the free scope: the first 20 paraphrase phrases, with the word bank locked. A subscription unlocks the full paraphrase library and the word bank for passage paraphrasing too.",
        });
        const unlockRow = leadEl.createDiv("actions");
        action(unlockRow, "Unlock the full library", () => host.unlock());
      }
      three.options.forEach((option, i) => {
        const card = leadEl.createDiv("al-option");
        card.createEl("strong", {
          text: "Option " + (i + 1) + " · " + option.label,
        });
        const pre = card.createEl("pre");
        pre.setText(option.text);
        card.createEl("p", {
          text: option.changes.length
            ? option.changes
                .map(
                  (c) =>
                    c.label +
                    " ×" +
                    c.count +
                    " (" +
                    c.confidence +
                    " confidence)",
                )
                .join("; ")
            : "No changes from your text.",
        });
        if (option.fellBackFrom)
          card.createEl("p", {
            text: "A stronger rewrite at this level was set aside because it could not be verified against your original; this is the safer option.",
          });
        // The professor's notes: what this option changed each word
        // to, what else the word could have been, and how the
        // alternatives differ, so the swap teaches instead of just
        // landing. Only present when professor mode built the options.
        if (option.notes.length) {
          card.createEl("p", { text: "Professor's notes" });
          for (const n of option.notes.slice(0, 8)) {
            const parts = [n.original + " -> " + n.chosen];
            if (n.alternatives.length)
              parts.push("also: " + n.alternatives.slice(0, 4).join(", "));
            if (n.register) parts.push(n.register);
            // The word's Academic Word List tier, when it has one:
            // how core the vocabulary is, next to the register, the
            // way the professor would flag it. Display only; the
            // swap itself always uses the bare word.
            const tier = frequencyTierLabel(n.chosen, AWL_SUBLISTS);
            if (tier) parts.push(tier);
            if (n.note) parts.push(n.note);
            card.createEl("p", { text: parts.join(" · ") });
          }
        }
        const rowEl = card.createDiv("actions");
        action(rowEl, "Use this option", () => commitOption(option.text));
        action(rowEl, "Copy", () => {
          void navigator.clipboard.writeText(option.text);
          new Notice("Option " + (i + 1) + " copied.");
        });
      });
      if (three.options[2]?.unchanged)
        leadEl.createEl("p", {
          text: "No substantial revision is recommended. The original wording is already clear.",
        });
    };
    // The passage controls, in a collapsed disclosure under the
    // options so the common path (select, press, pick an option) never
    // has to step over them. Every control saves as it changes and the
    // options rebuild with the new settings; the disclosure remembers
    // that it was open across the rebuild.
    const renderParaphraseSettings = () => {
      const prefs = host.paraphrasePrefsState();
      const details = leadEl.createEl("details", {
        cls: "al-pipe-settings",
      });
      if (settingsOpen) details.open = true;
      details.addEventListener("toggle", () => {
        settingsOpen = details.open;
      });
      details.createEl("summary", { text: "Paraphrase settings" });
      const toggle = (
        label: string,
        checked: boolean,
        patch: (v: boolean) => Partial<ParaphrasePrefs>,
      ) => {
        const rowEl = details.createEl("label");
        const box = rowEl.createEl("input", { attr: { type: "checkbox" } });
        box.checked = checked;
        rowEl.createSpan({ text: " " + label });
        box.onchange = () => {
          host.updateParaphrasePrefs(patch(box.checked));
          renderLead();
        };
      };
      toggle("Professor mode", prefs.professorMode, (v) => ({
        professorMode: v,
      }));
      toggle("Preserve my voice", prefs.preserveVoice, (v) => ({
        preserveVoice: v,
      }));
      toggle("More concise", prefs.concise, (v) => ({ concise: v }));
      toggle("Minimal change", prefs.minimalChange, (v) => ({
        minimalChange: v,
      }));
      const toneRow = details.createEl("label");
      toneRow.createSpan({ text: "Tone " });
      const tone = toneRow.createEl("select", {
        attr: { "aria-label": "Tone" },
      });
      for (const [value, label] of [
        ["neutral", "Neutral"],
        ["formal", "More formal"],
        ["natural", "More natural"],
        ["simpler", "Simpler wording"],
      ] as const)
        tone.createEl("option", { text: label, value });
      tone.value = prefs.tone;
      tone.onchange = () => {
        host.updateParaphrasePrefs({
          tone: tone.value as ParaphrasePrefs["tone"],
        });
        renderLead();
      };
      const dncRow = details.createEl("label");
      dncRow.createSpan({
        text: "Do not change (one word or phrase per line)",
      });
      const dnc = dncRow.createEl("textarea", {
        attr: { "aria-label": "Do not change", rows: "3" },
      });
      dnc.value = prefs.doNotChange;
      dnc.onchange = () => {
        host.updateParaphrasePrefs({ doNotChange: dnc.value });
        renderLead();
      };
    };
    // The academic phrasebank browser: its own section and purpose
    // filters over its own taxonomy (phrasebank.ts), kept apart from
    // the main library's filters because the two taxonomies differ and
    // the stored preferences are validated against the main taxonomy
    // only. Entries render like main library entries (title, guidance,
    // the template with its slots marked), under the phrasebank's own
    // lock. There is no Favorite button here: stored favorites are
    // validated against the main library's ID shapes, which the
    // phrasebank's IDs (bundled:thesis:01, bank:methods:001) do not
    // match, so offering one would corrupt the stored data on load.
    let pbSection = "",
      pbPurpose = "",
      pbSelected: Entry | null = null;
    const commitPhrasebank = (e: Entry, replacing: boolean) => {
      const t = target();
      if (host.phrasebankLocked()) {
        new Notice(
          "The phrasebank is part of the full library. Unlock it under Settings → Argument Library → License.",
        );
        return;
      }
      const reason = problem(host.app, t);
      if (reason) {
        new Notice(reason);
        return;
      }
      afterInsert();
      try {
        insert(host.app, t, e, replacing);
      } catch (err) {
        new Notice(String(err));
      }
    };
    const renderPhrasebank = () => {
      phrasebankEl.empty();
      phrasebankEl.createEl("strong", { text: "Phrasebank" });
      const selects = phrasebankEl.createDiv();
      const sectionSel = selects.createEl("select", {
        attr: { "aria-label": "Phrasebank section" },
      });
      sectionSel.createEl("option", { text: "All sections", value: "" });
      for (const s of PHRASEBANK_SECTIONS)
        sectionSel.createEl("option", { text: s.name, value: s.id });
      sectionSel.value = pbSection;
      sectionSel.onchange = () => {
        pbSection = sectionSel.value;
        pbSelected = null;
        renderPhrasebank();
      };
      const purposeSel = selects.createEl("select", {
        attr: { "aria-label": "Phrasebank purpose" },
      });
      purposeSel.createEl("option", { text: "All purposes", value: "" });
      for (const p of PHRASEBANK_PURPOSES)
        purposeSel.createEl("option", { text: p.name, value: p.id });
      purposeSel.value = pbPurpose;
      purposeSel.onchange = () => {
        pbPurpose = purposeSel.value;
        pbSelected = null;
        renderPhrasebank();
      };
      const locked = host.phrasebankLocked();
      const matches = filterPhrasebank(
        host.phrasebankEntries(),
        pbSection,
        pbPurpose,
      );
      phrasebankEl.createEl("p", {
        text:
          matches.length +
          (matches.length === 1 ? " template" : " templates") +
          " · model sentences for each part of a research paper, with slots to fill in your own wording.",
      });
      const pbList = phrasebankEl.createDiv("al-results");
      const shown = matches.slice(0, 100);
      for (const e of shown) {
        const b = action(pbList, locked ? e.title + " (locked)" : e.title, () => {
          pbSelected = e;
          renderPhrasebank();
        });
        b.setAttr("aria-pressed", String(pbSelected?.id === e.id));
      }
      if (matches.length > shown.length)
        phrasebankEl.createEl("p", {
          text:
            "Showing the first " +
            shown.length +
            " — pick a section or purpose to narrow the list.",
        });
      if (locked) {
        phrasebankEl.createEl("p", {
          cls: "al-locked-note",
          text: "The phrasebank is part of the full library: 860 academic sentence templates across the sections of a research paper. It unlocks with a subscription. Free licenses are available for students, educators, contributors and hardship cases; see the License section in this plugin's settings.",
        });
        const unlockRow = phrasebankEl.createDiv("actions");
        action(unlockRow, "Unlock the full library", () => host.unlock());
      }
      const e = pbSelected;
      if (!e || !matches.includes(e)) return;
      const detail = phrasebankEl.createDiv();
      detail.createEl("h3", { text: e.title });
      detail.createEl("p", {
        text: [
          phrasebankSectionName(e.section),
          ...e.purposes.map(phrasebankPurposeName),
        ].join(" · "),
      });
      if (locked) {
        detail.createEl("p", {
          cls: "al-locked-note",
          text: "Full library entry. This free install shows the title and guidance; the template itself unlocks with a subscription.",
        });
      } else {
        const pre = detail.createEl("pre");
        let end = 0;
        for (const p of tokens(e)) {
          pre.appendText(e.body.slice(end, p.at));
          pre.createEl("mark", { text: p.token });
          end = p.at + p.token.length;
        }
        pre.appendText(e.body.slice(end));
      }
      detail.createEl("strong", { text: "When to use" });
      detail.createEl("p", { text: e.guidance });
      if (!locked) {
        const buttons = detail.createDiv("actions");
        const t = target(),
          hasSelection =
            !!t && JSON.stringify(t.from) !== JSON.stringify(t.to);
        action(buttons, hasSelection ? "Insert after selection" : "Insert", () =>
          commitPhrasebank(e, false),
        );
        if (hasSelection)
          action(buttons, "Replace selection", () =>
            commitPhrasebank(e, true),
          );
      }
    };
    // Paraphrasing ideas: read the current selection as a statement in
    // a paper, name what it is doing, and route to the phrasebank
    // templates written for that job (ideas.ts). Rendered on demand
    // under the paraphrase content and kept across lead re-renders
    // while the selection it was asked for stands.
    let ideasFor: string | null = null;
    const renderIdeas = (text: string) => {
      const routes = classifyStatement(text);
      if (!routes.length) {
        leadEl.createEl("p", {
          text: "No clear statement type spotted in that text. Browse the Phrasebank by section instead.",
        });
        return;
      }
      const locked = host.phrasebankLocked();
      leadEl.createEl("p", {
        text:
          "This reads as: " +
          phrasebankSectionName(routes[0].section) +
          " · " +
          phrasebankPurposeName(routes[0].purpose),
      });
      for (const route of routes) {
        const matches = filterPhrasebank(
          host.phrasebankEntries(),
          route.section,
          route.purpose,
        );
        const rowEl = leadEl.createDiv("actions");
        rowEl.createSpan({
          text:
            phrasebankSectionName(route.section) +
            " · " +
            phrasebankPurposeName(route.purpose) +
            " (" +
            matches.length +
            ")",
        });
        action(rowEl, "Show in Phrasebank", () => {
          pbSection = route.section;
          pbPurpose = route.purpose;
          pbSelected = null;
          renderPhrasebank();
          phrasebankEl.scrollIntoView({ block: "nearest" });
        });
        // Template bodies are the subscription content, so a locked
        // install gets the routes and counts only, the same treatment
        // locked entries get in the main list.
        if (!locked)
          for (const e of matches.slice(0, 3))
            leadEl.createEl("p", { text: e.body });
      }
      if (locked) {
        leadEl.createEl("p", {
          cls: "al-locked-note",
          text: "The phrasebank templates behind these routes are part of the full library and unlock with a subscription.",
        });
        const unlockRow = leadEl.createDiv("actions");
        action(unlockRow, "Unlock the full library", () => host.unlock());
      }
    };
    // The lead section, rebuilt whenever the selection changes. A
    // paraphrase miss is stated plainly and answered with the existing
    // paraphrase frames from the main library; nothing is dressed up as
    // coverage the library does not have.
    let lastLeadKey = "";
    const renderLead = () => {
      leadEl.empty();
      const t = target();
      const sel = t ? selectionText(t).trim() : "";
      leadEl.createEl("strong", { text: "Paraphrase" });
      // A just-applied passage option leaves its range in the note.
      // While the note still holds exactly that text there, this
      // section offers the one-click restore of the original wording
      // instead of fresh options; any edit, undo, or genuinely new
      // selection clears it and normal rendering resumes.
      let appliedShown = false;
      if (applied) {
        let holds = false;
        try {
          holds =
            applied.editor.getRange(applied.from, applied.to) ===
            applied.appliedText;
        } catch {
          holds = false;
        }
        if (!holds) applied = null;
        else if (
          sel &&
          sel !== applied.appliedText.trim() &&
          sel !== applied.originalText.trim()
        )
          applied = null;
        if (applied) {
          appliedShown = true;
          leadEl.createEl("p", { text: "Paraphrase applied." });
          const rowEl = leadEl.createDiv("actions");
          action(rowEl, "Restore original", restoreOriginal);
        }
      }
      if (appliedShown) {
        // The synonyms section below still renders for the selection.
      } else if (!sel) {
        leadEl.createEl("p", {
          text: "Select a phrase in your note and its rewordings appear here; select a sentence or more and you get three full options (Light, Moderate, Substantial) instead. The library holds 204 common academic phrases with several rewordings each, and it works entirely offline.",
        });
      } else {
        const m = host.paraphraseMatch(sel);
        if (isPassageSelection(sel) && (!m || m.kind === "contained")) {
          renderPassageOptions(sel);
        } else if (!m) {
          leadEl.createEl("p", {
            text: "That selection is not in the paraphrase library yet. These frames can still help you put a source into your own words:",
          });
          const frames = host.paraphraseFrames();
          if (frames.length) {
            const rowEl = leadEl.createDiv("actions");
            for (const f of frames)
              action(rowEl, f.title, () => {
                filter.query = f.title;
                update();
              });
          }
        } else if (host.paraphraseLockedEntry(m.entry)) {
          leadEl.createEl("p", { text: "In the library: " + m.entry.base });
          leadEl.createEl("p", {
            cls: "al-locked-note",
            text: "This phrase sits beyond the free slice of the paraphrase library: the first 20 phrases are free, and the full library unlocks with a subscription. Free licenses are available for students, educators, contributors and hardship cases; see the License section in this plugin's settings.",
          });
          const rowEl = leadEl.createDiv("actions");
          action(rowEl, "Unlock the full library", () => host.unlock());
        } else {
          leadEl.createEl("p", {
            text:
              "In the library: " + m.entry.base + " · " + m.entry.category,
          });
          const listEl = leadEl.createDiv("al-para-list");
          for (const r of m.entry.rewordings)
            action(listEl, r, () => commitParaphrase(r, m));
        }
      }
      // Paraphrasing ideas sit with the paraphrase content they
      // describe: one button, and the routes render under it while
      // the selection they were asked for stands.
      if (sel) {
        const ideasRow = leadEl.createDiv("actions");
        action(ideasRow, "Paraphrasing ideas", () => {
          ideasFor = ideasFor === sel ? null : sel;
          renderLead();
        });
        if (ideasFor === sel) renderIdeas(sel);
      } else {
        ideasFor = null;
      }
      renderParaphraseSettings();
      leadEl.createEl("strong", { text: "Synonyms" });
      if (!sel) {
        leadEl.createEl("p", {
          text: "Select a single word and every alternative the word bank holds for it appears here, ready to swap in.",
        });
        return;
      }
      if (sel.split(/\s+/).length > 3) {
        leadEl.createEl("p", {
          text: "Synonyms work on a single word or a short phrase; the current selection runs longer than that.",
        });
        return;
      }
      const hits = host.bankWord(sel);
      if (!hits.length) {
        leadEl.createEl("p", {
          text: 'The word bank holds no entry for "' + sel + '".',
        });
        return;
      }
      const locked = host.bankLocked();
      for (const hit of hits) {
        const rowEl = leadEl.createDiv("al-bank-row");
        rowEl.createEl("strong", {
          text: locked ? hit.headword + " (locked)" : hit.headword,
        });
        rowEl.createSpan({ text: hit.register + " · " + hit.group });
        if (!locked) {
          const alts = rowEl.createDiv("actions");
          for (const alt of hit.alternatives) {
            // An Academic Word List tier rides on the button's label
            // when the word is listed; the click still swaps in the
            // bare word, never the label.
            const tier = frequencyTierLabel(alt, AWL_SUBLISTS);
            action(alts, tier ? alt + " · " + tier : alt, () =>
              commitBank(alt),
            );
          }
          if (hit.note) rowEl.createEl("p", { text: hit.note });
        }
      }
      if (locked) {
        leadEl.createEl("p", {
          cls: "al-locked-note",
          text: "The word bank is part of the full library: 95 headwords with hand-picked alternatives in academic and professional registers. It unlocks with a subscription. Free licenses are available for students, educators, contributors and hardship cases; see the License section in this plugin's settings.",
        });
        const rowEl = leadEl.createDiv("actions");
        action(rowEl, "Unlock the full library", () => host.unlock());
      }
    };
    this.status = () => {
      const k = leadKeyOf();
      if (k !== lastLeadKey) {
        lastLeadKey = k;
        renderLead();
      }
      if (!primary || selectedLocked || selectedPassage) return;
      const t = target(),
        reason = problem(host.app, t),
        selected = t && JSON.stringify(t.from) !== JSON.stringify(t.to);
      status.setText([t?.path, reason].filter(Boolean).join(" · "));
      primary.disabled = !!reason;
      primary.setText(selected ? "Insert after selection" : "Insert");
      replace.hidden = !selected;
      replace.disabled = !!reason;
    };
    this.refresh = () => {
      input.value = filter.query;
      sync.forEach((fn) => fn());
      lastLeadKey = leadKeyOf();
      renderLead();
      fav.setAttr("aria-pressed", String(filter.favorites));
      this.matches = results(host.entries(), filter, host.favorites());
      this.idx = Math.min(this.idx, Math.max(0, this.matches.length - 1));
      // Two sections browse by group with no query: Transitions by
      // relationship group, and the Introduction section by move group
      // (Orient, Problem / Question, What's at Stake, Thesis last), the
      // order taxonomy.groups lists them in.
      const grouped =
        (filter.section === "Transitions" ||
          filter.section === INTRODUCTION_SECTION) &&
        !filter.query.trim();
      if(grouped)this.matches.sort((a,b)=>taxonomy.groups.indexOf(a.group||"")-taxonomy.groups.indexOf(b.group||""));
      const focused=list.contains(activeDocument.activeElement);
      list.empty();
      preview.empty();
      this.matches.forEach((e, i) => {
        if(grouped&&filter.section===INTRODUCTION_SECTION&&!i)list.createEl("strong",{text:INTRODUCTION_SUBHEADING});
        if(grouped&&(!i||this.matches[i-1].group!==e.group))list.createEl("strong",{text:e.group||"Other transitions"});
        const b = action(list, host.locked(e) ? e.title + " (locked)" : e.title, () => {
          this.idx = i;
          selectedPassage = null;
          this.refresh();
          (list.querySelectorAll('button')[i] as HTMLElement)?.focus();
        });
        b.setAttr("aria-pressed", String(i === this.idx));
        b.tabIndex = i === this.idx ? 0 : -1;
      });
      // Passage results from the writer's own reference documents. They
      // are never locked: imported material belongs to the user.
      const hits = filter.query.trim() ? host.passages(filter.query) : [];
      passagesEl.empty();
      if (hits.length) {
        passagesEl.createEl("strong", { text: "From your references" });
        const plist = passagesEl.createDiv("al-results");
        for (const hit of hits) {
          const label =
            hit.title +
            " · " +
            (hit.passage.length > 90 ? hit.passage.slice(0, 90) + "…" : hit.passage);
          const b = action(plist, label, () => {
            selectedPassage = hit;
            this.refresh();
          });
          b.setAttr(
            "aria-pressed",
            String(!!selectedPassage && passageKey(selectedPassage) === passageKey(hit)),
          );
        }
      }
      if (
        selectedPassage &&
        !hits.some((h) => passageKey(h) === passageKey(selectedPassage!))
      )
        selectedPassage = null;
      // Word bank results for the same query. Headwords stay visible
      // while locked, like locked entry titles; the alternatives and the
      // shade notes are the subscription content.
      const bankHits = filter.query.trim() ? host.bankHits(filter.query) : [];
      bankEl.empty();
      if (bankHits.length) {
        bankEl.createEl("strong", { text: "Word alternatives" });
        const bankIsLocked = host.bankLocked();
        for (const hit of bankHits) {
          const rowEl = bankEl.createDiv("al-bank-row");
          rowEl.createEl("strong", {
            text: bankIsLocked ? hit.headword + " (locked)" : hit.headword,
          });
          rowEl.createSpan({
            text: hit.register + " · " + hit.group,
          });
          if (!bankIsLocked) {
            const alts = rowEl.createDiv("actions");
            for (const alt of hit.alternatives) {
              const tier = frequencyTierLabel(alt, AWL_SUBLISTS);
              action(alts, tier ? alt + " · " + tier : alt, () =>
                commitBank(alt),
              );
            }
            if (hit.note) rowEl.createEl("p", { text: hit.note });
          }
        }
        if (bankIsLocked) {
          bankEl.createEl("p", {
            cls: "al-locked-note",
            text: "The word bank is part of the full library: 95 headwords with hand-picked alternatives in academic and professional registers. It unlocks with a subscription. Free licenses are available for students, educators, contributors and hardship cases; see the License section in this plugin's settings.",
          });
          const unlockRow = bankEl.createDiv("actions");
          action(unlockRow, "Unlock the full library", () => host.unlock());
        }
      }
      renderPhrasebank();
      const renderManage = () => {
        if (!manageEl) return;
        manageEl.empty();
        const docs = host.refDocs(),
          groups = host.refGroups();
        manageEl.createEl("strong", { text: "Reference libraries" });
        const grow = manageEl.createDiv("actions");
        const ginput = grow.createEl("input", {
          attr: { type: "text", placeholder: "New library name", "aria-label": "New library name" },
        });
        action(grow, "Add library", () => {
          const name = ginput.value.trim();
          if (name) host.createGroup(name);
        });
        for (const g of groups) {
          const inGroup = docs.filter((d) => d.group === g);
          const head = manageEl.createDiv("al-ref-group");
          head.createEl("strong", { text: g + " (" + inGroup.length + ")" });
          const rinput = head.createEl("input", {
            attr: { type: "text", "aria-label": "Rename library " + g },
          });
          rinput.value = g;
          action(head, "Rename", () => host.renameGroup(g, rinput.value));
          if (g !== DEFAULT_GROUP)
            action(head, "Delete library", () => {
              void confirmWithModal(
                host.app,
                'Delete the library "' +
                  g +
                  '"? Its documents move to ' +
                  DEFAULT_GROUP +
                  ".",
                "Delete library",
              ).then((ok) => {
                if (ok) host.deleteGroup(g);
              });
            });
          for (const d of inGroup) {
            const docRow = manageEl.createDiv("al-ref-doc");
            docRow.createSpan({
              text: d.title + " (" + d.fileName + ")" + (d.truncated ? " : first part only, the file was very long" : ""),
            });
            const sel = docRow.createEl("select", {
              attr: { "aria-label": "Library for " + d.title },
            });
            for (const gg of groups) sel.createEl("option", { text: gg, value: gg });
            sel.value = d.group;
            sel.onchange = () => host.moveDoc(d.id, sel.value);
            action(docRow, "Open as note", () => host.openAsNote(d));
            action(docRow, "Delete", () => {
              void confirmWithModal(
                host.app,
                "Delete " + d.title + " from your references?",
              ).then((ok) => {
                if (ok) host.deleteDoc(d.id);
              });
            });
          }
        }
        if (!docs.length)
          manageEl.createEl("p", {
            text: "Nothing imported yet. Use Import your writing to bring in your own drafts and papers, or drop PDF, Word, TXT or Markdown files on this panel. Imported material stays on this device, its passages become searchable here, and Open as note turns any document into an editable note. Supported: .txt, .md, .docx, .pdf (text layer).",
          });
      };
      if (selectedPassage) {
        const hit = selectedPassage;
        preview.createEl("h3", { text: hit.title });
        preview.createEl("p", {
          text: ["From your references", hit.group, hit.fileName].filter(Boolean).join(" · "),
        });
        const pre = preview.createEl("pre");
        pre.setText(hit.passage);
        preview.createEl("p", {
          text: "Inserting adds the passage with its source named after it.",
        });
        const buttons = preview.createDiv("actions");
        const t = target(),
          reason = problem(host.app, t),
          hasSelection = !!t && JSON.stringify(t.from) !== JSON.stringify(t.to);
        const ins = action(buttons, hasSelection ? "Insert after selection" : "Insert", () =>
          commitPassage(false),
        );
        ins.disabled = !!reason;
        if (hasSelection) {
          const rep = action(buttons, "Replace selection", () => commitPassage(true));
          rep.disabled = !!reason;
        }
        if (reason) preview.createEl("p", { text: reason });
        renderManage();
        return;
      }
      const e = this.matches[this.idx];
      if (!e) {
        preview.setText(
          host.entries().length
            ? "No matching templates. Clear filters to browse all entries."
            : "The library is empty.",
        );
        renderManage();
        return;
      }
      preview.createEl("h3", { text: e.title });
      preview.createEl("p", {
        text: [e.section, e.group, ...e.purposes].filter(Boolean).join(" · "),
      });
      selectedLocked = host.locked(e);
      if (selectedLocked) {
        preview.createEl("p", {
          cls: "al-locked-note",
          text: "Full library entry. This free install shows the title and guidance; the template itself unlocks with a subscription. Free licenses are available for students, educators, contributors and hardship cases; see the License section in this plugin's settings.",
        });
      } else {
        const pre = preview.createEl("pre");
        let end = 0;
        for (const p of tokens(e)) {
          pre.appendText(e.body.slice(end, p.at));
          pre.createEl("mark", { text: p.token });
          end = p.at + p.token.length;
        }
        pre.appendText(e.body.slice(end));
      }
      preview.createEl("strong", { text: "When to use" });
      preview.createEl("p", { text: e.guidance });
      if(!selectedLocked&&e.example){preview.createEl("strong",{text:"Illustrative example"});preview.createEl("p",{text:e.example})}
      status = preview.createEl("p", { attr: { "aria-live": "polite" } });
      const buttons = preview.createDiv("actions");
      if (selectedLocked) {
        action(buttons, "Unlock the full library", () => host.unlock());
      } else {
        primary = action(buttons, "Insert", () => commit(false));
        replace = action(buttons, "Replace selection", () => commit(true));
      }
      action(
        buttons,
        host.favorites().includes(e.id) ? "Unfavorite" : "Favorite",
        () => {
          host.favorite(e);
          this.refresh();
        },
      );
      if (!selectedLocked) {
        action(buttons, e.origin === "bundled" ? "Customize" : "Duplicate", () =>
          host.edit(e, true),
        );
        if (e.origin === "personal") {
          action(buttons, "Edit", () => host.edit(e, false));
          action(buttons, "Delete", () => host.remove(e));
        }
      }
      renderManage();
      this.status();if(focused)list.querySelectorAll("button")[this.idx]?.focus();
    };
    root.onkeydown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        dismiss();
        return;
      }
      if (ev.target !== input && !list.contains(ev.target as Node)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        ev.stopPropagation();
        commit(false);
      } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        ev.stopPropagation();
        const inList = ev.target !== input;
        this.idx = Math.max(
          0,
          Math.min(
            this.matches.length - 1,
            this.idx + (ev.key === "ArrowDown" ? 1 : -1),
          ),
        );
        this.refresh();
        const el = list.querySelectorAll('button')[this.idx] as HTMLElement;
        el?.scrollIntoView({ block: "nearest" });
        if (inList) el?.focus();
      }
    };
    this.refresh();
  }
}
