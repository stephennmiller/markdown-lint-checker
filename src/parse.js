// Turns Markdown text into lines, each tagged with its kind. Only ATX headings
// and backtick or tilde fences are recognized; anything else is 'text'.

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const LIST_ITEM = /^([ \t]*)([-*+])(?:[ \t]|$)/;
const ORDERED_ITEM = /^[ \t]*\d{1,9}[.)](?:[ \t]|$)/;
const ITEM_PREFIX = /^([ \t]*(?:[-*+]|\d{1,9}[.)]))[ \t]*/;
const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

// Columns that text takes up, with a tab stop every 4 columns as in CommonMark.
function width(text) {
  let columns = 0;
  for (const ch of text) columns = ch === '\t' ? columns + 4 - (columns % 4) : columns + 1;
  return columns;
}

const indentWidth = (text) => width(/^[ \t]*/.exec(text)[0]);

// The column where a list item's content starts. An empty item, or one whose
// text starts with indented code, has its content one column past the marker.
function contentColumn(body) {
  const [prefix, marker] = ITEM_PREFIX.exec(body);
  const end = width(marker);
  return prefix.length === body.length || width(prefix) - end > 4 ? end + 1 : width(prefix);
}

export function parseDocument(text) {
  const lines = [];
  let openFence = null;
  // Content columns of the open list items, innermost last.
  const items = [];
  for (const piece of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const ending = piece.endsWith('\r\n') ? '\r\n' : piece.endsWith('\n') ? '\n' : '';
    const content = piece.slice(0, piece.length - ending.length);
    // A byte order mark is not Markdown, but stays in content so --fix writes it back.
    const bom = lines.length === 0 && content.startsWith('﻿') ? 1 : 0;
    const body = content.slice(bom);
    const indent = indentWidth(body);
    // CommonMark counts indents from the margin of the line's container: the
    // content column of the innermost list item it is indented into, else 0.
    const margin = items.findLast((column) => column <= indent) ?? 0;
    const line = { content, ending, ...tag(body, openFence, indent - margin) };
    if (line.kind === 'list-item') line.indent += bom;
    if (line.kind === 'fence-open') openFence = { fence: line.fence, margin };
    if (line.kind === 'fence-close') openFence = null;
    if (line.kind === 'list-item' || (line.kind === 'text' && indent - margin < 4 && ORDERED_ITEM.test(body))) {
      while (items.at(-1) > indent) items.pop();
      items.push(contentColumn(body));
    } else if (line.kind !== 'code' && /^\S/.test(body)) items.length = 0;
    lines.push(line);
  }
  return lines;
}

// relativeIndent: columns of indent past the line's container margin.
function tag(content, openFence, relativeIndent) {
  const fence = FENCE.exec(content);
  if (openFence) {
    const closes = fence !== null
      && fence[1][0] === openFence.fence[0]
      && fence[1].length >= openFence.fence.length
      && fence[2].trim() === ''
      && indentWidth(content) - openFence.margin <= 3;
    return { kind: closes ? 'fence-close' : 'code' };
  }
  if (/^[ \t]*$/.test(content)) return { kind: 'blank' };
  // Four columns past the margin make an indented code block, which is text.
  // shortcut: a list ends at the next unindented line that is not a list item, so
  // a lazy continuation line ends it early; follow paragraph laziness if that bites.
  if (relativeIndent >= 4) return { kind: 'text' };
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
