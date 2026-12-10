// No two blank lines in a row, and the file ends with exactly one newline.
// Fixable. Blank lines inside a code fence are code, so they are left alone;
// that includes blank lines at the end of a fence that is never closed.

// Where the blank lines at the end of the file start: doc.length if none.
function endOfText(doc) {
  let end = doc.length;
  while (end > 0 && doc[end - 1].kind === 'blank') end--;
  return end;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default {
  id: 'blank-lines',
  description: 'no two blank lines in a row, and the file ends with one newline',
  check(doc) {
    const problems = [];
    const end = endOfText(doc);
    for (let start = 0; start < end; start++) {
      if (doc[start].kind !== 'blank') continue;
      let next = start + 1;
      while (doc[next].kind === 'blank') next++;
      if (next - start > 1) problems.push({ line: start + 2, column: 1, message: `${plural(next - start, 'blank line')} in a row` });
      start = next;
    }
    if (end < doc.length) {
      problems.push({ line: end + 1, column: 1, message: `File ends with ${plural(doc.length - end, 'blank line')}` });
    } else if (end > 0 && doc[end - 1].ending === '') {
      const last = doc[end - 1].content;
      const bom = end === 1 && last.startsWith('﻿') ? 1 : 0;
      problems.push({ line: end, column: last.length - bom + 1, message: 'File does not end with a newline' });
    }
    return problems;
  },
  fix(doc) {
    const lines = doc.slice(0, endOfText(doc)).filter((line, i, all) => !(line.kind === 'blank' && all[i - 1]?.kind === 'blank'));
    const last = lines.at(-1);
    // Only the last line can lack an ending; it takes the one before it, so a CRLF file stays CRLF.
    if (last?.ending === '') lines[lines.length - 1] = { ...last, ending: lines.at(-2)?.ending ?? '\n' };
    return lines;
  },
};
