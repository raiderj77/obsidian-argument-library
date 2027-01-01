import {
  App,
  Modal,
  Notice,
  PluginSettingTab,
  type SettingDefinitionItem,
  type SettingDefinitionRender,
  type SettingGroupItem,
} from "obsidian";
import type PluginMain from "./main";
import { taxonomy, validate, type Entry } from "./core";
import { exportData, planImport, limit, initial } from "./storage";
import { maskKey, CHECKOUT_URL, COMP_POLICY_URL } from "./licensing";
export function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = activeDocument.body.createEl("a");
  a.href = url;
  a.download = name;
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Obsidian-native replacement for the global confirm(): the same yes or no
// question, asked in a modal that follows the user's theme and works in
// popout windows. Resolves true only when the confirm button is chosen;
// dismissing the modal any other way resolves false, like cancelling the
// native dialog.
export class ConfirmModal extends Modal {
  private settled = false;
  constructor(
    app: App,
    private message: string,
    private confirmLabel: string,
    private done: (ok: boolean) => void,
  ) {
    super(app);
  }
  private settle(ok: boolean) {
    if (this.settled) return;
    this.settled = true;
    this.done(ok);
  }
  onOpen() {
    this.contentEl.addClass("argument-library");
    this.setTitle("Please confirm");
    this.contentEl.createEl("p", { text: this.message });
    const row = this.contentEl.createDiv("actions");
    const cancel = row.createEl("button", { text: "Cancel" });
    cancel.onclick = () => this.close();
    const ok = row.createEl("button", {
      text: this.confirmLabel,
      cls: "mod-warning",
    });
    ok.onclick = () => {
      this.settle(true);
      this.close();
    };
    cancel.focus();
  }
  onClose() {
    this.settle(false);
  }
}
export function confirmWithModal(
  app: App,
  message: string,
  confirmLabel = "Delete",
): Promise<boolean> {
  return new Promise((resolve) => {
    new ConfirmModal(app, message, confirmLabel, resolve).open();
  });
}
export class EditModal extends Modal {
  dirty = false;
  private discardConfirmed = false;
  private discardAsking = false;
  constructor(
    app: App,
    private plugin: PluginMain,
    private entry: Entry,
    private fresh: boolean,
  ) {
    super(app);
  }
  close() {
    if (this.dirty && !this.discardConfirmed) {
      void this.askDiscard();
      return;
    }
    super.close();
  }
  // Plugin teardown closes every dialog without asking; the discard prompt
  // only guards the user closing the editor by hand.
  forceClose() {
    this.discardConfirmed = true;
    this.close();
  }
  private async askDiscard() {
    if (this.discardAsking) return;
    this.discardAsking = true;
    const ok = await confirmWithModal(
      this.app,
      "Discard unsaved template changes?",
      "Discard",
    );
    this.discardAsking = false;
    if (ok) {
      this.discardConfirmed = true;
      this.close();
    }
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
  note = "";
  constructor(private p: PluginMain) {
    super(p.app, p);
  }
  // Declarative settings (Obsidian 1.13+): the tab is described as data and
  // re-evaluated on every update(), the same moments display() used to run.
  // Rows that need real controls (buttons, the key field, the file picker)
  // use render definitions, which receive the same Setting object the old
  // display() built by hand, so every control behaves exactly as before.
  // Free-form status paragraphs are name-only rows.
  getSettingDefinitions(): SettingDefinitionItem[] {
    const s = this.p.store;
    const para = (text: string): SettingDefinitionRender => ({
      name: text,
      searchable: false,
      render: () => undefined,
    });
    const items: SettingDefinitionItem[] = [];
    items.push(
      para(
        s.locked
          ? "Stored data needs recovery."
          : s.error
            ? "Save failed: " + s.error
            : s.pending
              ? "Saving…"
              : "Library saved.",
      ),
    );
    if (s.locked && s.raw === undefined) {
      items.push(
        para(
          "Back up and repair data.json in the configured plugin folder, then reload.",
        ),
      );
      return items;
    }
    items.push({
      name: "Export library",
      render: (setting) => {
        setting.addButton((b) =>
          b
            .setButtonText("Export JSON")
            .onClick(() =>
              download(
                "argument-library.json",
                s.locked ? JSON.stringify(s.raw, null, 2) : exportData(s.value),
              ),
            ),
        );
      },
    });
    if (s.locked) {
      items.push({
        name: "Recover original data",
        render: (setting) => {
          setting.addButton((b) =>
            b.setButtonText("Export and reset").onClick(async () => {
              if (
                !(await confirmWithModal(
                  this.app,
                  "Export the preserved data, then reset the personal library?",
                  "Export and reset",
                ))
              )
                return;
              download(
                "argument-library-recovery.json",
                JSON.stringify(s.raw, null, 2),
              );
              s.locked = false;
              await s.update(initial());
              this.update();
            }),
          );
        },
      });
      return items;
    }
    if (s.error)
      items.push({
        name: "Pending changes",
        render: (setting) => {
          setting.addButton((b) =>
            b.setButtonText("Retry save").onClick(async () => {
              await s.flush();
              this.update();
            }),
          );
        },
      });
    const license: SettingGroupItem[] = [];
    if (this.note) {
      license.push(para(this.note));
      this.note = "";
    }
    if (s.value.vestedIds && !s.value.legacy) {
      license.push(
        para(
          "You own part of this library: after 12 months subscribed, the entries in the library at that point became yours permanently and stay unlocked even without a subscription. Entries added after that date are the only ones a subscription unlocks.",
        ),
      );
    }
    if (s.value.legacy) {
      license.push(
        para(
          "Legacy install: this copy was carried over from the free 1.0 release, so the full original library (all 240 entries) is unlocked here permanently, no key needed. Entries added in later releases are part of the paid unlock.",
        ),
      );
    } else if (s.value.license) {
      const lic = s.value.license;
      license.push(
        para(
          "Full library unlocked on your subscription. License key " +
            maskKey(lic.key) +
            (lic.expiresAt
              ? ", current period runs through " + lic.expiresAt.slice(0, 10) + "."
              : ".") +
            (lic.validatedAt
              ? " Last checked " + lic.validatedAt.slice(0, 10) + "."
              : ""),
        ),
      );
      license.push({
        name: "License actions",
        render: (setting) => {
          setting
            .addButton((b) =>
              b.setButtonText("Re-check license").onClick(async () => {
                this.note = await this.p.recheckLicense();
                this.update();
              }),
            )
            .addButton((b) =>
              b.setButtonText("Remove license").onClick(async () => {
                await this.p.removeLicense();
                this.note =
                  "License removed from this device. The starter library and your personal entries still work.";
                this.update();
              }),
            );
        },
      });
    } else {
      license.push(
        para(
          `This install runs the free starter library: 60 of the ${this.p.bundled.length} bundled writing entries, 10 per original section, and 20 paraphrase phrases. Your personal entries are never gated. A subscription ($3 a month or $30 a year) unlocks the full writing library, word bank, full paraphrase library and ${this.p.phrasebank.length}-template academic phrasebank, plus at least 10 new entries every month. One license covers your own computers. Subscribe for 12 months in a row and the library as it stands then becomes yours permanently, even if you cancel afterwards.`,
        ),
      );
      license.push({
        name: "License key",
        desc: "Subscribed? Paste the key from your order email. It is checked against Polar on activation and occasionally when you are online (the plugin's only network use). The verified key is stored on this device; the library works offline after activation.",
        render: (setting) => {
          let keyInput: HTMLInputElement;
          setting
            .addText((t) => {
              t.setPlaceholder("Paste license key");
              keyInput = t.inputEl;
            })
            .addButton((b) =>
              b.setButtonText("Activate").onClick(async () => {
                this.note = await this.p.activateLicense(keyInput.value);
                this.update();
              }),
            );
        },
      });
      if (CHECKOUT_URL)
        license.push({
          name: "Subscribe",
          render: (setting) => {
            setting.addButton((b) =>
              b.setButtonText("Open the checkout").onClick(() => {
                window.open(CHECKOUT_URL);
              }),
            );
          },
        });
      else
        license.push(
          para(
            "Subscriptions are not open yet. When they open, the checkout link will appear here and on the project page.",
          ),
        );
      license.push({
        name: "Free license policy",
        desc: "Free licenses: students, educators and writing centers, contributors, reviewers, and anyone for whom the price is a genuine hardship can get the full library free.",
        render: (setting) => {
          setting.descEl.appendText(" ");
          setting.descEl.createEl("a", {
            text: "Read the free license policy",
            href: COMP_POLICY_URL,
          });
        },
      });
    }
    items.push({
      type: "group",
      heading: "Panel",
      items: [
        {
          name: "Panel placement",
          desc: "Side panel keeps the library beside your note. Bottom of the page lowers it into a wide panel under the editor. The toggle in the panel header moves it too.",
          render: (setting) => {
            setting.addDropdown((d) => {
              d.addOption("side", "Side panel");
              d.addOption("bottom", "Bottom of the page");
              d.setValue(this.p.store.value.panelPlacement);
              d.onChange(async (v) => {
                await this.p.setPlacement(v === "bottom" ? "bottom" : "side");
              });
            });
          },
        },
      ],
    });
    items.push({ type: "group", heading: "License", items: license });
    items.push({
      name: "Import personal library (JSON, maximum 2 MiB)",
      render: (setting) => {
        const file = setting.controlEl.createEl("input", {
          type: "file",
          attr: { accept: ".json,application/json" },
        });
        const preview = setting.controlEl.createDiv();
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
                this.update();
              };
          } catch (err) {
            preview.setText(String(err));
          }
        };
      },
    });
    return items;
  }
}
