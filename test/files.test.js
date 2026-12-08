import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UsageError } from '../src/config.js';
import { findFiles } from '../src/files.js';

const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));
const cli = join(fixtures, 'cli');

test('a directory means every .md file under it, skipping hidden folders', async () => {
  assert.deepEqual(await findFiles(['.'], cli), ['a.md', 'b.md', 'nested/c.md']);
  assert.deepEqual(await findFiles(['cli/'], fixtures), ['cli/a.md', 'cli/b.md', 'cli/nested/c.md']);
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
});
