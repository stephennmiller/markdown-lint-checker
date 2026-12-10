import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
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

// Each fixture has a .fixed.md twin holding the exact bytes --fix should write.
// --fix runs on copies in a temp folder, so the fixtures stay as they are.
const fixable = fileURLToPath(new URL('./fixtures/fix', import.meta.url));
function copyOf(t, name) {
  const dir = tempDir(t);
  copyFileSync(join(fixable, name), join(dir, name));
  return dir;
}

test('a line ending in spaces or a tab reports trailing-space at the first trailing character', () => {
  assert.deepEqual(run(['trailing-space.md'], fixable), {
    status: 1,
    stdout: 'trailing-space.md:3:34 trailing-space Line ends in spaces or tabs\n'
      + 'trailing-space.md:4:34 trailing-space Line ends in spaces or tabs\n',
    stderr: '',
  });
});

test('three blank lines in a row and a file ending in two newlines each report blank-lines', () => {
  assert.deepEqual(run(['blank-lines.md'], fixable), {
    status: 1,
    stdout: 'blank-lines.md:5:1 blank-lines 3 blank lines in a row\nblank-lines.md:8:1 blank-lines File ends with 1 blank line\n',
    stderr: '',
  });
});

test('a file with \\r\\n endings is linted like one with \\n endings', () => {
  assert.deepEqual(run(['crlf.md'], fixable), {
    status: 1,
    stdout: 'crlf.md:1:23 trailing-space Line ends in spaces or tabs\n'
      + 'crlf.md:3:1 blank-lines 2 blank lines in a row\n'
      + 'crlf.md:4:6 trailing-space Line ends in spaces or tabs\n'
      + 'crlf.md:5:1 blank-lines File ends with 1 blank line\n',
    stderr: '',
  });
});

for (const name of ['trailing-space.md', 'blank-lines.md', 'crlf.md', 'list-marker.md']) {
  test(`--fix rewrites ${name} to exactly its .fixed.md twin, prints nothing and exits 0`, (t) => {
    const dir = copyOf(t, name);
    assert.deepEqual(run(['--fix', name], dir), { status: 0, stdout: '', stderr: '' });
    assert.deepEqual(readFileSync(join(dir, name)), readFileSync(join(fixable, name.replace('.md', '.fixed.md'))));
  });
}

test('running --fix a second time changes nothing and does not write the file', (t) => {
  const dir = copyOf(t, 'crlf.md');
  const file = join(dir, 'crlf.md');
  run(['--fix', 'crlf.md'], dir);
  const once = readFileSync(file);
  const long = new Date('2001-01-01T00:00:00Z');
  utimesSync(file, long, long);
  assert.deepEqual(run(['--fix', 'crlf.md'], dir), { status: 0, stdout: '', stderr: '' });
  assert.deepEqual(readFileSync(file), once);
  assert.equal(statSync(file).mtimeMs, long.getTime());
});

test('a list using - then * reports list-marker on each item that is not -, at its marker', () => {
  assert.deepEqual(run(['list-marker.md'], fixable), {
    status: 1,
    stdout: 'list-marker.md:4:1 list-marker List marker is *, not -\n'
      + 'list-marker.md:7:3 list-marker List marker is *, not -\n'
      + 'list-marker.md:8:3 list-marker List marker is +, not -\n',
    stderr: '',
  });
});

// fence-language.md has a ## line in a fence before its # heading and a ###
// line in a fence after it: read as headings, they would set off
// first-heading-h1 and heading-increment.
test('fences with no info string report fence-language, and # lines inside them are not headings to any rule', () => {
  const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));
  assert.deepEqual(run(['fence-language.md'], fixtures), {
    status: 1,
    stdout: 'fence-language.md:1:1 fence-language Code fence has no language\n'
      + 'fence-language.md:9:1 fence-language Code fence has no language\n'
      + 'fence-language.md:19:1 fence-language Code fence has no language\n',
    stderr: '',
  });
});

test('--fix reports what is left from every rule, at its line in the fixed file, and exits 1', (t) => {
  // The real fixable rules alongside a stand-in rule that --fix can't fix.
  const bin = cliWithRule(t);
  cpSync(new URL('../src/rules', import.meta.url), join(bin, '../../src/rules'), { recursive: true });
  const dir = tempDir(t);
  writeFileSync(join(dir, 'doc.md'), '# One  \n\n\n\n# Two\n');
  assert.deepEqual(run(['--fix', 'doc.md'], dir, bin), {
    status: 1,
    stdout: 'doc.md:1:1 every-heading a heading\ndoc.md:3:1 every-heading a heading\n',
    stderr: '',
  });
  assert.equal(readFileSync(join(dir, 'doc.md'), 'utf8'), '# One\n\n# Two\n');
});

test('a file --fix cannot write is reported on stderr, its problems are still shown, and the run exits 2',
  { skip: process.getuid?.() === 0 && 'root can write any file' }, (t) => {
    const dir = copyOf(t, 'trailing-space.md');
    const file = join(dir, 'trailing-space.md');
    chmodSync(file, 0o444);
    const { status, stdout, stderr } = run(['--fix', 'trailing-space.md'], dir);
    assert.equal(status, 2);
    assert.match(stdout, /^trailing-space\.md:3:34 trailing-space /);
    assert.match(stderr, /^tidemark: .*trailing-space\.md/);
    assert.deepEqual(readFileSync(file), readFileSync(join(fixable, 'trailing-space.md')));
  });

// latin1.md is '# Café ' saved as Latin-1, so é is the byte 0xE9, which is not UTF-8.
test('--fix leaves a file that is not valid UTF-8 alone, says so on stderr, still shows its problems and exits 2', (t) => {
  const dir = copyOf(t, 'latin1.md');
  assert.deepEqual(run(['--fix', 'latin1.md'], dir), {
    status: 2,
    stdout: 'latin1.md:1:7 trailing-space Line ends in spaces or tabs\n',
    stderr: 'tidemark: latin1.md is not valid UTF-8, so --fix left it alone\n',
  });
  assert.deepEqual(readFileSync(join(dir, 'latin1.md')), readFileSync(join(fixable, 'latin1.md')));
});

test('without --fix, a file that is not valid UTF-8 is linted as usual', () => {
  assert.deepEqual(run(['latin1.md'], fixable), {
    status: 1,
    stdout: 'latin1.md:1:7 trailing-space Line ends in spaces or tabs\n',
    stderr: '',
  });
});
