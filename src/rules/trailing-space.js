// No line ends in spaces or tabs, inside code fences or out. Fixable.
const TRAILING = /[ \t]+$/;

export default {
  id: 'trailing-space',
  description: 'no line ends in spaces or tabs',
  check(doc) {
    const problems = [];
    doc.forEach((line, index) => {
      const match = TRAILING.exec(line.content);
      if (!match) return;
      // As an editor shows it: a byte order mark takes no column.
      const bom = index === 0 && line.content.startsWith('﻿') ? 1 : 0;
      problems.push({ line: index + 1, column: match.index - bom + 1, message: 'Line ends in spaces or tabs' });
    });
    return problems;
  },
  fix(doc) {
    return doc.map((line) => ({ ...line, content: line.content.replace(TRAILING, '') }));
  },
};
