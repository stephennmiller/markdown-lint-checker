// The first heading in a file must be level 1. A file with no headings passes.
export default {
  id: 'first-heading-h1',
  description: 'the first heading is level 1',
  check(doc) {
    const index = doc.findIndex((line) => line.kind === 'heading');
    if (index === -1 || doc[index].level === 1) return [];
    const { content, level } = doc[index];
    return [{
      line: index + 1,
      // Where the #s start, as an editor shows it: a byte order mark takes no column.
      column: content.replace(/^﻿/, '').indexOf('#') + 1,
      message: `First heading is level ${level}, not level 1`,
    }];
  },
};
