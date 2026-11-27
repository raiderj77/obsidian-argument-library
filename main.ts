import {
  Plugin,
  MarkdownView,
  ItemView,
  WorkspaceLeaf,
  Modal,
  Notice,
} from "obsidian";
import data from "./library.json";
import { clear, validate, type Entry } from "./core";
import { Picker } from "./picker";
import { capture, type Target } from "./target";
import { Store } from "./storage";
import { EditModal, LibrarySettings } from "./personal";
import { taxonomy } from "./core";
const TYPE = "argument-library-browser";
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
    );
  }
}
export default class ArgumentLibrary extends Plugin {
  target: Target = null;
  filter = clear();
  bundled: Entry[] = data.entries;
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
            " — retry or export in settings.",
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
  entries() {
    return [...this.bundled, ...this.store.value.personal];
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
    if (
      !this.mutable() ||
      !confirm("Delete " + e.title + " from your personal library?")
    )
      return;
    const s = this.store.value;
    void this.store.update({
      ...s,
      personal: s.personal.filter((v) => v.id !== e.id),
      favorites: s.favorites.filter((v) => v !== e.id),
    });
  }
  async onload() {
    try {
      this.store.load(await this.loadData());
    } catch (err) {
      this.store.locked = true;
      this.store.error = String(err);
      new Notice("Cannot read personal library. Original data is preserved.");
    }
    Object.assign(this.filter, this.store.value.preferences);
    this.librarySettings = new LibrarySettings(this);
    this.addSettingTab(this.librarySettings);
    this.addCommand({
      id: "create",
      name: "Create personal template",
      callback: () => this.edit(),
    });
    validate(data.entries, "bundled");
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
      document,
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
    this.registerDomEvent(document, "focusin", track, true);
    this.registerDomEvent(document, "keyup", track);
    this.registerDomEvent(document, "mouseup", track);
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
    for (const dialog of this.dialogs) dialog.close();
    this.dialogs.clear();
  }
  async open() {
    const w = this.app.workspace;
    let l = w.getLeavesOfType(TYPE)[0];
    if (!l) {
      l = w.getRightLeaf(false)!;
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
