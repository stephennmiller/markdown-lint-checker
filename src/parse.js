// Turns Markdown text into lines, each tagged with its kind. Only ATX headings
// and backtick or tilde fences are recognized; anything else is 'text'.

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const LIST_ITEM = /^([ \t]*)([-*+])(?:[ \t]|$)/;
// At most 3 columns deep: a deeper numbered line is indented code or already in a list.
const ORDERED_ITEM = /^ {0,3}\d{1,9}[.)](?:[ \t]|$)/;
const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

// Columns of leading whitespace, with a tab stop every 4 columns as in CommonMark.
function indentWidth(text) {
  let width = 0;
  for (const ch of /^[ \t]*/.exec(text)[0]) width = ch === '\t' ? width + 4 - (width % 4) : width + 1;
  return width;
}

export function parseDocument(text) {
  const lines = [];
  let openFence = null;
  let inList = false;
  for (const piece of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const ending = piece.endsWith('\r\n') ? '\r\n' : piece.endsWith('\n') ? '\n' : '';
    const content = piece.slice(0, piece.length - ending.length);
    // A byte order mark is not Markdown, but stays in content so --fix writes it back.
    const bom = lines.length === 0 && content.startsWith('﻿') ? 1 : 0;
    const body = content.slice(bom);
    const line = { content, ending, ...tag(body, openFence, inList) };
    if (line.kind === 'list-item') line.indent += bom;
    if (line.kind === 'fence-open') openFence = { fence: line.fence, indent: indentWidth(body) };
    if (line.kind === 'fence-close') openFence = null;
    if (line.kind === 'list-item' || (line.kind === 'text' && ORDERED_ITEM.test(body))) inList = true;
    else if (line.kind !== 'code' && /^\S/.test(body)) inList = false;
    lines.push(line);
  }
  return lines;
}

function tag(content, openFence, inList) {
  const fence = FENCE.exec(content);
  if (openFence) {
    // CommonMark allows a closing fence 3 columns of indent; counting from the
    // opener keeps that true for fences nested under list items.
    const closes = fence !== null
      && fence[1][0] === openFence.fence[0]
      && fence[1].length >= openFence.fence.length
      && fence[2].trim() === ''
      && indentWidth(content) <= openFence.indent + 3;
    return { kind: closes ? 'fence-close' : 'code' };
  }
  if (/^[ \t]*$/.test(content)) return { kind: 'blank' };
  // Four columns of indent make an indented code block (text) unless the line
  // continues a list, where it can be a nested list item or fence.
  // shortcut: a list ends at the next unindented line that is not a list item, so
  // a lazy continuation line ends it early; track item content indent if that bites.
  if (indentWidth(content) >= 4 && !inList) return { kind: 'text' };
  if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
    return { kind: 'fence-open', fence: fence[1], info: fence[2].trim() };
  }
  const heading = HEADING.exec(content);
  if (heading) return { kind: 'heading', level: heading[1].length };
  const item = LIST_ITEM.exec(content);
  if (item && !THEMATIC_BREAK.test(content)) {
    return { kind: 'list-item', marker: item[2], indent: item[1].length };
  }
  return { kind: 'text' };
}
