import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatText } from '../src/report.js';

test('each problem is one file:line:column rule-id message line, in the order given', () => {
  const results = [
    { file: 'a.md', problems: [{ line: 3, column: 1, rule: 'heading-increment', message: 'heading level skips from 1 to 3' }] },
    { file: 'b.md', problems: [] },
    { file: 'docs/c.md', problems: [{ line: 1, column: 7, rule: 'x', message: 'one' }, { line: 2, column: 1, rule: 'y', message: 'two' }] },
  ];
  assert.equal(
    formatText(results),
    'a.md:3:1 heading-increment heading level skips from 1 to 3\ndocs/c.md:1:7 x one\ndocs/c.md:2:1 y two\n',
  );
});

test('no problems print nothing', () => {
  assert.equal(formatText([{ file: 'a.md', problems: [] }]), '');
  assert.equal(formatText([]), '');
});
