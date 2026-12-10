import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/first-heading-h1.js';

const check = (text) => rule.check(parseDocument(text), { rules: {}, lineLength: 80 });

test('a file whose first heading is level 1 reports nothing, whatever follows', () => {
  assert.deepEqual(check('Intro text.\n\n# Title\n\n### Later\n'), []);
});

test('a first heading below level 1 is reported on its line', () => {
  assert.deepEqual(check('Intro text.\n\n## Not a title\n\n# Title\n'), [
    { line: 3, column: 1, message: 'First heading is level 2, not level 1' },
  ]);
});

test('the column is where the heading marker starts, after any indent or byte order mark', () => {
  assert.deepEqual(check('﻿  ### C\n').map((p) => [p.line, p.column]), [[1, 3]]);
});

test('a file with no headings reports nothing', () => {
  assert.deepEqual(check('Just text.\n'), []);
  assert.deepEqual(check(''), []);
});

test('a heading-like line inside a code fence is not the first heading', () => {
  assert.deepEqual(check('```md\n## not a heading\n```\n\n# Title\n'), []);
});

test('the rule cannot fix what it finds', () => {
  assert.equal(rule.id, 'first-heading-h1');
  assert.equal(rule.fix, undefined);
});
