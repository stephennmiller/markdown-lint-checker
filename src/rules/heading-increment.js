// A heading may be at most one level deeper than the heading before it. Going
// back up any number of levels is fine, and the first heading is left to
// first-heading-h1.
export default {
  id: 'heading-increment',
  description: 'headings go down one level at a time',
  check(doc) {
    const problems = [];
    let previous = null;
    doc.forEach((line, index) => {
      if (line.kind !== 'heading') return;
      if (previous !== null && line.level > previous + 1) {
        problems.push({
          line: index + 1,
          // Where the #s start, as an editor shows it: a byte order mark takes no column.
          column: line.content.replace(/^﻿/, '').indexOf('#') + 1,
          message: `Heading jumps from level ${previous} to level ${line.level}`,
        });
      }
      previous = line.level;
    });
    return problems;
  },
};
