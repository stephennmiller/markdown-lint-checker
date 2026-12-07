// Turns Markdown text into lines, each tagged with its kind. Only ATX headings
// and backtick or tilde fences are recognized; anything else is 'text'.

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const LIST_ITEM = /^([ \t]*)([-*+])(?:[ \t]|$)/;
const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
// Any indent, unlike CommonMark's 3 spaces: a fence nested under a list item
// must still keep --fix away from the code inside it.
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

export function parseDocument(text) {
  const lines = [];
  let openFence = null;
  for (const piece of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const ending = piece.endsWith('\r\n') ? '\r\n' : piece.endsWith('\n') ? '\n' : '';
    const content = piece.slice(0, piece.length - ending.length);
    const line = { content, ending, ...tag(content, openFence) };
    if (line.kind === 'fence-open') openFence = line.fence;
    if (line.kind === 'fence-close') openFence = null;
    lines.push(line);
  }
  return lines;
}

function tag(content, openFence) {
  const fence = FENCE.exec(content);
  if (openFence) {
    const closes = fence !== null
      && fence[1][0] === openFence[0]
      && fence[1].length >= openFence.length
      && fence[2].trim() === '';
    return { kind: closes ? 'fence-close' : 'code' };
  }
  if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
    return { kind: 'fence-open', fence: fence[1], info: fence[2].trim() };
  }
  if (/^[ \t]*$/.test(content)) return { kind: 'blank' };
  const heading = HEADING.exec(content);
  if (heading) return { kind: 'heading', level: heading[1].length };
  const item = LIST_ITEM.exec(content);
  if (item && !THEMATIC_BREAK.test(content)) {
    return { kind: 'list-item', marker: item[2], indent: item[1].length };
  }
  return { kind: 'text' };
}
