import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/trailing-space.js';

const OPTIONS = { rules: {}, lineLength: 80 };
const check = (text) => rule.check(parseDocument(text), OPTIONS);
const fix = (text) => rule.fix(parseDocument(text), OPTIONS).map((line) => line.content + line.ending).join('');

test('lines without trailing spaces or tabs report nothing', () => {
  assert.deepEqual(check('# Title\n\nSome text.\n\tIndented with a tab.\n'), []);
});

test('a line ending in two spaces is reported at the column of the first trailing space', () => {
  assert.deepEqual(check('# Title\n\nHard break  \nnext\n'), [
    { line: 3, column: 11, message: 'Line ends in spaces or tabs' },
  ]);
});

test('tabs and a mix of spaces and tabs count, and so does a line of only whitespace', () => {
  assert.deepEqual(check('a\t\nb \t \n  \n').map((p) => [p.line, p.column]), [[1, 2], [2, 2], [3, 1]]);
});

test('lines inside a code fence are checked too', () => {
  assert.deepEqual(check('```js\nlet a = 1; \n```\n').map((p) => [p.line, p.column]), [[2, 11]]);
});

test('a byte order mark takes no column', () => {
  assert.deepEqual(check('﻿ab \n').map((p) => p.column), [3]);
});

test('fix strips trailing spaces and tabs and leaves everything else as it was', () => {
  assert.equal(fix('# Title  \n\nText\t\n  \n\tkeep the indent \nlast '), '# Title\n\nText\n\n\tkeep the indent\nlast');
});

test('fix keeps each line\'s own ending and a byte order mark', () => {
  assert.equal(fix('﻿a  \r\nb\t\nc \r\n'), '﻿a\r\nb\nc\r\n');
});

test('fix on a clean file gives back the same text', () => {
  const text = '# Title\r\n\r\nText.\r\n';
  assert.equal(fix(text), text);
});
