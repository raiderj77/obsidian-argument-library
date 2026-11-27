import { App, Modal, Notice, PluginSettingTab, Setting } from "obsidian";
import type PluginMain from "./main";
import { taxonomy, validate, type Entry } from "./core";
import { exportData, planImport, limit, initial } from "./storage";
export function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export class EditModal extends Modal {
  dirty = false;
  constructor(
    app: App,
    private plugin: PluginMain,
    private entry: Entry,
    private fresh: boolean,
  ) {
    super(app);
  }
  close() {
    if (this.dirty && !window.confirm("Discard unsaved template changes?"))
      return;
    super.close();
  }
  onOpen() {
    const root = this.contentEl;
    root.addClass("argument-library");
    this.setTitle(
      this.fresh ? "Create personal template" : "Edit personal template",
    );
    const e = structuredClone(this.entry);
    const field = (
      key: "title" | "body" | "guidance",
      name: string,
      multi = false,
    ) => {
      const label = root.createEl("label", { text: name });
      const el = multi ? label.createEl("textarea") : label.createEl("input");
      el.value = e[key];
      el.oninput = () => {
        this.dirty = true;
        e[key] = el.value;
      };
    };
    field("title", "Title");
    const sect = root.createEl("label", { text: "Section" }).createEl("select");
    for (const s of taxonomy.sections)
      sect.createEl("option", { value: s, text: s });
    sect.value = e.section;
    sect.onchange = () => {
      this.dirty = true;
      e.section = sect.value;
    };
    const purposes = root.createEl("fieldset");
    purposes.createEl("legend", { text: "Writing purposes" });
    for (const p of taxonomy.purposes) {
      const label = purposes.createEl("label");
      const box = label.createEl("input", { type: "checkbox" });
      label.appendText(p);
      box.checked = e.purposes.includes(p);
      box.onchange = () => {
        this.dirty = true;
        e.purposes = box.checked
          ? [...e.purposes, p]
          : e.purposes.filter((v) => v !== p);
      };
    }
    field("body", "Template body", true);
    field("guidance", "When to use", true);
    const aliases = root
      .createEl("label", { text: "Search aliases, one per line" })
      .createEl("textarea");
    aliases.value = e.aliases.join("\n");
    const defs = root
      .createEl("label", {
        text: "Placeholders in body order, one per line: [token] | label | optional help",
      })
      .createEl("textarea");
    defs.value = e.placeholders
      .map((p) => [p.token, p.label, p.help].filter(Boolean).join(" | "))
      .join("\n");
    aliases.oninput = defs.oninput = () => {
      this.dirty = true;
    };
    const msg = root.createEl("p", { attr: { role: "status" } });
    root.createEl("button", { text: "Save" }).onclick = async () => {
      try {
        e.aliases = aliases.value
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean);
        e.placeholders = defs.value
          .split("\n")
          .filter((v) => v.trim())
          .map((v) => {
            const [token, label, help] = v.split("|").map((s) => s.trim());
            return { token, label, help };
          });
        validate([e], "personal");
        const st = this.plugin.store;
        const entries = st.value.personal.filter((x) => x.id !== e.id);
        if (await st.update({ ...st.value, personal: [...entries, e] })) {
          this.dirty = false;
          this.close();
        } else
          msg.setText(
            "Save failed. Retry Save or export pending edits in settings.",
          );
      } catch (err) {
        msg.setText(String(err));
      }
    };
  }
}
export class LibrarySettings extends PluginSettingTab {
  constructor(private p: PluginMain) {
    super(p.app, p);
  }
  display() {
    const root = this.containerEl;
    root.empty();
    root.addClass("argument-library");
    const s = this.p.store;
    root.createEl('p',{text:s.locked?'Stored data needs recovery.':s.error?'Save failed: '+s.error:s.pending?'Saving…':'Library saved.'});
    if(s.locked&&s.raw===undefined){root.createEl('p',{text:'Back up and repair data.json in the configured plugin folder, then reload.'});return}
    new Setting(root).setName('Export library').addButton(b=>b.setButtonText('Export JSON').onClick(()=>download('argument-library.json',s.locked?JSON.stringify(s.raw,null,2):exportData(s.value))));
    if(s.locked){new Setting(root).setName('Recover original data').addButton(b=>b.setButtonText('Export and reset').onClick(async()=>{if(!confirm('Export the preserved data, then reset the personal library?'))return;download('argument-library-recovery.json',JSON.stringify(s.raw,null,2));s.locked=false;
            await s.update(initial());
            this.display();
          }),
        );
      return;
    }
    if (s.error)
      new Setting(root).setName("Pending changes").addButton((b) =>
        b.setButtonText("Retry save").onClick(async () => {
          await s.flush();
          this.display();
        }),
      );
    const file = root
      .createEl("label", {
        text: "Import personal library (JSON, maximum 2 MiB)",
      })
      .createEl("input", {
        type: "file",
        attr: { accept: ".json,application/json" },
      });
    const preview = root.createDiv();
    file.onchange = async () => {
      preview.empty();
      try {
        const f = file.files?.[0];
        if (!f) return;
        if (f.size > limit) throw Error("File exceeds 2 MiB.");
        const raw = await f.text();
        const rev = s.version;
        const plan = planImport(raw, s.value, this.p.bundled);
        preview.createEl("p", {
          text:
            plan.adds.length +
            " additions, " +
            plan.conflicts.length +
            " conflicting IDs. Unknown favorites: " +
            (plan.unknown.join(", ") || "none"),
        });
        const label = preview.createEl("label", {
          text: "Replace conflicting personal IDs",
        });
        const replace = label.createEl("input", { type: "checkbox" });
        preview.createEl("button", { text: "Apply import" }).onclick =
          async () => {
            if (rev !== s.version) {
              new Notice("Library changed. Select the file again.");
              return;
            }
            await s.update(plan.merge(replace.checked));
            this.display();
          };
      } catch (err) {
        preview.setText(String(err));
      }
    };
  }
}

