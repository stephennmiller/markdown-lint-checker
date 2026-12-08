// The command line: node bin/tidemark.js [options] <path-or-glob>...
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULTS, UsageError } from '../src/config.js';
import { loadRules, runRules } from '../src/engine.js';
import { findFiles } from '../src/files.js';
import { parseDocument } from '../src/parse.js';
import { formatText } from '../src/report.js';

const USAGE = 'usage: tidemark [options] <path-or-glob>...';

// Lints the files and returns the exit status: 0 clean, 1 problems found, 2 a file could not be read.
async function main(args) {
  let paths;
  try {
    paths = parseArgs({ args, allowPositionals: true, options: {} }).positionals;
  } catch (error) {
    throw new UsageError(error.message);
  }
  if (paths.length === 0) throw new UsageError(USAGE);
  const rules = await loadRules(fileURLToPath(new URL('../src/rules', import.meta.url)));
  const results = [];
  let unreadable = false;
  for (const file of await findFiles(paths)) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch (error) {
      process.stderr.write(`tidemark: ${error.message}\n`);
      unreadable = true;
      continue;
    }
    results.push({ file, problems: runRules(parseDocument(text), DEFAULTS, rules) });
  }
  process.stdout.write(formatText(results));
  if (unreadable) return 2;
  return results.some((result) => result.problems.length > 0) ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  // A usage error is the caller's to fix, so the message is enough; anything else is a bug.
  process.stderr.write(error instanceof UsageError ? `tidemark: ${error.message}\n` : `${error.stack}\n`);
  process.exitCode = 2;
}
