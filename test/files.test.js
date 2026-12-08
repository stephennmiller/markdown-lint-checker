import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UsageError } from '../src/config.js';
import { findFiles } from '../src/files.js';

const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));
const cli = join(fixtures, 'cli');

test('a directory means every .md file under it, skipping hidden files and folders', async () => {
  assert.deepEqual(await findFiles(['.'], cli), ['a.md', 'b.md', 'nested/c.md']);
  assert.deepEqual(await findFiles(['cli/'], fixtures), ['cli/a.md', 'cli/b.md', 'cli/nested/c.md']);
  assert.deepEqual(await findFiles(['.draft.md'], cli), ['.draft.md'], 'a hidden file named directly is linted');
});

test('the same file named two ways, or through a symlink, is linted once, as first named', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tidemark-files-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'a.md'), '# A\n');
  symlinkSync('a.md', join(dir, 'link.md'));
  assert.deepEqual(await findFiles(['a.md', join(dir, 'a.md')], dir), ['a.md']);
  assert.deepEqual(await findFiles(['.'], dir), ['a.md']);
});

test('a folder or file that cannot be read is an error saying so, not "no files match"',
  { skip: process.getuid?.() === 0 && 'root can read any folder' }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'tidemark-files-'));
    mkdirSync(join(dir, 'shut'));
    writeFileSync(join(dir, 'shut', 'x.md'), '# X\n');
    mkdirSync(join(dir, 'top', 'sub'), { recursive: true });
    writeFileSync(join(dir, 'top', 'a.md'), '# A\n');
    chmodSync(join(dir, 'shut'), 0o000);
    chmodSync(join(dir, 'top', 'sub'), 0o000);
    t.after(() => {
      chmodSync(join(dir, 'shut'), 0o755);
      chmodSync(join(dir, 'top', 'sub'), 0o755);
      rmSync(dir, { recursive: true, force: true });
    });
    const cannotRead = (path) => (error) => error instanceof UsageError && error.message.startsWith(`cannot read ${path} `);
    await assert.rejects(findFiles(['shut'], dir), cannotRead('shut'));
    await assert.rejects(findFiles(['shut/x.md'], dir), cannotRead('shut/x.md'));
    await assert.rejects(findFiles(['top'], dir), cannotRead('top/sub'));
  });

test('a glob matches files and skips the folders it matches', async () => {
  assert.deepEqual(await findFiles(['*.md'], cli), ['a.md', 'b.md']);
  assert.deepEqual(await findFiles(['*'], cli), ['a.md', 'b.md', 'notes.txt']);
});

test('a file named on the command line is linted whatever its extension', async () => {
  assert.deepEqual(await findFiles(['notes.txt'], cli), ['notes.txt']);
});

test('files come back sorted and once each, whatever order the arguments come in', async () => {
  assert.deepEqual(await findFiles(['b.md', '*.md', './a.md'], cli), ['a.md', 'b.md']);
});

test('a path that exists is taken literally, even with glob characters in its name', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tidemark-files-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, '[v1]'));
  writeFileSync(join(dir, '[v1]', 'x.md'), '# X\n');
  writeFileSync(join(dir, '[draft].md'), '# Draft\n');
  assert.deepEqual(await findFiles(['[draft].md', '[v1]'], dir), ['[draft].md', '[v1]/x.md']);
});

test('an argument that matches no files is a usage error naming it', async () => {
  await assert.rejects(
    findFiles(['a.md', 'nope/*.md'], cli),
    (error) => error instanceof UsageError && error.message.includes('nope/*.md'),
  );
  await assert.rejects(findFiles(['a.md/x.md'], cli), { message: 'no files match a.md/x.md' }, 'a path through a file');
});
