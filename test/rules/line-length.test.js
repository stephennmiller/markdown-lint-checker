import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/line-length.js';

const check = (text, options = { rules: {}, lineLength: 80 }) => rule.check(parseDocument(text), options);
const where = (text, options) => check(text, options).map((p) => [p.line, p.column]);

// Prose of exactly n characters, ending in a full stop.
const prose = (n) => 'Some words '.repeat(20).slice(0, n - 1) + '.';
// A URL of exactly n characters: 'https://example.com/' is 20 of them.
const url = (n) => 'https://example.com/' + 'a'.repeat(n - 20);

test('a line of exactly lineLength characters reports nothing', () => {
  assert.equal(prose(80).length, 80);
  assert.deepEqual(check(`${prose(80)}\n`), []);
});

test('an 81-character prose line is reported at column 81, the first one past the limit', () => {
  assert.deepEqual(check(`# Title\n\n${prose(81)}\n`), [
    { line: 3, column: 81, message: 'Line is 81 characters long, over the limit of 80' },
  ]);
});

test('list items and indented code blocks, which are text, are checked like prose', () => {
  assert.deepEqual(where(`- ${prose(79)}\n\n    ${prose(77)}\n`), [[1, 81], [3, 81]]);
});

test('the same long line inside a code fence is not reported, but outside it is', () => {
  const long = prose(81);
  assert.deepEqual(where(`${long}\n\n\`\`\`text\n${long}\n\`\`\`\n\n~~~\n${long}\n~~~\n`), [[1, 81]]);
});

test('a long heading is not reported, but the same text as prose is', () => {
  const long = prose(81);
  assert.deepEqual(where(`# ${long}\n\n### ${long}\n\n${long}\n`), [[5, 81]]);
});

test('the fence lines themselves are not reported, however long the info string', () => {
  assert.deepEqual(where(`\`\`\`${prose(90)}\ncode\n\`\`\`\n${prose(81)}\n`), [[4, 81]]);
});

test('a lone 120-character URL is not reported, but a lone 120-character word that is not a URL is', () => {
  assert.equal(url(120).length, 120);
  assert.deepEqual(where(`${url(120)}\n\n${'a'.repeat(120)}\n`), [[3, 81]]);
});

test('a long URL with short text around it is not reported, however long the line is in total', () => {
  assert.deepEqual(check(`See ${url(120)} for the details.\n- ${url(100)}\n`), []);
});

test('a URL wrapped in angle brackets or in a Markdown link counts as a URL', () => {
  assert.deepEqual(check(`<${url(100)}>\n\nRead [the full guide](${url(100)}).\n`), []);
});

test('a line with a URL is still reported when it could be wrapped', () => {
  const lines = [
    // The text besides the URL is 85 characters, too long by itself.
    `${url(100)} ${prose(84)}`,
    // Two long URLs: the line can be split between them.
    `${url(90)} ${url(90)}`,
    // A long URL and another long word that is not a URL.
    `${url(90)} ${'a'.repeat(90)}`,
    // The URL is shorter than the limit, so it is not a long word: wrap before it.
    `${prose(50)} ${url(40)}`,
  ];
  assert.deepEqual(where(`${lines.join('\n')}\n`), [[1, 81], [2, 81], [3, 81], [4, 81]]);
});

test('lineLength comes from the options: at 100 an 81-character line passes and a 101-character one does not', () => {
  assert.deepEqual(check(`${prose(81)}\n${prose(100)}\n${prose(101)}\n`, { rules: {}, lineLength: 100 }), [
    { line: 3, column: 101, message: 'Line is 101 characters long, over the limit of 100' },
  ]);
});

test('without a lineLength in the options the limit is 80', () => {
  assert.deepEqual(where(`${prose(80)}\n${prose(81)}\n`, { rules: {} }), [[2, 81]]);
});

test('a character is a code point, so an emoji, an accented letter and a tab each count as one', () => {
  // 80 of each: 160 UTF-16 code units for the emoji, 80 code points.
  assert.deepEqual(check(`${'😀'.repeat(80)}\n${'é'.repeat(80)}\n\t${prose(79)}\n`), []);
  assert.deepEqual(check(`${'😀'.repeat(81)}\n`), [
    { line: 1, column: 81, message: 'Line is 81 characters long, over the limit of 80' },
  ]);
});

test('a byte order mark takes no column', () => {
  assert.deepEqual(check(`﻿${prose(80)}\n`), []);
  assert.deepEqual(where(`﻿${prose(81)}\n`), [[1, 81]]);
});

test('the rule cannot fix what it finds', () => {
  assert.equal(rule.id, 'line-length');
  assert.equal(rule.fix, undefined);
});
