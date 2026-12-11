// Every unordered list item in a file, nested or not, uses the marker of the
// first one: -, * or +. Ordered items, thematic breaks and lines in a code
// fence are not list items. Fixable.
const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const LONE_DASH = /^[ \t]*-[ \t]*$/;

// The list items whose marker differs from the first one's, and that marker.
function offenders(doc) {
  const items = doc.filter((line) => line.kind === 'list-item');
  const first = items[0]?.marker;
  return { first, lines: new Set(items.filter((line) => line.marker !== first)) };
}

export default {
  id: 'list-marker',
  description: 'unordered list items all use the first item\'s marker',
  check(doc) {
    const { first, lines } = offenders(doc);
    const problems = [];
    doc.forEach((line, index) => {
      if (!lines.has(line)) return;
      // The first list item is never reported, so a byte order mark, which can
      // only start line 1, is never before a reported marker.
      problems.push({ line: index + 1, column: line.indent + 1, message: `List marker is ${line.marker}, not ${first}` });
    });
    return problems;
  },
  fix(doc) {
    const { first, lines } = offenders(doc);
    return doc.map((line, index) => {
      if (!lines.has(line)) return line;
      const content = line.content.slice(0, line.indent) + first + line.content.slice(line.indent + 1);
      // Leave a line as it is when the new marker would change what it is:
      // '* - -' is a list item but '- - -' is a thematic break, and a lone '-'
      // under paragraph text underlines a heading.
      const underline = LONE_DASH.test(content) && doc[index - 1]?.kind === 'text';
      return THEMATIC_BREAK.test(content) || underline ? line : { ...line, content };
    });
  },
};
