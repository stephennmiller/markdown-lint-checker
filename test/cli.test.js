import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/tidemark.js', import.meta.url));
const cli = fileURLToPath(new URL('./fixtures/cli', import.meta.url));
const run = (args, cwd = cli, bin = BIN) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' });
  return { status, stdout, stderr };
};

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tidemark-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const HEADING_RULE = `export default { id: 'every-heading', description: 'stand-in',
  check: (doc) => doc.flatMap((line, i) => (line.kind === 'heading' ? [{ line: i + 1, column: 1, message: 'a heading' }] : [])) };`;
// A copy of the CLI whose only rule is the given source, to see problems end to end.
function cliWithRule(t, source = HEADING_RULE) {
  const dir = tempDir(t);
  for (const part of ['bin', 'src', 'package.json']) cpSync(new URL(`../${part}`, import.meta.url), join(dir, part), { recursive: true });
  rmSync(join(dir, 'src/rules'), { recursive: true, force: true });
  mkdirSync(join(dir, 'src/rules'));
  writeFileSync(join(dir, 'src/rules/stand-in.js'), source);
  return join(dir, 'bin/tidemark.js');
}

test('a clean run prints nothing and exits 0', () => {
  for (const args of [['*.md'], ['.'], ['a.md', 'nested/c.md']]) {
    assert.deepEqual(run(args), { status: 0, stdout: '', stderr: '' }, args.join(' '));
  }
});

test('problems print sorted by file, a directory brings in every .md file under it, and the run exits 1', (t) => {
  assert.deepEqual(run(['b.md', 'nested', 'a.md'], cli, cliWithRule(t)), {
    status: 1,
    stdout: 'a.md:1:1 every-heading a heading\nb.md:1:1 every-heading a heading\nnested/c.md:1:1 every-heading a heading\n',
    stderr: '',
  });
});

// These run the real rules in src/rules/, as a user would.
const headings = fileURLToPath(new URL('./fixtures/headings', import.meta.url));

test('# then ### reports heading-increment on the ### line and exits 1', () => {
  assert.deepEqual(run(['skipped-level.md'], headings), {
    status: 1,
    stdout: 'skipped-level.md:5:1 heading-increment Heading jumps from level 1 to level 3\n',
    stderr: '',
  });
});

test('a file whose first heading is ## reports first-heading-h1 and exits 1', () => {
  assert.deepEqual(run(['starts-at-h2.md'], headings), {
    status: 1,
    stdout: 'starts-at-h2.md:1:1 first-heading-h1 First heading is level 2, not level 1\n',
    stderr: '',
  });
});

test('headings that start at # and go down one level at a time report nothing', () => {
  assert.deepEqual(run(['in-order.md'], headings), { status: 0, stdout: '', stderr: '' });
});

test('a glob that matches no files exits 2 with a message on stderr', () => {
  assert.deepEqual(run(['a.md', 'nope/*.md']), { status: 2, stdout: '', stderr: 'tidemark: no files match nope/*.md\n' });
});

test('an unknown option exits 2 with a message on stderr', () => {
  const { status, stderr } = run(['--nope', 'a.md']);
  assert.equal(status, 2);
  assert.match(stderr, /^tidemark: Unknown option '--nope'/);
});

test('no paths at all exits 2 and shows the usage', () => {
  assert.deepEqual(run([]), { status: 2, stdout: '', stderr: 'tidemark: usage: tidemark [options] <path-or-glob>...\n' });
});

test('an unreadable file is reported on stderr, the others are still linted, and the run exits 2',
  { skip: process.getuid?.() === 0 && 'root can read any file' }, (t) => {
    const bin = cliWithRule(t);
    const dir = tempDir(t);
    writeFileSync(join(dir, 'ok.md'), '# Ok\n');
    writeFileSync(join(dir, 'locked.md'), '# Locked\n');
    chmodSync(join(dir, 'locked.md'), 0o000);
    const { status, stdout, stderr } = run(['.'], dir, bin);
    assert.equal(status, 2);
    assert.equal(stdout, 'ok.md:1:1 every-heading a heading\n');
    assert.match(stderr, /^tidemark: .*locked\.md/);
  });

test('a bug, such as a broken rule, exits 2 with the stack trace so it can be found', (t) => {
  const bin = cliWithRule(t, "export default { id: 'broken', description: 'stand-in', check: () => { throw new Error('rule bug'); } };");
  const { status, stdout, stderr } = run(['a.md'], cli, bin);
  assert.equal(status, 2);
  assert.equal(stdout, '');
  assert.match(stderr, /^Error: rule bug\n\s+at /);
});
