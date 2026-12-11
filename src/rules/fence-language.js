// Every opening code fence, backticks or tildes, names its language in an info
// string. Not fixable: only the author knows what the language is.
export default {
  id: 'fence-language',
  description: 'every opening code fence has an info string',
  check(doc) {
    const problems = [];
    doc.forEach((line, index) => {
      if (line.kind !== 'fence-open' || line.info !== '') return;
      problems.push({
        line: index + 1,
        // Where the fence starts, as an editor shows it: a byte order mark takes no column.
        column: line.content.replace(/^﻿/, '').search(/[`~]/) + 1,
        message: 'Code fence has no language',
      });
    });
    return problems;
  },
};
