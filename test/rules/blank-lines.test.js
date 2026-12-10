import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/blank-lines.js';

const OPTIONS = { rules: {}, lineLength: 80 };
const check = (text) => rule.check(parseDocument(text), OPTIONS);
const fix = (text) => rule.fix(parseDocument(text), OPTIONS).map((line) => line.content + line.ending).join('');

test('single blank lines and a file ending in one newline report nothing', () => {
  assert.deepEqual(check('# Title\n\nText.\n\nMore.\n'), []);
  assert.deepEqual(check('# Title\r\n\r\nText.\r\n'), []);
});

test('an empty file reports nothing', () => {
  assert.deepEqual(check(''), []);
});

test('three blank lines in a row are reported once, on the first extra blank line', () => {
  assert.deepEqual(check('# Title\n\n\n\nText.\n'), [
    { line: 3, column: 1, message: '3 blank lines in a row' },
  ]);
});

test('each run of blank lines is reported, and lines of only spaces or tabs count as blank', () => {
  assert.deepEqual(check('a\n\n  \nb\n\t\n\n\nc\n').map((p) => [p.line, p.message]), [
    [3, '2 blank lines in a row'],
    [6, '3 blank lines in a row'],
  ]);
});

test('blank lines inside a code fence are code, so they are left alone', () => {
  assert.deepEqual(check('```\n\n\n\n```\n'), []);
});

test('a file ending in two newlines is reported on its last line', () => {
  assert.deepEqual(check('# Title\n\nText.\n\n'), [
    { line: 4, column: 1, message: 'File ends with 1 blank line' },
  ]);
});

test('blank lines at the end are reported once, as the ending, not also as a run', () => {
  assert.deepEqual(check('Text.\r\n\r\n\r\n\r\n'), [
    { line: 2, column: 1, message: 'File ends with 3 blank lines' },
  ]);
  assert.deepEqual(check('\n\n'), [{ line: 1, column: 1, message: 'File ends with 2 blank lines' }]);
});

test('a file with no final newline is reported just past the end of its last line', () => {
  assert.deepEqual(check('# Title\n\nText.'), [
    { line: 3, column: 6, message: 'File does not end with a newline' },
  ]);
  assert.deepEqual(check('﻿# T').map((p) => p.column), [4]);
});

test('fix collapses each run of blank lines to its first line', () => {
  assert.equal(fix('a\n\n\n\nb\n  \n\t\nc\n'), 'a\n\nb\n  \nc\n');
});

test('fix leaves blank lines inside a code fence', () => {
  const text = '```\n\n\n```\n';
  assert.equal(fix(text), text);
});

test('fix drops blank lines at the end so the file ends in one newline', () => {
  assert.equal(fix('a\n\n\n'), 'a\n');
  assert.equal(fix('a\r\n\r\n'), 'a\r\n');
  assert.equal(fix('\n\n'), '');
});

test('fix adds a missing final newline in the file\'s own line ending', () => {
  assert.equal(fix('a'), 'a\n');
  assert.equal(fix('a\r\nb'), 'a\r\nb\r\n');
  assert.equal(fix('﻿# T'), '﻿# T\n');
});

test('fix on a clean file gives back the same text', () => {
  const text = '# Title\r\n\r\nText.\r\n';
  assert.equal(fix(text), text);
});
