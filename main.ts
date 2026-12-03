import {
  App,
  Plugin,
  MarkdownView,
  ItemView,
  WorkspaceLeaf,
  Modal,
  Notice,
  requestUrl,
} from "obsidian";
import data from "./library.json";
import { clear, validate, type Entry } from "./core";
import { Picker } from "./picker";
import { capture, type Target } from "./target";
import {
  Store,
  isLegacyData,
  type LicenseState,
  type ParaphrasePrefs,
} from "./storage";
import {
  buildThreeOptions,
  gatedData,
  type PipelinePrefs,
  type ThreeOptions,
} from "./pipeline";
import {
  entryLocked,
  bankLocked as bankIsLocked,
  paraphraseLocked as paraphraseIsLocked,
  BANK_VEST_ID,
  PARAPHRASE_VEST_ID,
  validateKey,
  settleRecheck,
  vestingEarned,
  POLAR_ORGANIZATION_ID,
  type Access,
  type PolarLicenseResponse,
  type Post,
} from "./licensing";
import { EditModal, LibrarySettings, confirmWithModal } from "./personal";
import {
  bankEntries,
  bankForWord,
  searchBank,
  validateBank,
  type BankEntry,
} from "./bank";
import {
  paraphraseEntries,
  paraphraseEntryLocked,
  matchParaphrase,
  validateParaphrases,
  type ParaphraseEntry,
  type ParaphraseMatch,
} from "./paraphrases";
import { introductionEntries } from "./introductions";
import {
  phrasebankEntries as allPhrasebankEntries,
  phrasebankLocked as phrasebankIsLocked,
  validatePhrasebank,
  PHRASEBANK_VEST_ID,
} from "./phrasebank";
import { taxonomy } from "./core";
import {
  DEFAULT_GROUP,
  extractText,
  normalizeGroups,
  searchPassages,
  titleOf,
  deleteGroup as deleteRefGroup,
  renameGroup as renameRefGroup,
  type PassageHit,
  type RefDoc,
} from "./references";
const TYPE = "argument-library-browser";
// The only network call this plugin ever makes: license activation and the
// occasional re-check against Polar, as disclosed in the README.
const post: Post = async (url, body) => {
  const r = await requestUrl({
    url,
    method: "POST",
    contentType: "application/json",
    body: JSON.stringify(body),
    throw: false,
  });
  let parsed: unknown;
  try {
    parsed = r.json;
  } catch {
    parsed = null;
  }
  const json: PolarLicenseResponse =
    parsed && typeof parsed === "object" ? parsed : {};
  return { status: r.status, json };
};
class LibraryView extends ItemView {
  picker?: Picker;
  constructor(
    leaf: WorkspaceLeaf,
    readonly plugin: ArgumentLibrary,
  ) {
    super(leaf);
  }
  getViewType() {
    return TYPE;
  }
  getDisplayText() {
    return "Argument Library";
  }
  getIcon() {
    return "library";
  }
  async onOpen() {
    this.picker = new Picker(
      this.contentEl,
      this.plugin,
      () => this.plugin.target,
      () => this.leaf.detach(),
      () => {},
      true,
    );
    // Placement toggle: the panel lives in the side panel or lowered at
    // the bottom of the page, and this header action moves it. The icon
    // names the destination, the title says it in words.
    const place = this.plugin.store.value.panelPlacement;
    this.addAction(
      place === "side" ? "panel-bottom" : "panel-right",
      place === "side"
        ? "Move panel to the bottom of the page"
        : "Move panel to the side",
      () => {
        void this.plugin.togglePlacement();
      },
    );
  }
}
export default class ArgumentLibrary extends Plugin {
  target: Target = null;
  filter = clear();
  // The bundled library: library.json (288 entries through 1.4.0) plus
  // the Academic introductions set, merged here so search, gating,
  // vesting snapshots and import validation all see one collection.
  bundled: Entry[] = [...data.entries, ...introductionEntries];
  wordBank: BankEntry[] = bankEntries;
  modalPicker?: Picker;
  dialogs = new Set<Modal>();
  librarySettings!: LibrarySettings;
  store = new Store(
    (s) => this.saveData(s),
    () => {
      Object.assign(this.filter, this.store.value.preferences);
      this.redraw();
      if (this.store.error)
        new Notice(
          "Argument Library: " +
            this.store.error +
            ": retry or export in settings.",
        );
    },
  );
  redraw() {
    for (const l of this.app.workspace.getLeavesOfType(TYPE))
      (l.view as LibraryView).picker?.refresh();
    this.modalPicker?.refresh();
  }
  favorites() {
    return this.store.value.favorites;
  }
  access(): Access {
    const s = this.store.value;
    return {
      legacy: !!s.legacy,
      license: s.license ?? undefined,
      vested: s.vestedIds ? new Set(s.vestedIds) : undefined,
    };
  }
  // When a granted license reaches 12 months from its first grant, the
  // current bundle vests to this install permanently (rent-to-own, see
  // README). The vested ID list is written once and survives cancellation.
  private async maybeVest(license: LicenseState) {
    const s = this.store.value;
    if (s.vestedIds || s.legacy || !vestingEarned(license, new Date())) return;
    await this.store.update({
      ...s,
      vestedIds: [...this.bundled.map((e) => e.id), BANK_VEST_ID, PARAPHRASE_VEST_ID, PHRASEBANK_VEST_ID],
      vestedAt: new Date().toISOString(),
    });
  }
  locked(e: Entry) {
    return entryLocked(e, this.access());
  }
  unlock() {
    // App.setting is an internal Obsidian surface that the public typings
    // do not declare; describe just the two methods used here instead of
    // reaching through any.
    const app = this.app as App & {
      setting?: { open(): void; openTabById(id: string): void };
    };
    app.setting?.open();
    app.setting?.openTabById(this.manifest.id);
  }
  async activateLicense(key: string): Promise<string> {
    const k = key.trim();
    if (!k) return "Paste a license key first.";
    if (this.store.locked)
      return "Stored data needs recovery before a license can be saved.";
    if (!POLAR_ORGANIZATION_ID)
      return "Subscriptions are not open yet, so keys cannot be checked yet. The starter library and your personal entries keep working.";
    const outcome = await validateKey(post, k, POLAR_ORGANIZATION_ID);
    if (outcome.kind === "granted") {
      const license: LicenseState = {
        key: k,
        activationId: outcome.activationId,
        validatedAt: new Date().toISOString(),
        expiresAt: outcome.expiresAt,
        grantedAt: new Date().toISOString(),
      };
      await this.store.update({ ...this.store.value, license });
      this.redraw();
      return "Subscription active. The full library is unlocked on this device, and it works offline from here on.";
    }
    if (outcome.kind === "rejected")
      return "That key was not accepted. Check it for typos; if you bought it and it still fails, contact support with your order email.";
    return "Could not reach the license server. Check your connection and try again; nothing was changed.";
  }
  async recheckLicense(): Promise<string> {
    const current = this.store.value.license;
    if (!current) return "No license is stored on this device.";
    if (!POLAR_ORGANIZATION_ID)
      return "Subscriptions are not open yet, so there is nothing to check against yet. Your saved license stands.";
    const outcome = await validateKey(
      post,
      current.key,
      POLAR_ORGANIZATION_ID,
      current.activationId,
    );
    if (outcome.kind === "granted") {
      const next = settleRecheck(current, outcome, new Date().toISOString());
      await this.store.update({ ...this.store.value, license: next ?? null });
      if (next) await this.maybeVest(next);
      this.redraw();
      return "License checked just now: still valid.";
    }
    if (outcome.kind === "rejected") {
      await this.store.update({ ...this.store.value, license: null });
      this.redraw();
      return "Polar reports this subscription license is no longer valid (cancelled, refunded, revoked or expired), so the full library entries are locked again. Any entries you own through 12-month vesting, the starter library and your personal entries are unaffected.";
    }
    return "Could not reach the license server. Your saved license keeps the full library unlocked; nothing was changed.";
  }
  async removeLicense(): Promise<void> {
    await this.store.update({ ...this.store.value, license: null });
    this.redraw();
  }
  private async backgroundRecheck() {
    try {
      const current = this.store.value.license;
      if (!current || !POLAR_ORGANIZATION_ID || this.store.locked) return;
      const last = current.validatedAt ? Date.parse(current.validatedAt) : 0;
      if (Date.now() - last < 24 * 3600 * 1000) return;
      const outcome = await validateKey(
        post,
        current.key,
        POLAR_ORGANIZATION_ID,
        current.activationId,
      );
      if (outcome.kind === "unreachable") return;
      const next = settleRecheck(current, outcome, new Date().toISOString());
      await this.store.update({ ...this.store.value, license: next ?? null });
      if (next) await this.maybeVest(next);
      this.redraw();
      if (outcome.kind === "rejected")
        new Notice(
          "Argument Library: your license is no longer valid, so full library entries are locked again. The starter library and your personal entries still work.",
        );
    } catch {
      // A failed background check must never disturb a writing session.
    }
  }
  entries() {
    return [...this.bundled, ...this.store.value.personal];
  }
  // Reference documents: the writer's own imported sources. They live in
  // the same local data file, are processed entirely on this device, and
  // are never gated by the subscription.
  passages(query: string) {
    return searchPassages(this.store.value.references, query);
  }
  passageText(hit: PassageHit) {
    return hit.passage + "\n\n(Source: " + hit.title + ", " + hit.fileName + ")";
  }
  // The word bank: bundled vocabulary, gated by the subscription like the
  // addition entries (see bankLocked in licensing.ts).
  bankHits(query: string) {
    return searchBank(this.wordBank, query);
  }
  bankLocked() {
    return bankIsLocked(this.access());
  }
  // The Synonyms lead action: every bank entry for one selected word.
  bankWord(word: string) {
    return bankForWord(this.wordBank, word);
  }
  // The paraphrase library: bundled phrases with written rewordings,
  // matched against the current selection. Beyond its free slice it is
  // gated like the word bank (see paraphraseLocked in licensing.ts).
  paraphrases: ParaphraseEntry[] = paraphraseEntries;
  paraphraseMatch(selection: string): ParaphraseMatch | null {
    return matchParaphrase(this.paraphrases, selection);
  }
  paraphraseLockedEntry(e: ParaphraseEntry) {
    return paraphraseEntryLocked(
      e,
      this.paraphrases,
      paraphraseIsLocked(this.access()),
    );
  }
  // The academic phrasebank: 860 sentence templates on the rhetorical
  // taxonomy of a research paper, in their own data file with their
  // own taxonomy (phrasebank.ts). Subscription content under the word
  // bank's rule: a license opens it, vesting covers it through its
  // marker, and neither the starter set nor Legacy status opens it.
  // It is not merged into this.bundled: the main library's files and
  // taxonomy are pinned, and the phrasebank's IDs and sections follow
  // its own conventions.
  phrasebank: Entry[] = allPhrasebankEntries;
  phrasebankEntries() {
    return this.phrasebank;
  }
  phrasebankLocked() {
    return phrasebankIsLocked(this.access());
  }
  // The passage flow: a selection of a sentence or more becomes three
  // verified options (Light, Moderate, Substantial) built by
  // pipeline.ts. The data it runs on is gated exactly like the two lead
  // actions: a locked paraphrase library contributes only its free
  // slice of 20 phrases (the slice the Paraphrase action offers), and a
  // locked word bank contributes nothing (what the Synonyms action can
  // swap in while locked). The gate is applied to the data before the
  // pipeline runs, never trusted to the rendering.
  optionsFor(selection: string): ThreeOptions {
    const data = gatedData(
      this.paraphrases,
      this.wordBank,
      paraphraseIsLocked(this.access()),
      bankIsLocked(this.access()),
    );
    return buildThreeOptions(
      selection,
      data.paraphrases,
      data.bank,
      this.pipelinePrefs(),
    );
  }
  // True when either bundled dataset is gated for this install, so the
  // panel can say the passage options were built from the free scope.
  optionsGated() {
    return paraphraseIsLocked(this.access()) || bankIsLocked(this.access());
  }
  pipelinePrefs(): PipelinePrefs {
    const p = this.store.value.paraphrasePrefs;
    return {
      doNotChange: p.doNotChange
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
      minimalChange: p.minimalChange,
      preserveVoice: p.preserveVoice,
      concise: p.concise,
      tone: p.tone,
      professorMode: p.professorMode,
    };
  }
  paraphrasePrefsState() {
    return this.store.value.paraphrasePrefs;
  }
  updateParaphrasePrefs(patch: Partial<ParaphrasePrefs>) {
    if (!this.mutable()) return;
    void this.store.update({
      ...this.store.value,
      paraphrasePrefs: { ...this.store.value.paraphrasePrefs, ...patch },
    });
  }
  // The existing library entries written for putting a source into one's
  // own words; offered honestly when a selection is not in the paraphrase
  // library yet.
  paraphraseFrames() {
    return this.bundled.filter((e) =>
      e.purposes.includes("Quotation or paraphrase"),
    );
  }
  // Panel placement: "side" is the right sidebar, "bottom" is a leaf in a
  // horizontal split under the editor. The choice is stored on this
  // device and moving the panel recreates the view; the filter and the
  // captured editor target live on the plugin and survive the move.
  placement() {
    return this.store.value.panelPlacement;
  }
  async setPlacement(p: "side" | "bottom") {
    if (this.store.value.panelPlacement !== p) {
      if (!this.mutable()) return;
      await this.store.update({ ...this.store.value, panelPlacement: p });
    }
    if (this.app.workspace.getLeavesOfType(TYPE).length) {
      for (const l of this.app.workspace.getLeavesOfType(TYPE)) l.detach();
      await this.open();
    }
  }
  async togglePlacement() {
    await this.setPlacement(
      this.store.value.panelPlacement === "side" ? "bottom" : "side",
    );
  }
  async importFiles(files: File[]) {
    if (!this.mutable()) return;
    const docs = [...this.store.value.references];
    let added = 0;
    for (const f of files) {
      const r = extractText(f.name, new Uint8Array(await f.arrayBuffer()));
      if (!r.ok) {
        new Notice("Argument Library: " + r.error);
        continue;
      }
      docs.push({
        id: "ref:" + crypto.randomUUID(),
        title: titleOf(f.name),
        fileName: f.name,
        group: DEFAULT_GROUP,
        text: r.text,
        ...(r.truncated ? { truncated: true as const } : {}),
      });
      added++;
    }
    if (added) {
      await this.store.update({ ...this.store.value, references: docs });
      new Notice(
        "Imported " +
          added +
          " document" +
          (added === 1 ? "" : "s") +
          " as your own material. It stays on this device; search the panel to cross-reference it, or open it as a note from the list below to work on it directly.",
      );
    }
  }
  // Turns an imported document into an ordinary vault note, so the
  // writer can edit their own work with the panel's tools over it, the
  // same as any other note. The imported copy in the data file is left
  // untouched; the note is a separate file from this moment on.
  async openAsNote(doc: RefDoc) {
    const base =
      doc.title.replace(/[\\/:*?"<>|]/g, "").trim() || "Imported writing";
    let path = base + ".md";
    for (let i = 2; this.app.vault.getAbstractFileByPath(path); i++)
      path = base + " " + i + ".md";
    const file = await this.app.vault.create(path, doc.text);
    await this.app.workspace.getLeaf(false).openFile(file);
    new Notice(
      "Opened " +
        path +
        " as a note. Edits there are yours and do not change the imported copy.",
    );
  }
  refDocs() {
    return this.store.value.references;
  }
  refGroups() {
    return this.store.value.refGroups;
  }
  createGroup(name: string) {
    if (!this.mutable()) return;
    const s = this.store.value;
    void this.store.update({
      ...s,
      refGroups: normalizeGroups([...s.refGroups, name.trim()], s.references),
    });
  }
  renameGroup(oldName: string, newName: string) {
    if (!this.mutable()) return;
    const s = this.store.value;
    const r = renameRefGroup(s.references, s.refGroups, oldName, newName);
    if (r.docs === s.references && r.groups === s.refGroups) return;
    void this.store.update({
      ...s,
      references: r.docs,
      refGroups: normalizeGroups(r.groups, r.docs),
    });
  }
  deleteGroup(name: string) {
    if (!this.mutable()) return;
    const s = this.store.value;
    const r = deleteRefGroup(s.references, s.refGroups, name);
    if (r.groups === s.refGroups) return;
    void this.store.update({
      ...s,
      references: r.docs,
      refGroups: normalizeGroups(r.groups, r.docs),
    });
  }
  deleteDoc(id: string) {
    if (!this.mutable()) return;
    const s = this.store.value;
    void this.store.update({
      ...s,
      references: s.references.filter((d) => d.id !== id),
    });
  }
  moveDoc(id: string, group: string) {
    if (!this.mutable()) return;
    const s = this.store.value;
    void this.store.update({
      ...s,
      references: s.references.map((d) => (d.id === id ? { ...d, group } : d)),
    });
  }
  changed() {
    if (!this.store.locked)
      void this.store.update({
        ...this.store.value,
        preferences: { ...this.filter },
      });
  }
  favorite(e: Entry) {
    const ids = this.favorites();
    if (this.mutable())
      void this.store.update({
        ...this.store.value,
        favorites: ids.includes(e.id)
          ? ids.filter((id) => id !== e.id)
          : [...ids, e.id],
      });
  }
  mutable() {
    if (this.store.locked)
      new Notice("Open Argument Library settings to recover stored data.");
    return !this.store.locked;
  }
  edit(entry?: Entry, copy = false) {
    if (!this.mutable()) return;
    const e: Entry = entry
      ? structuredClone(entry)

      : {id:'',origin:'personal',title:'',section:taxonomy.sections[0],purposes:[],aliases:[],body:'',guidance:'',placeholders:[]};
    if(!entry||copy){e.id='personal:'+crypto.randomUUID();e.origin='personal';if(entry){e.sourceId=entry.id;e.title+=' (personal)'}}
    const dialog=new EditModal(this.app,this,e,!entry||copy);this.dialogs.add(dialog);dialog.onClose=()=>{this.dialogs.delete(dialog)};dialog.open();
  }
  remove(e: Entry) {
    if (!this.mutable()) return;
    void confirmWithModal(
      this.app,
      "Delete " + e.title + " from your personal library?",
    ).then((ok) => {
      if (!ok) return;
      const s = this.store.value;
      void this.store.update({
        ...s,
        personal: s.personal.filter((v) => v.id !== e.id),
        favorites: s.favorites.filter((v) => v !== e.id),
      });
    });
  }
  async onload() {
    let legacyInstall = false;
    try {
      const raw: unknown = await this.loadData();
      legacyInstall = isLegacyData(raw);
      this.store.load(raw);
    } catch (err) {
      this.store.locked = true;
      this.store.error = String(err);
      new Notice("Cannot read personal library. Original data is preserved.");
    }
    if (legacyInstall && !this.store.locked && !this.store.value.legacy) {
      // Install carried over from the free 1.0 line: it already holds the
      // full library, so it keeps all 240 original entries, permanently.
      this.store.value.legacy = true;
      void this.store.flush();
    }
    void this.backgroundRecheck();
    Object.assign(this.filter, this.store.value.preferences);
    this.librarySettings = new LibrarySettings(this);
    this.addSettingTab(this.librarySettings);
    this.addCommand({
      id: "create",
      name: "Create personal template",
      callback: () => this.edit(),
    });
    validate(this.bundled, "bundled");
    validateBank(bankEntries);
    validateParaphrases(paraphraseEntries);
    validatePhrasebank(allPhrasebankEntries);
    this.registerView(TYPE, (l) => new LibraryView(l, this));
    const w = this.app.workspace;
    const current = () => w.getActiveViewOfType(MarkdownView);
    const refresh = () => {
      for (const l of w.getLeavesOfType(TYPE))
        (l.view as LibraryView).picker?.status();
    };
    const track = () => {
      const v = current();
      if (v && v.editor?.hasFocus()) this.target = capture(v);
      refresh();
    };
    this.registerDomEvent(
      activeDocument,
      "focusout",
      (ev) => {
        const v = current();
        if (
          v?.getMode() === "source" &&
          v.containerEl.contains(ev.target as Node)
        )
          this.target = capture(v);
      },
      true,
    );
    this.registerDomEvent(activeDocument, "focusin", track, true);
    this.registerDomEvent(activeDocument, "keyup", track);
    this.registerDomEvent(activeDocument, "mouseup", track);
    this.registerEvent(
      w.on("active-leaf-change", (leaf) => {
        if (leaf?.view.getViewType() !== TYPE)
          this.target =
            leaf?.view instanceof MarkdownView ? capture(leaf.view) : null;
        refresh();
      }),
    );
    this.registerInterval(
      window.setInterval(() => {
        if (this.target && this.target.view.getMode() !== "source")
          this.target = null;
        refresh();
        this.modalPicker?.status();
      }, 400),
    );
    this.registerEvent(w.on("layout-change", refresh));
    this.registerEvent(w.on("editor-change", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
    this.addCommand({
      id: "open",
      name: "Open library",
      callback: () => this.open(),
    });
    this.addCommand({
      id: "favorites",
      name: "Show favorites",
      callback: () => {
        this.filter.favorites = true;
        void this.open();
      },
    });
    this.addCommand({
      id: "quick",
      name: "Quick insert",
      callback: () => {
        const target = current() ? capture(current()) : this.target;
        const modal = new Modal(this.app);
        this.dialogs.add(modal);
        modal.onOpen = () => {
          this.modalPicker = new Picker(
            modal.contentEl,
            this,
            () => target,
            () => modal.close(),
            () => modal.close(),
          );
          modal.contentEl.querySelector("input")?.focus();
        };
        modal.onClose = () => {
          this.dialogs.delete(modal);
          this.modalPicker = undefined;
        };
        modal.open();
      },
    });
  }
  onunload() {
    for (const dialog of this.dialogs) {
      if (dialog instanceof EditModal) dialog.forceClose();
      else dialog.close();
    }
    this.dialogs.clear();
  }
  async open() {
    const w = this.app.workspace;
    let l = w.getLeavesOfType(TYPE)[0];
    if (!l) {
      l =
        this.store.value.panelPlacement === "bottom"
          ? w.getLeaf("split", "horizontal")
          : w.getRightLeaf(false)!;
      if (!l) {
        new Notice("Open a workspace first.");
        return;
      }
      await l.setViewState({ type: TYPE, active: true });
    }
    await w.revealLeaf(l);
    (l.view as LibraryView).picker?.refresh();
  }
}
