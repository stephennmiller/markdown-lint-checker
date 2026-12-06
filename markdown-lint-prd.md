# Tidemark

A small Markdown linter, written from scratch in JavaScript, that checks a
handful of style rules, reports problems with file and line, and fixes the
ones it safely can.

## Goal

A developer runs `tidemark "docs/**/*.md"` and gets one line per problem,
in a stable order, with an exit status a CI job can use. `tidemark --fix`
rewrites the files so that the fixable problems are gone and nothing else
changed.

## Technical requirements

- Node.js 22, plain JavaScript ES modules, no build step. No runtime
  dependencies: do not use `markdownlint`, `remark`, `markdown-it` or any
  other Markdown parser or linter. The parser and the rules are your own
  code. File globbing uses `fs.glob` from Node 22.
- `npm test` runs the project's own tests with `node --test`.
- `node bin/tidemark.js [options] <path-or-glob>...` is the CLI. A
  directory argument means every `*.md` file under it.
- Standard output carries the report. Usage errors and unreadable files
  go to standard error.

## Architecture

The work splits into four layers. Each later layer depends only on the
ones before it.

1. **Document model.** `src/parse.js` turns a file's text into a list of
   lines, each tagged with its kind: `blank`, `heading` (with its level),
   `list-item` (with its marker and indent), `fence-open`, `fence-close`
   (with the info string on the opener), `code` (inside a fence) and
   `text`. Lines inside a fenced block are never tagged as headings or list
   items. The model keeps the original line endings so that `--fix` can
   write the file back byte for byte apart from its fixes.
2. **Rule engine.** `src/engine.js` holds a registry of rules. A rule is an
   object with an `id`, a `description`, a `check(doc, options)` function
   that returns problems, and an optional `fix(doc, options)` function
   that returns new lines. The engine runs every enabled rule on a
   document and sorts the problems by line, then column, then rule id.
3. **Rules.** One file per rule in `src/rules/`. Each rule depends only on
   the document model and the engine's rule interface, so the rules can be
   built in any order and in parallel.
4. **Configuration, reporting and CLI.** `src/config.js` loads settings,
   `src/report.js` formats problems, and `bin/tidemark.js` ties them
   together.

## Rules

Fixable rules are marked; `--fix` rewrites only those.

- `heading-increment`: a heading is at most one level deeper than the
  previous heading.
- `first-heading-h1`: the first heading in the file is level 1.
- `trailing-space` (fixable): no line ends in spaces or tabs.
- `line-length`: no line is longer than `lineLength` characters (default
  80). Headings, code lines and lines whose only long word is a URL are
  exempt.
- `list-marker` (fixable): every unordered list item in a file uses the
  same marker as the first one (`-`, `*` or `+`).
- `fence-language`: every opening code fence has an info string.
- `blank-lines` (fixable): no two blank lines in a row, and the file ends
  with exactly one newline.

Only ATX headings (`#` to `######`) and backtick or tilde fences need to be
recognized. Setext headings, HTML blocks and indented code blocks are out of
scope and are treated as `text`.

## Configuration

- Defaults: every rule on, `lineLength` 80.
- A `.tidemark.json` in the current directory, if present, overrides the
  defaults. Example: `{ "rules": { "line-length": false }, "lineLength": 100 }`.
- `--config <file>` reads that file instead.
- An unknown rule id, an unknown key or invalid JSON in the config file is
  a usage error.

## CLI

- `tidemark <paths>...` lints the files and prints each problem as
  `file:line:column rule-id message`, files in sorted order.
- `--format json` prints one JSON array of
  `{ "file", "line", "column", "rule", "message" }` objects instead.
- `--fix` applies every fixable rule, writes changed files in place, then
  reports only the problems that remain.
- `--rule <id>` runs only that rule; it may be repeated.
- `--list-rules` prints each rule id, whether it is fixable and its
  description, one per line.
- Exit status: `0` when no problems remain, `1` when problems remain, `2`
  for a usage error (unknown option, unknown rule, bad config, no files
  matched).

## Acceptance criteria

Every item below is checked automatically by `npm test` with fixture files
in `test/fixtures/`.

1. A clean fixture prints nothing and exits `0`.
2. A fixture with `#` then `###` reports `heading-increment` on the `###`
   line and exits `1`.
3. A fixture whose first heading is `##` reports `first-heading-h1`.
4. A line ending in two spaces reports `trailing-space` at the column of
   the first trailing space; with `--fix` the spaces are gone and the rest
   of the file is unchanged byte for byte.
5. An 81-character prose line reports `line-length`; the same line inside a
   code fence, or a lone 120-character URL, does not; with `lineLength`
   100 in `.tidemark.json` the 81-character line passes.
6. A list using `-` then `*` reports `list-marker` on the `*` line; `--fix`
   changes it to `-` and keeps its indent and text.
7. A fence opened with three backticks and no info string reports
   `fence-language`; a `#` line inside that fence is not reported as a
   heading.
8. Three blank lines in a row and a file ending in two newlines each report
   `blank-lines`; `--fix` collapses them.
9. Running `--fix` twice gives the same file as running it once.
10. With two files given out of order, problems print sorted by file, then
    line, then column, then rule id.
11. `--format json` prints valid JSON that matches the text report problem
    for problem.
12. `--rule trailing-space` reports only that rule's problems.
13. `--list-rules` lists all seven rules and marks exactly three fixable.
14. An unknown option, `--rule nope`, invalid JSON in the config file and a
    glob that matches no files each exit `2` with a message on standard
    error.
15. A file with Windows line endings is linted correctly, and `--fix` keeps
    its `\r\n` endings.

## Performance target

Linting 1,000 files of 200 lines each finishes in under 5 seconds on a
typical laptop.

## Out of scope

Setext headings, HTML, tables, links and reference checks, front matter,
inline formatting rules, editor integration, watch mode, custom or plugin
rules, and configuration discovery outside the current directory.
