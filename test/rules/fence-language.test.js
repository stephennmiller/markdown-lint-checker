import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/fence-language.js';

const check = (text) => rule.check(parseDocument(text), { rules: {}, lineLength: 80 });

test('a fence opened with three backticks and no info string is reported on its opening line', () => {
  assert.deepEqual(check('# Title\n\n```\ncode\n```\n'), [
    { line: 3, column: 1, message: 'Code fence has no language' },
  ]);
});

test('a fence with a non-empty info string reports nothing, backticks or tildes', () => {
  assert.deepEqual(check('```js\na\n```\n\n~~~ python\nb\n~~~\n\n````text {.wide}\nc\n````\n'), []);
});

test('a tilde fence, a longer fence, and one with only spaces after it count as having no info string', () => {
  assert.deepEqual(check('~~~\na\n~~~\n\n`````\nb\n`````\n\n```   \nc\n```\n').map((p) => p.line), [1, 5, 9]);
});

test('the column is the first backtick or tilde, after its indent, and a byte order mark takes no column', () => {
  assert.deepEqual(check('﻿  ```\na\n```\n\n ~~~\nb\n~~~\n').map((p) => [p.line, p.column]), [[1, 3], [5, 2]]);
});

test('closing fences and fence-like lines inside a fence are not reported', () => {
  assert.deepEqual(check('````md\n```\n# not a heading\n```\n````\n'), []);
});

test('an opening fence that is never closed is still reported', () => {
  assert.deepEqual(check('Text.\n\n```\nno end\n').map((p) => p.line), [3]);
});

test('the rule cannot fix what it finds', () => {
  assert.equal(rule.id, 'fence-language');
  assert.equal(rule.fix, undefined);
});
