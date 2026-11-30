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
  paraphraseFrames(): Entry[];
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
      if (!sel) {
        leadEl.createEl("p", {
          text: "Select a phrase in your note and its rewordings appear here. The library holds 204 common academic phrases with several rewordings each, and it works entirely offline.",
        });
      } else {
        const m = host.paraphraseMatch(sel);
        if (!m) {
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
          for (const alt of hit.alternatives)
            action(alts, alt, () => commitBank(alt));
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
            for (const alt of hit.alternatives)
              action(alts, alt, () => commitBank(alt));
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
