import { App, Notice } from "obsidian";
import {
  clear,
  results,
  taxonomy,
  tokens,
  type Entry,
  type Filter,
} from "./core";
import { problem, insert, type Target } from "./target";
export interface Host {
  app: App;
  entries(): Entry[];
  favorites(): string[];
  favorite(e: Entry): void;
  edit(e: Entry, copy: boolean): void;
  remove(e: Entry): void;
  filter: Filter;
  changed(): void;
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
  ) {
    root.empty();
    root.addClass("argument-library");
    const filter = host.filter;
    const input = root.createEl("input", {
      attr: {
        "aria-label": "Search templates",
        placeholder: "Search templates",
        type: "search",
      },
    });
    input.value = filter.query;
    const update = () => {
      this.idx = 0;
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
    const list = root.createDiv("al-results"),
      preview = root.createDiv();
    let status: HTMLElement,
      primary: HTMLButtonElement,
      replace: HTMLButtonElement;
    const commit = (replacing: boolean) => {
      const e = this.matches[this.idx],
        t = target();
      if (!e || problem(host.app, t)) return;
      afterInsert();
      try {
        insert(host.app, t, e, replacing);
      } catch (err) {
        new Notice(String(err));
      }
    };
    this.status = () => {
      if (!primary) return;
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
      fav.setAttr("aria-pressed", String(filter.favorites));
      this.matches = results(host.entries(), filter, host.favorites());
      this.idx = Math.min(this.idx, Math.max(0, this.matches.length - 1));
      const grouped=filter.section==="Transitions"&&!filter.query.trim();
      if(grouped)this.matches.sort((a,b)=>taxonomy.groups.indexOf(a.group||"")-taxonomy.groups.indexOf(b.group||""));
      const focused=list.contains(document.activeElement);
      list.empty();
      preview.empty();
      this.matches.forEach((e, i) => {
        if(grouped&&(!i||this.matches[i-1].group!==e.group))list.createEl("strong",{text:e.group||"Other transitions"});
        const b = action(list, e.title, () => {
          this.idx = i;
          this.refresh();
          (list.querySelectorAll('button')[i] as HTMLElement)?.focus();
        });
        b.setAttr("aria-pressed", String(i === this.idx));
        b.tabIndex = i === this.idx ? 0 : -1;
      });
      const e = this.matches[this.idx];
      if (!e) {
        preview.setText(
          host.entries().length
            ? "No matching templates. Clear filters to browse all entries."
            : "The library is empty.",
        );
        return;
      }
      preview.createEl("h3", { text: e.title });
      preview.createEl("p", {
        text: [e.section, e.group, ...e.purposes].filter(Boolean).join(" · "),
      });
      const pre = preview.createEl("pre");
      let end = 0;
      for (const p of tokens(e)) {
        pre.appendText(e.body.slice(end, p.at));
        pre.createEl("mark", { text: p.token });
        end = p.at + p.token.length;
      }
      pre.appendText(e.body.slice(end));
      preview.createEl("strong", { text: "When to use" });
      preview.createEl("p", { text: e.guidance });
      if(e.example){preview.createEl("strong",{text:"Illustrative example"});preview.createEl("p",{text:e.example})}
      status = preview.createEl("p", { attr: { "aria-live": "polite" } });
      const buttons = preview.createDiv("actions");
      primary = action(buttons, "Insert", () => commit(false));
      replace = action(buttons, "Replace selection", () => commit(true));
      action(
        buttons,
        host.favorites().includes(e.id) ? "Unfavorite" : "Favorite",
        () => {
          host.favorite(e);
          this.refresh();
        },
      );
      action(buttons, e.origin === "bundled" ? "Customize" : "Duplicate", () =>
        host.edit(e, true),
      );
      if (e.origin === "personal") {
        action(buttons, "Edit", () => host.edit(e, false));
        action(buttons, "Delete", () => host.remove(e));
      }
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
