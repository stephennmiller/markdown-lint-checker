import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/list-marker.js';

const OPTIONS = { rules: {}, lineLength: 80 };
const check = (text) => rule.check(parseDocument(text), OPTIONS);
const fix = (text) => rule.fix(parseDocument(text), OPTIONS).map((line) => line.content + line.ending).join('');

test('a file whose list items all use one marker, nested or not, reports nothing', () => {
  assert.deepEqual(check('- a\n- b\n  - nested\n\nText.\n\n- c\n'), []);
  assert.deepEqual(check('* a\n* b\n'), []);
  assert.deepEqual(check('+ a\n+ b\n'), []);
});

test('a file with no unordered list reports nothing', () => {
  assert.deepEqual(check('# Title\n\n1. one\n2. two\n'), []);
  assert.deepEqual(check(''), []);
});

test('- then * reports list-marker on the * line, at the marker', () => {
  assert.deepEqual(check('- one\n* two\n'), [
    { line: 2, column: 1, message: 'List marker is *, not -' },
  ]);
});

test('every later item is held to the first marker in the file, + and - included', () => {
  assert.deepEqual(check('+ a\n- b\n+ c\n* d\n\nText.\n\n- e\n').map((p) => [p.line, p.message]), [
    [2, 'List marker is -, not +'],
    [4, 'List marker is *, not +'],
    [8, 'List marker is -, not +'],
  ]);
});

test('the column is the marker\'s, after its indent, and a byte order mark takes no column', () => {
  assert.deepEqual(check('﻿- a\n  * b\n\t+ c\n').map((p) => [p.line, p.column]), [[2, 3], [3, 2]]);
});

test('ordered items, thematic breaks and markers inside a code fence are not list items', () => {
  assert.deepEqual(check('- a\n\n1. one\n\n* * *\n\n```md\n* in a fence\n+ also\n```\n'), []);
});

test('fix changes each odd marker to the first one and keeps indent and text', () => {
  assert.equal(fix('- a\n* b\n  + nested *text*\n\t* tab\n'), '- a\n- b\n  - nested *text*\n\t- tab\n');
});

test('fix keeps each line\'s own ending and a byte order mark', () => {
  assert.equal(fix('﻿* a\r\n- b\n+ c\r\n'), '﻿* a\r\n* b\n* c\r\n');
});

test('fix leaves a line alone when the new marker would turn it into a thematic break', () => {
  // '* - -' is a list item, but '- - -' is a thematic break.
  const text = '- a\n* - -\n';
  assert.deepEqual(check(text).map((p) => p.line), [2]);
  assert.equal(fix(text), text);
});

test('fix leaves an empty item under paragraph text alone, as a lone - there would underline a heading', () => {
  // 'Some text\n-' is a setext heading, so '*' or '+' must not become '-' there.
  for (const text of ['- a\n\nSome text\n*\n', '- a\n\nSome text\n+   \n', '- a\n\nSome text\n  *\n']) {
    assert.deepEqual(check(text).map((p) => p.line), [4], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('fix still changes an empty item that is not under paragraph text', () => {
  assert.equal(fix('- a\n*\n\n* \n'), '- a\n-\n\n- \n');
});

test('fix on a file with one marker gives back the same text', () => {
  const text = '# Title\r\n\r\n* a\r\n  * b\r\n';
  assert.equal(fix(text), text);
});

test('the rule can fix what it finds', () => {
  assert.equal(rule.id, 'list-marker');
  assert.equal(typeof rule.fix, 'function');
});
