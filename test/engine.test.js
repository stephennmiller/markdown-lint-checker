import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixText, loadRules, runRules } from '../src/engine.js';

const OPTIONS = { rules: {}, lineLength: 80 };
const rule = (id, problems) => ({ id, description: 'stand-in', check: () => problems });
const shown = (problems) => problems.map((p) => `${p.line}:${p.column} ${p.rule} ${p.message}`);

const root = mkdtempSync(join(tmpdir(), 'tidemark-engine-'));
after(() => rmSync(root, { recursive: true, force: true }));
// A folder of rule files, as src/rules/ will be.
function rulesDir(name, files) {
  const dir = join(root, name);
  mkdirSync(dir);
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }');
  for (const [file, source] of Object.entries(files)) writeFileSync(join(dir, file), source);
  return dir;
}
const ruleSource = (id) => `export default { id: '${id}', description: 'stand-in', check: () => [] };`;

test('problems are sorted by line, then column, then rule id', () => {
  const problems = runRules([], OPTIONS, [
    rule('b', [{ line: 2, column: 1, message: 'b1' }, { line: 1, column: 5, message: 'b2' }]),
    rule('a', [{ line: 2, column: 1, message: 'a1' }, { line: 1, column: 9, message: 'a2' }]),
  ]);
  assert.deepEqual(shown(problems), ['1:5 b b2', '1:9 a a2', '2:1 a a1', '2:1 b b1']);
});

test('each rule gets the document and the options, and a rule turned off does not run', () => {
  const echo = { id: 'echo', description: 'stand-in', check: (doc, options) => [{ line: doc.length, column: options.lineLength, message: 'seen' }] };
  const off = rule('off', [{ line: 1, column: 1, message: 'should not appear' }]);
  const problems = runRules([{}, {}], { ...OPTIONS, rules: { off: false } }, [echo, off]);
  assert.deepEqual(shown(problems), ['2:80 echo seen']);
});

test('no rules means no problems', () => {
  assert.deepEqual(runRules([], OPTIONS, []), []);
});

// A stand-in fixable rule that edits each line's content.
const fixer = (id, edit) => ({ id, description: 'stand-in', check: () => [], fix: (doc) => doc.map((line) => ({ ...line, content: edit(line.content) })) });

test('fixText runs each fixable rule in turn on what the one before it left, keeping line endings', () => {
  const hash = fixer('hash', (content) => `# ${content}`);
  const upper = fixer('upper', (content) => content.toUpperCase());
  assert.equal(fixText('a\r\nb', OPTIONS, [hash, upper]), '# A\r\n# B');
});

test('each fix gets a freshly parsed document, so it sees what earlier fixes made', () => {
  const kinds = [];
  const record = { id: 'record', description: 'stand-in', check: () => [], fix: (doc) => { kinds.push(...doc.map((line) => line.kind)); return doc; } };
  fixText('a\nb\n', OPTIONS, [fixer('hash', (content) => `# ${content}`), record]);
  assert.deepEqual(kinds, ['heading', 'heading']);
});

test('fixText skips rules without a fix and rules turned off', () => {
  const off = fixer('off', () => 'should not appear');
  assert.equal(fixText('a\n', { ...OPTIONS, rules: { off: false } }, [rule('plain', []), off]), 'a\n');
});

// macOS lists a folder's files in name order anyway; Linux, where CI runs, usually doesn't,
// so ten names make an unsorted load show up there.
test('rule files load in file name order, and other files are ignored', async () => {
  const ids = ['zeta', 'alpha', 'mike', 'bravo', 'yankee', 'charlie', 'xray', 'delta', 'whiskey', 'echo'];
  const dir = rulesDir('ordered', { ...Object.fromEntries(ids.map((id) => [`${id}.js`, ruleSource(id)])), 'notes.md': '# not a rule' });
  assert.deepEqual((await loadRules(dir)).map((r) => r.id), ids.toSorted());
});

test('a rule file without a check function is an error naming the file', async () => {
  const dir = rulesDir('no-check', { 'broken.js': "export default { id: 'broken', description: 'stand-in' };" });
  await assert.rejects(loadRules(dir), /broken\.js/);
});

test('two rules with the same id are an error', async () => {
  const dir = rulesDir('duplicate', { 'one.js': ruleSource('same'), 'two.js': ruleSource('same') });
  await assert.rejects(loadRules(dir), /two\.js.*"same"/);
});

test('the heading rules load from src/rules/, so they run when no rule is picked', async () => {
  const ids = (await loadRules(fileURLToPath(new URL('../src/rules', import.meta.url)))).map((r) => r.id);
  assert.ok(ids.includes('heading-increment'), ids.join(', '));
  assert.ok(ids.includes('first-heading-h1'), ids.join(', '));
});

test('a missing rules folder means no rules', async () => {
  assert.deepEqual(await loadRules(join(root, 'nowhere')), []);
});
