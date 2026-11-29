import { unzipSync, unzlibSync } from "fflate";

// Reference documents: the writer's own imported sources (Ref-N-Write style
// cross-referencing). Everything here is local: extraction, storage and
// search never touch the network, and imported documents are never gated by
// the subscription because they are the user's own materials.

export interface RefDoc {
  id: string;
  title: string;
  fileName: string;
  group: string;
  text: string;
  truncated?: boolean;
}
export interface PassageHit {
  docId: string;
  title: string;
  fileName: string;
  group: string;
  passage: string;
  index: number;
  score: number;
}
export const DEFAULT_GROUP = "My references";
export const MAX_DOC_CHARS = 1_000_000;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const FORMATS = [".txt", ".md", ".markdown", ".docx", ".pdf"];

export function formatOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot < 0 ? "" : fileName.slice(dot).toLowerCase();
}
export function titleOf(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const dot = base.lastIndexOf(".");
  return (dot > 0 ? base.slice(0, dot) : base).trim() || base;
}

export type ExtractResult =
  | { ok: true; format: string; text: string; truncated: boolean }
  | { ok: false; error: string };

export function extractText(fileName: string, bytes: Uint8Array): ExtractResult {
  const format = formatOf(fileName);
  try {
    let raw: string;
    if (format === ".txt" || format === ".md" || format === ".markdown") {
      raw = new TextDecoder("utf-8").decode(bytes);
    } else if (format === ".docx") {
      raw = extractDocx(bytes);
    } else if (format === ".pdf") {
      if (bytes.length > MAX_PDF_BYTES)
        return { ok: false, error: "That PDF is larger than 20 MB, the import limit for PDFs." };
      raw = extractPdf(bytes);
    } else {
      return {
        ok: false,
        error:
          "Unsupported file type " +
          (format || "(none)") +
          ". Supported formats: TXT, Markdown, DOCX and PDF.",
      };
    }
    const text = raw.replace(/\r\n?/g, "\n").replaceAll("\u0000", "").trim();
    if (!text)
      return {
        ok: false,
        error:
          format === ".pdf"
            ? "No readable text was found in that PDF. Scanned or image-only PDFs have no text layer to import."
            : "No readable text was found in that file.",
      };
    const truncated = text.length > MAX_DOC_CHARS;
    return {
      ok: true,
      format,
      text: truncated ? text.slice(0, MAX_DOC_CHARS) : text,
      truncated,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        "Could not read " +
        fileName +
        ": " +
        (err instanceof Error ? err.message : String(err)),
    };
  }
}

// --- DOCX: a .docx is a zip; the document body is word/document.xml. Text
// is the concatenation of <w:t> runs, one line per <w:p> paragraph. String
// processing instead of DOMParser keeps this identical in the plugin and in
// the Node test suite.
export function extractDocx(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  const xmlBytes = files["word/document.xml"];
  if (!xmlBytes) throw Error("word/document.xml is missing, so this is not a Word document.");
  const xml = new TextDecoder("utf-8").decode(xmlBytes);
  const entity = (s: string) =>
    s
      .replace(/&#x([0-9a-fA-F]+);/g, (_: string, h: string) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_: string, d: string) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  return xml
    .split(/<\/w:p>/)
    .map((para) => {
      let out = "";
      for (const m of para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g))
        out += m[1] !== undefined ? entity(m[1]) : m[0].startsWith("<w:tab") ? "\t" : "\n";
      return out;
    })
    .join("\n");
}

// --- PDF: a small text-layer extractor. It parses indirect objects
// (including object streams), follows each page's font resources to their
// ToUnicode CMaps, and decodes the text-showing operators. Fonts without a
// ToUnicode map fall back to byte-per-character (WinAnsi) decoding. PDFs
// with no text layer (scans, images) yield an empty string, which the
// caller reports honestly instead of faking content.

interface PdfObject {
  dict: string;
  stream?: Uint8Array;
}
const latin1 = (bytes: Uint8Array): string => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192)
    out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
};
const toBytes = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};
function inflate(data: Uint8Array): Uint8Array | null {
  try {
    return unzlibSync(data);
  } catch {
    return null;
  }
}
function parseObjects(text: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const num = parseInt(m[1], 10);
    const end = text.indexOf("endobj", m.index);
    if (end < 0) break;
    const body = text.slice(m.index + m[0].length, end);
    const streamAt = body.indexOf("stream");
    if (streamAt >= 0) {
      let start = streamAt + 6;
      if (body[start] === "\r") start++;
      if (body[start] === "\n") start++;
      let stop = body.lastIndexOf("endstream");
      let data = toBytes(body.slice(start, stop));
      // Trim a single trailing EOL that belongs to the delimiter, not data.
      if (data.length >= 2 && data[data.length - 2] === 13 && data[data.length - 1] === 10)
        data = data.subarray(0, data.length - 2);
      else if (data.length >= 1 && (data[data.length - 1] === 10 || data[data.length - 1] === 13))
        data = data.subarray(0, data.length - 1);
      const dict = body.slice(0, streamAt);
      const decoded = /FlateDecode/.test(dict) ? inflate(data) : data;
      objects.set(num, { dict, stream: decoded ?? data });
    } else {
      objects.set(num, { dict: body });
    }
    re.lastIndex = end + 6;
  }
  // Expand object streams so fonts and pages hidden inside them resolve.
  for (const [, obj] of [...objects]) {
    if (!obj.stream || !/\/ObjStm\b/.test(obj.dict)) continue;
    const first = parseInt(obj.dict.match(/\/First\s+(\d+)/)?.[1] ?? "0", 10);
    const content = latin1(obj.stream);
    const header = content.slice(0, first).trim().split(/\s+/);
    for (let i = 0; i + 1 < header.length; i += 2) {
      const num = parseInt(header[i], 10);
      const off = parseInt(header[i + 1], 10);
      const next =
        i + 3 < header.length ? parseInt(header[i + 3], 10) : content.length - first;
      if (!objects.has(num))
        objects.set(num, { dict: content.slice(first + off, first + next) });
    }
  }
  return objects;
}
function parseCMap(text: string): { map: Map<number, string>; codeLen: number } {
  const map = new Map<number, string>();
  // Code length comes from the codespace range, not from the mapped keys:
  // a font can map only low codes yet still encode every code in 2 bytes.
  let codeLen = 1;
  for (const m of text.matchAll(/begincodespacerange([\s\S]*?)endcodespacerange/g))
    for (const r of m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))
      codeLen = Math.max(codeLen, r[2].length / 2);
  const hex = (h: string): string => {
    let out = "";
    for (let i = 0; i + 4 <= h.length; i += 4)
      out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
    if (h.length % 4 === 2) out += String.fromCharCode(parseInt(h.slice(-2), 16));
    return out;
  };
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))
      map.set(parseInt(m[1], 16), hex(m[2]));
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const m of block[1].matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(\[[^\]]*\]|<[0-9A-Fa-f]+>)/g,
    )) {
      const lo = parseInt(m[1], 16),
        hi = parseInt(m[2], 16);
      if (m[3].startsWith("[")) {
        const values = [...m[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map((v) => v[1]);
        values.forEach((v, i) => map.set(lo + i, hex(v)));
      } else {
        const start = parseInt(m[3].slice(1, -1), 16);
        for (let code = lo; code <= hi && code - lo < 10000; code++)
          map.set(code, String.fromCharCode(start + (code - lo)));
      }
    }
  return { map, codeLen };
}
export function extractPdf(bytes: Uint8Array): string {
  const objects = parseObjects(latin1(bytes));
  // Font object number -> its ToUnicode map (direct or via descendant font).
  type CMap = { map: Map<number, string>; codeLen: number };
  const fontMaps = new Map<number, CMap>();
  const cmapOf = (fontObj: number, depth = 0): CMap | null => {
    if (fontMaps.has(fontObj)) return fontMaps.get(fontObj)!;
    const obj = objects.get(fontObj);
    if (!obj || depth > 3) return null;
    const tu = obj.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (tu) {
      const stream = objects.get(parseInt(tu[1], 10))?.stream;
      if (stream) {
        const cmap = parseCMap(latin1(stream));
        fontMaps.set(fontObj, cmap);
        return cmap;
      }
    }
    const desc = obj.dict.match(/\/DescendantFonts\s*\[\s*(\d+)\s+\d+\s+R/);
    if (desc) return cmapOf(parseInt(desc[1], 10), depth + 1);
    return null;
  };
  // Page order: walk the Pages tree from the catalog when possible.
  const pages: number[] = [];
  const walkPages = (num: number, depth = 0) => {
    const obj = objects.get(num);
    if (!obj || depth > 20) return;
    if (/\/Type\s*\/Page\b/.test(obj.dict)) {
      pages.push(num);
      return;
    }
    const kids = obj.dict.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kids)
      for (const k of kids[1].matchAll(/(\d+)\s+\d+\s+R/g)) walkPages(parseInt(k[1], 10), depth + 1);
  };
  const catalog = [...objects.values()].find((o) => /\/Type\s*\/Catalog\b/.test(o.dict));
  const rootRef = catalog?.dict.match(/\/Pages\s+(\d+)\s+\d+\s+R/);
  if (rootRef) walkPages(parseInt(rootRef[1], 10));
  if (!pages.length)
    for (const [num, obj] of objects) if (/\/Type\s*\/Page\b/.test(obj.dict)) pages.push(num);

  const decodeString = (raw: string, cmap: { map: Map<number, string>; codeLen: number } | null): string => {
    if (!cmap) return raw;
    const { map, codeLen } = cmap;
    let out = "";
    if (codeLen === 2) {
      for (let i = 0; i + 2 <= raw.length; i += 2) {
        const code = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
        out += map.get(code) ?? "";
      }
    } else {
      for (let i = 0; i < raw.length; i++) out += map.get(raw.charCodeAt(i)) ?? "";
    }
    return out;
  };
  const literal = (content: string, at: number): { value: string; next: number } => {
    let out = "", i = at + 1, depth = 1;
    while (i < content.length && depth > 0) {
      const c = content[i];
      if (c === "\\") {
        const n = content[i + 1];
        if (n >= "0" && n <= "7") {
          let oct = n, j = i + 2;
          while (j < content.length && j < i + 4 && content[j] >= "0" && content[j] <= "7")
            oct += content[j++];
          out += String.fromCharCode(parseInt(oct, 8));
          i = j;
        } else {
          out += { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[n as "n"] ?? n ?? "";
          i += 2;
        }
      } else if (c === "(") { depth++; out += c; i++; }
      else if (c === ")") { depth--; if (depth > 0) out += c; i++; }
      else { out += c; i++; }
    }
    return { value: out, next: i };
  };

  let full = "";
  for (const pageNum of pages) {
    const page = objects.get(pageNum)!;
    // Font resource name -> font object number, for this page.
    const fonts = new Map<string, number>();
    let resources = page.dict;
    const resRef = page.dict.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
    if (resRef) resources = objects.get(parseInt(resRef[1], 10))?.dict ?? "";
    const fontDictAt = resources.indexOf("/Font");
    if (fontDictAt >= 0) {
      const slice = resources.slice(fontDictAt, fontDictAt + 4000);
      const fontRef = slice.match(/\/Font\s+(\d+)\s+\d+\s+R/);
      const dictText = fontRef ? objects.get(parseInt(fontRef[1], 10))?.dict ?? "" : slice;
      for (const m of dictText.matchAll(/\/([A-Za-z0-9]+)\s+(\d+)\s+\d+\s+R/g))
        fonts.set(m[1], parseInt(m[2], 10));
    }
    const contentRefs: number[] = [];
    const arr = page.dict.match(/\/Contents\s*\[([^\]]*)\]/);
    if (arr) for (const m of arr[1].matchAll(/(\d+)\s+\d+\s+R/g)) contentRefs.push(parseInt(m[1], 10));
    else {
      const single = page.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
      if (single) contentRefs.push(parseInt(single[1], 10));
    }
    let content = "";
    for (const ref of contentRefs) {
      const stream = objects.get(ref)?.stream;
      if (stream) content += latin1(stream) + "\n";
    }
    if (!content) continue;
    let current: { map: Map<number, string>; codeLen: number } | null = null;
    let pending = "";
    const flush = () => { full += pending; pending = ""; };
    let i = 0;
    while (i < content.length) {
      const c = content[i];
      if (c === "/" ) {
        const m = content.slice(i).match(/^\/([A-Za-z0-9]+)\s+[\d.]+\s+Tf\b/);
        if (m) {
          const fontObj = fonts.get(m[1]);
          current = fontObj !== undefined ? cmapOf(fontObj) : null;
          i += m[0].length;
          continue;
        }
        i++;
        continue;
      }
      if (c === "(") {
        const { value, next } = literal(content, i);
        pending += decodeString(value, current);
        i = next;
        continue;
      }
      if (c === "<" && content[i + 1] !== "<") {
        const close = content.indexOf(">", i);
        if (close < 0) break;
        const hexStr = content.slice(i + 1, close).replace(/\s+/g, "");
        let raw = "";
        for (let h = 0; h + 2 <= hexStr.length; h += 2)
          raw += String.fromCharCode(parseInt(hexStr.slice(h, h + 2), 16));
        pending += decodeString(raw, current);
        i = close + 1;
        continue;
      }
      if (c === "]") {
        // End of a TJ array: the strings inside were decoded as they were
        // scanned; kerning numbers between them need no output.
        i++;
        continue;
      }
      if (c === "'" || c === '"') {
        // ' and " are newline-then-show operators; the string that follows
        // is decoded when its bracket is scanned.
        pending += "\n";
        i++;
        continue;
      }
      const op = content.slice(i).match(/^(Tj|TJ|Td|TD|Tm|T\*|ET)(?![A-Za-z])/);
      if (op) {
        if (op[1] === "Tm" || op[1] === "T*") pending += "\n";
        if (op[1] === "Td" || op[1] === "TD") {
          // A move with a vertical component starts a new line; a purely
          // horizontal move is a glyph advance on the same line.
          const before = content.slice(Math.max(0, i - 40), i);
          const nums = before.match(/(-?[\d.]+)\s+(-?[\d.]+)\s*$/);
          if (nums && parseFloat(nums[2]) !== 0) pending += "\n";
        }
        if (op[1] === "ET") { flush(); full += "\n"; }
        i += op[1].length;
        continue;
      }
      i++;
    }
    flush();
    full += "\n";
  }
  // PDF line breaks are layout, not paragraphs: emit one line per drawn
  // line with no blank lines, and let passagesOf group them for search.
  return full
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line)
    .join("\n");
}

// --- Passages and search -------------------------------------------------

export function passagesOf(text: string): string[] {
  // Blank lines delimit passages. Line-oriented text (most PDF text layers
  // arrive line by line, with few blank lines) is accumulated into passages
  // of a readable size so a phrase that spans two printed lines still
  // matches a single passage.
  const paras: string[] = [];
  let current = "";
  const flush = () => {
    if (current.trim()) paras.push(current.replace(/\s+/g, " ").trim());
    current = "";
  };
  for (const line of text.split("\n")) {
    if (!line.trim()) { flush(); continue; }
    current = current ? current + " " + line.trim() : line.trim();
    if (current.length > 600) flush();
  }
  flush();
  const out: string[] = [];
  for (const clean of paras) {
    if (clean.length <= 1500) { out.push(clean); continue; }
    // Very long paragraphs are chunked near sentence/space boundaries so a
    // passage stays a readable, insertable unit.
    let rest = clean;
    while (rest.length > 1500) {
      let cut = rest.lastIndexOf(". ", 1200);
      if (cut < 400) cut = rest.lastIndexOf(" ", 1200);
      if (cut < 400) cut = 1200;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

export function searchPassages(docs: RefDoc[], query: string, limit = 30): PassageHit[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const phrase = words.join(" ");
  const hits: PassageHit[] = [];
  for (const doc of docs) {
    const passages = passagesOf(doc.text);
    passages.forEach((passage, index) => {
      const lower = passage.toLowerCase();
      if (!words.every((w) => lower.includes(w))) return;
      let score = lower.split(phrase).length - 1;
      for (const w of words) score += (lower.split(w).length - 1) / 10;
      let shown = passage;
      if (passage.length > 700) {
        const at = Math.max(0, lower.indexOf(words[0]));
        const start = Math.max(0, at - 200);
        shown =
          (start > 0 ? "…" : "") +
          passage.slice(start, start + 700).trim() +
          (start + 700 < passage.length ? "…" : "");
      }
      hits.push({
        docId: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        group: doc.group,
        passage: shown,
        index,
        score,
      });
    });
  }
  return hits
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title) || a.index - b.index)
    .slice(0, limit);
}

// --- Library groups --------------------------------------------------------

export function normalizeGroups(groups: string[], docs: RefDoc[]): string[] {
  const out: string[] = [];
  for (const g of [DEFAULT_GROUP, ...groups, ...docs.map((d) => d.group)])
    if (g && !out.includes(g)) out.push(g);
  return out;
}
export function renameGroup(
  docs: RefDoc[],
  groups: string[],
  oldName: string,
  newName: string,
): { docs: RefDoc[]; groups: string[] } {
  const name = newName.trim();
  if (!name || name === oldName) return { docs, groups };
  return {
    docs: docs.map((d) => (d.group === oldName ? { ...d, group: name } : d)),
    groups: groups.map((g) => (g === oldName ? name : g)),
  };
}
export function deleteGroup(
  docs: RefDoc[],
  groups: string[],
  name: string,
): { docs: RefDoc[]; groups: string[] } {
  if (name === DEFAULT_GROUP) return { docs, groups };
  return {
    docs: docs.map((d) => (d.group === name ? { ...d, group: DEFAULT_GROUP } : d)),
    groups: groups.filter((g) => g !== name),
  };
}
