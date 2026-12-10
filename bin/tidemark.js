// The command line: node bin/tidemark.js [options] <path-or-glob>...
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULTS, UsageError } from '../src/config.js';
import { fixText, loadRules, runRules } from '../src/engine.js';
import { findFiles } from '../src/files.js';
import { parseDocument } from '../src/parse.js';
import { formatText } from '../src/report.js';

const USAGE = 'usage: tidemark [options] <path-or-glob>...';

// Lints the files, first fixing them in place with --fix, and returns the exit
// status: 0 clean, 1 problems found, 2 a file could not be read or written.
async function main(args) {
  let paths, fix;
  try {
    const parsed = parseArgs({ args, allowPositionals: true, options: { fix: { type: 'boolean' } } });
    paths = parsed.positionals;
    fix = parsed.values.fix ?? false;
  } catch (error) {
    throw new UsageError(error.message);
  }
  if (paths.length === 0) throw new UsageError(USAGE);
  const rules = await loadRules(fileURLToPath(new URL('../src/rules', import.meta.url)));
  const results = [];
  let failed = false;
  const report = (message) => {
    process.stderr.write(`tidemark: ${message}\n`);
    failed = true;
  };
  for (const file of await findFiles(paths)) {
    let raw;
    try {
      raw = readFileSync(file);
    } catch (error) {
      report(error.message);
      continue;
    }
    let text = raw.toString('utf8');
    const fixed = fix ? fixText(text, DEFAULTS, rules) : text;
    // Written only when a fix changed something, so a clean file keeps its bytes and its timestamp.
    if (fixed !== text) {
      // Bytes that aren't UTF-8 decode to U+FFFD, and writing that back would change bytes no rule touched.
      if (!Buffer.from(text).equals(raw)) {
        report(`${file} is not valid UTF-8, so --fix left it alone`);
      } else {
        try {
          writeFileSync(file, fixed);
          text = fixed;
        } catch (error) {
          report(error.message);
        }
      }
    }
    results.push({ file, problems: runRules(parseDocument(text), DEFAULTS, rules) });
  }
  process.stdout.write(formatText(results));
  if (failed) return 2;
  return results.some((result) => result.problems.length > 0) ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  // A usage error is the caller's to fix, so the message is enough; anything else is a bug.
  process.stderr.write(error instanceof UsageError ? `tidemark: ${error.message}\n` : `${error.stack}\n`);
  process.exitCode = 2;
}
