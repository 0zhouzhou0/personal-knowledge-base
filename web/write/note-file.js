// Build and read notes/<slug>.typ files that use #show: note.with(...).

export const NEW_IMPORTS = `#import "/template/note.typ": note, diagram
#import "/template/figures.typ": first-order-block, rc-lowpass
`;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

export function typstString(value) {
  const text = String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n");
  return `"${text}"`;
}

function unescapeTypst(value) {
  return value.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

export function splitTags(text) {
  return String(text || "")
    .split(/[,，、]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function slugifyTitle(title) {
  const trimmed = String(title || "").trim();
  if (!trimmed) return "";
  const ascii = trimmed
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  if (ascii.length >= 3) return ascii;
  const bytes = new TextEncoder().encode(trimmed);
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  return `note-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function isBlockedSlug(slug) {
  return String(slug || "")
    .split("/")
    .includes("journal-2024");
}

export function validateSlug(slug, { existing = [], current = null } = {}) {
  const value = String(slug || "").trim();
  if (!value) return "先写一个地址";
  if (isBlockedSlug(value)) return "这个地址不能使用";
  if (value.length > 80 || !SLUG_RE.test(value)) {
    return "地址只能用小写英文、数字和连字符";
  }
  if (value !== current && existing.includes(value)) return "已经有一篇笔记用了这个地址";
  return "";
}

export function uniqueSlug(base, existing) {
  if (!base) return "";
  if (!existing.includes(base)) return base;
  for (let n = 2; n < 100; n += 1) {
    const next = `${base}-${n}`;
    if (!existing.includes(next)) return next;
  }
  return `${base}-x`;
}

export function parseNote(text) {
  const marker = "#show: note.with(";
  const start = text.indexOf(marker);
  if (start < 0) return null;
  let i = start + marker.length;
  let depth = 1;
  let args = "";
  while (i < text.length) {
    const char = text[i];
    if (char === '"') {
      args += char;
      i += 1;
      while (i < text.length) {
        args += text[i];
        if (text[i] === '"' && text[i - 1] !== "\\") {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return {
          preamble: text.slice(0, start),
          fields: parseFields(args),
          body: text.slice(i + 1),
        };
      }
    }
    args += char;
    i += 1;
  }
  return null;
}

function parseFields(args) {
  const fields = {};
  const stringRe = /(\w+)\s*:\s*"((?:\\.|[^"\\])*)"/g;
  for (const match of args.matchAll(stringRe)) {
    fields[match[1]] = unescapeTypst(match[2]);
  }
  const boolRe = /(\w+)\s*:\s*(true|false)\b/g;
  for (const match of args.matchAll(boolRe)) {
    fields[match[1]] = match[2] === "true";
  }
  const tags = args.match(/tags\s*:\s*\(([^)]*)\)/);
  fields.tags = tags
    ? [...tags[1].matchAll(/"((?:\\.|[^"\\])*)"/g)].map((match) => unescapeTypst(match[1]))
    : [];
  return fields;
}

function typstTags(tags) {
  if (!tags.length) return "()";
  return `(${tags.map((tag) => typstString(tag)).join(", ")},)`;
}

export function buildNote({ preamble, title, date, summary, example, tags, body }) {
  const head = `${String(preamble || "").replace(/\s+$/u, "")}
#show: note.with(
  title: ${typstString(title)},
  date: ${typstString(date)},
  summary: ${typstString(summary)},
  example: ${example ? "true" : "false"},
  tags: ${typstTags(tags)},
)
`;
  const text = String(body || "")
    .replace(/^\n+/u, "")
    .replace(/\s+$/u, "");
  return text ? `${head}\n${text}\n` : head;
}

export function todayISO(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
