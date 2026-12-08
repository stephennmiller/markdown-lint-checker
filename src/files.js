// Turns the paths and globs given on the command line into the sorted list of
// files to lint, relative to cwd as they were written.
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { glob } from 'node:fs/promises';
import { join, normalize, resolve } from 'node:path';
import { UsageError } from './config.js';

const cannotRead = (path, error) => new UsageError(`cannot read ${path} (${error.code})`);

// undefined when nothing is there, so the argument is tried as a glob.
function statOf(cwd, path) {
  try {
    return statSync(resolve(cwd, path));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
    throw cannotRead(path, error);
  }
}

// Every *.md file under dir, skipping hidden files and folders such as .github.
// Walked by hand because fs.glob silently skips a folder it can't read.
function markdownUnder(cwd, dir) {
  let entries;
  try {
    entries = readdirSync(resolve(cwd, dir), { withFileTypes: true });
  } catch (error) {
    throw cannotRead(dir, error);
  }
  return entries.flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? markdownUnder(cwd, path) : entry.name.endsWith('.md') ? [path] : [];
  });
}

export async function findFiles(patterns, cwd = process.cwd()) {
  // Keyed by real path, so a file named twice, or through a symlink, is linted once, as first named.
  const files = new Map();
  for (const pattern of patterns) {
    const info = statOf(cwd, pattern);
    // A path that exists is taken as written, so [ or * in its name is not read as a glob.
    // shortcut: a glob skips folders it can't read without a word, unlike a directory; walk globs by hand if that bites.
    const found = info?.isFile()
      ? [normalize(pattern)]
      : info?.isDirectory()
        ? markdownUnder(cwd, pattern)
        : await Array.fromAsync(glob(pattern, { cwd }));
    const matched = found.filter((file) => statOf(cwd, file)?.isFile()).sort();
    if (matched.length === 0) throw new UsageError(`no files match ${pattern}`);
    for (const file of matched) {
      const real = realpathSync(resolve(cwd, file));
      if (!files.has(real)) files.set(real, file);
    }
  }
  return [...files.values()].sort();
}
