// Turns the paths and globs given on the command line into the sorted list of
// files to lint, relative to cwd as they were written.
import { statSync } from 'node:fs';
import { glob } from 'node:fs/promises';
import { join, normalize, resolve } from 'node:path';
import { UsageError } from './config.js';

function statOf(path) {
  try {
    return statSync(path);
  } catch {
    return undefined;
  }
}

export async function findFiles(patterns, cwd = process.cwd()) {
  const files = new Set();
  for (const pattern of patterns) {
    const info = statOf(resolve(cwd, pattern));
    // A path that exists is taken as written, so [ or * in its name is not read as a glob.
    // A directory means every *.md file under it; fs.glob skips hidden folders such as .github.
    const found = info?.isFile()
      ? [normalize(pattern)]
      : info?.isDirectory()
        ? (await Array.fromAsync(glob('**/*.md', { cwd: resolve(cwd, pattern) }))).map((file) => join(pattern, file))
        : await Array.fromAsync(glob(pattern, { cwd }));
    const matched = found.filter((file) => statOf(resolve(cwd, file))?.isFile());
    if (matched.length === 0) throw new UsageError(`no files match ${pattern}`);
    for (const file of matched) files.add(file);
  }
  // Code-unit order, so the output is the same whatever the machine's locale.
  return [...files].sort();
}
