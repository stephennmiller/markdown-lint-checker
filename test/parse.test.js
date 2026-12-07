import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDocument } from '../src/parse.js';

const kinds = (text) => parseDocument(text).map((line) => line.kind);
const first = (text) => parseDocument(text)[0];
const rejoin = (lines) => lines.map((line) => line.content + line.ending).join('');

test('an empty file has no lines', () => {
  assert.deepEqual(parseDocument(''), []);
});

test('each line keeps its own ending, so the lines join back to the original text', () => {
  const text = 'a\nb\r\nc';
  const lines = parseDocument(text);
  assert.deepEqual(
    lines.map((line) => [line.content, line.ending]),
    [['a', '\n'], ['b', '\r\n'], ['c', '']],
  );
  assert.equal(rejoin(lines), text);
});

test('a final newline does not add an empty last line', () => {
  assert.deepEqual(kinds('a\n'), ['text']);
  assert.deepEqual(kinds('a\n\n'), ['text', 'blank']);
});

test('empty and whitespace-only lines are blank', () => {
  assert.deepEqual(kinds('\n  \t\n'), ['blank', 'blank']);
});

test('ATX headings carry their level', () => {
  for (let level = 1; level <= 6; level++) {
    const content = `${'#'.repeat(level)} Title`;
    assert.deepEqual(first(content), { content, ending: '', kind: 'heading', level });
  }
  assert.equal(first('#').level, 1);
  assert.equal(first('   ## three spaces').level, 2);
});

test('lines that only look like headings are text', () => {
  assert.deepEqual(kinds('#hashtag\n####### seven\n    # four spaces'), ['text', 'text', 'text']);
});

test('list items carry their marker and indent', () => {
  assert.deepEqual(first('- a'), { content: '- a', ending: '', kind: 'list-item', marker: '-', indent: 0 });
  assert.equal(first('* b').marker, '*');
  assert.equal(first('+ c').marker, '+');
  assert.equal(first('  - nested').indent, 2);
  assert.equal(parseDocument('- a\n\t-\ttab')[1].indent, 1);
});

test('lines that only look like list items are text', () => {
  assert.deepEqual(kinds('-dash\n1. ordered\n* * *\n- - -\n---'), ['text', 'text', 'text', 'text', 'text']);
});

test('fences open with backticks or tildes and keep their info string', () => {
  assert.deepEqual(first('```js'), { content: '```js', ending: '', kind: 'fence-open', fence: '```', info: 'js' });
  assert.deepEqual(first('~~~~'), { content: '~~~~', ending: '', kind: 'fence-open', fence: '~~~~', info: '' });
  assert.equal(first('```  js extra  ').info, 'js extra');
});

test('lines inside a fence are code, even ones that look like headings, list items or blanks', () => {
  assert.deepEqual(
    kinds('```\n# h\n- item\n\n```\n# after'),
    ['fence-open', 'code', 'code', 'code', 'fence-close', 'heading'],
  );
});

test('only the same fence character, at least as long as the opener, closes a fence', () => {
  assert.deepEqual(kinds('````\n~~~~\n```\n`````'), ['fence-open', 'code', 'code', 'fence-close']);
});

test('a fence line with an info string does not close a fence', () => {
  assert.deepEqual(kinds('```\n```js\n```'), ['fence-open', 'code', 'fence-close']);
});

test('a closing fence indented four or more columns is code, however far the opener is indented', () => {
  assert.deepEqual(kinds('```\nx\n    ```\n# y\n```'), ['fence-open', 'code', 'code', 'code', 'fence-close']);
  assert.deepEqual(kinds('```\n\t```\n```'), ['fence-open', 'code', 'fence-close']);
  assert.deepEqual(kinds('```\n   ```\n# y'), ['fence-open', 'fence-close', 'heading']);
  assert.deepEqual(kinds('  ```\ncode\n    ```\n# h\n  ```'), ['fence-open', 'code', 'code', 'code', 'fence-close']);
  assert.deepEqual(
    kinds('\t1. h\n  ```\n\t```\n    ```\n# h\n~~~\n---\n\t```'),
    ['text', 'fence-open', 'code', 'code', 'code', 'code', 'code', 'code'],
  );
});

test('an unclosed fence runs to the end of the file', () => {
  assert.deepEqual(kinds('~~~\n# h\n- x'), ['fence-open', 'code', 'code']);
});

test('a backtick in the info string of a backtick fence means it is not a fence', () => {
  assert.deepEqual(kinds('```a`b\n# h'), ['text', 'heading']);
});

test('a fence indented under a list item still protects its code', () => {
  assert.deepEqual(
    kinds('- step\n\n    ```sh\n    * not a list item\n    ```'),
    ['list-item', 'blank', 'fence-open', 'code', 'fence-close'],
  );
});

test('lines indented four or more columns outside a list are text, like an indented code block', () => {
  assert.deepEqual(
    kinds('Example:\n\n    - foo\n\t* bar\n    ~~~\n\n# after'),
    ['text', 'blank', 'text', 'text', 'text', 'blank', 'heading'],
  );
});

test('a list item nested four columns deep is still a list item', () => {
  assert.deepEqual(kinds('- a\n    - b'), ['list-item', 'list-item']);
});

test('in a list item, fence indents count from the column where the item content starts', () => {
  assert.deepEqual(
    kinds('- a\n\n   ```\n      ```\n      # x\n   ```'),
    ['list-item', 'blank', 'fence-open', 'code', 'code', 'fence-close'],
  );
  assert.deepEqual(
    kinds('- a\n\n      ```\n      x\n      ```\n# h'),
    ['list-item', 'blank', 'text', 'text', 'text', 'heading'],
  );
});

test('an empty list item, or one that starts with indented code, has its content one column past the marker', () => {
  assert.deepEqual(kinds('-     code\n\n      ```\n# h'), ['list-item', 'blank', 'text', 'heading']);
  assert.deepEqual(kinds('-\n  ```\n     ```\n# h'), ['list-item', 'fence-open', 'fence-close', 'heading']);
});

test('a fence indented under a numbered list item is still a fence', () => {
  assert.deepEqual(
    kinds('1. step\n\n    ```sh\n    * not a list item\n    ```'),
    ['text', 'blank', 'fence-open', 'code', 'fence-close'],
  );
});

test('a numbered line inside indented code does not start a list', () => {
  assert.deepEqual(kinds('Example:\n\n    1. step\n    - foo'), ['text', 'blank', 'text', 'text']);
  assert.deepEqual(kinds('Example:\n\n 1. step\n    - nested'), ['text', 'blank', 'text', 'list-item']);
  assert.deepEqual(kinds('Example:\n\n    1. step\n       - foo'), ['text', 'blank', 'text', 'text']);
});

test('a list item ends the items nested deeper than it', () => {
  assert.deepEqual(
    kinds('- a\n  - b\n-   c\n\n   ```\n     ```\n# h'),
    ['list-item', 'list-item', 'list-item', 'blank', 'fence-open', 'code', 'code'],
  );
});

test('a list ends at the next unindented line', () => {
  assert.deepEqual(kinds('- a\n\nParagraph\n\n    - code'), ['list-item', 'blank', 'text', 'blank', 'text']);
});

test('a byte order mark does not hide the kind of the first line', () => {
  assert.deepEqual(first('﻿# T'), { content: '﻿# T', ending: '', kind: 'heading', level: 1 });
  const item = first('﻿- a');
  assert.equal(item.content[item.indent], '-');
  assert.deepEqual(kinds('﻿```\n# x\n```'), ['fence-open', 'code', 'fence-close']);
});

test('a file with Windows line endings is tagged the same and keeps its \\r\\n endings', () => {
  const text = readFileSync(new URL('./fixtures/crlf.md', import.meta.url), 'utf8');
  const lines = parseDocument(text);
  assert.deepEqual(
    lines.map((line) => line.kind),
    ['heading', 'blank', 'list-item', 'blank', 'fence-open', 'code', 'fence-close'],
  );
  assert.ok(lines.every((line) => line.ending === '\r\n' && !line.content.includes('\r')));
  assert.equal(lines[4].info, 'js');
  assert.equal(rejoin(lines), text);
});
