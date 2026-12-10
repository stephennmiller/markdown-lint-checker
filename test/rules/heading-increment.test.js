import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/heading-increment.js';

const check = (text) => rule.check(parseDocument(text), { rules: {}, lineLength: 80 });

test('headings that go down one level at a time, or back up any number, report nothing', () => {
  assert.deepEqual(check('# A\n## B\n### C\n#### D\n##### E\n###### F\n## G\n'), []);
});

test('a heading two levels deeper than the one before it is reported on its own line', () => {
  assert.deepEqual(check('# Title\n\nText.\n\n### Too deep\n'), [
    { line: 5, column: 1, message: 'Heading jumps from level 1 to level 3' },
  ]);
});

test('each heading is compared with the heading just before it, not the deepest so far', () => {
  assert.deepEqual(check('# A\n## B\n### C\n# D\n### E\n'), [
    { line: 5, column: 1, message: 'Heading jumps from level 1 to level 3' },
  ]);
});

test('the column is where the heading marker starts, after any indent or byte order mark', () => {
  assert.deepEqual(check('﻿# A\n   ### C\n').map((p) => [p.line, p.column]), [[2, 4]]);
});

test('the first heading is not compared with anything, so a file starting at ## reports nothing here', () => {
  assert.deepEqual(check('## Start\n### Next\n'), []);
});

test('a file with no headings reports nothing', () => {
  assert.deepEqual(check('Just text.\n\n- a list\n'), []);
  assert.deepEqual(check(''), []);
});

test('a heading-like line inside a code fence is not a heading', () => {
  assert.deepEqual(check('# A\n\n```md\n### not a heading\n```\n'), []);
});

test('the rule cannot fix what it finds', () => {
  assert.equal(rule.id, 'heading-increment');
  assert.equal(rule.fix, undefined);
});
