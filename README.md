# Tidemark

A small Markdown linter, written from scratch in JavaScript. It checks a
handful of style rules, reports each problem with its file and line, and fixes
the ones it safely can.

> **Status: in development.** This README describes the planned v1 from the
> [PRD](markdown-lint-prd.md); none of it works yet. Progress is tracked on the
> [project board](https://github.com/users/stephennmiller/projects/5) and in
> the [Tidemark v1 milestone](../../milestone/1).

## Usage

```sh
node bin/tidemark.js "docs/**/*.md"
node bin/tidemark.js --fix docs/
```

A directory argument means every `*.md` file under it. Each problem prints as
one line, sorted by file, then line, then column:

```text
docs/guide.md:12:41 trailing-space Trailing whitespace
```

| Option            | What it does                                        |
| ----------------- | --------------------------------------------------- |
| `--fix`           | Fix what can be fixed, then report what remains     |
| `--format json`   | Print the problems as one JSON array                |
| `--rule <id>`     | Run only this rule; repeat it for more than one     |
| `--list-rules`    | List every rule and whether it can be fixed         |
| `--config <file>` | Read settings from this file, not `.tidemark.json`  |

Exit status is `0` when no problems remain, `1` when some do, and `2` for a
usage error such as an unknown option, an unknown rule, a bad config file or
no matching files.

## Rules

| Rule                | Fixable | Checks that                                  |
| ------------------- | ------- | -------------------------------------------- |
| `heading-increment` |         | headings go down one level at a time         |
| `first-heading-h1`  |         | the first heading is level 1                 |
| `trailing-space`    | yes     | no line ends in spaces or tabs               |
| `line-length`       |         | no line is longer than `lineLength` (80)     |
| `list-marker`       | yes     | every bullet uses the same marker            |
| `fence-language`    |         | every code fence names its language          |
| `blank-lines`       | yes     | there are no double blank lines, and the     |
|                     |         | file ends with exactly one newline           |

Headings, code and lines whose only long word is a URL are exempt from
`line-length`.

## Configuration

Every rule is on by default. A `.tidemark.json` in the current directory
overrides the defaults:

```json
{ "rules": { "line-length": false }, "lineLength": 100 }
```

## Development

Tidemark needs Node.js 22 and has no runtime dependencies.

```sh
npm test
```

`main` is protected: every change goes through a pull request with one
approving review.

The code is split into four layers, each depending only on the ones before it:

- `src/parse.js` reads a file into lines, each tagged with its kind.
- `src/engine.js` runs the enabled rules and sorts their problems.
- `src/rules/` holds one file per rule.
- `src/config.js`, `src/report.js` and `bin/tidemark.js` load settings, format
  the output and run the CLI.

## Planning

The work is planned with [taskgraph](https://www.npmjs.com/package/taskgraph-ai)
(`npm install -g taskgraph-ai`). Tasks live in `.taskgraph/tasks/tasks.json`,
and each task is a GitHub issue.

After cloning, run this once so Git merges `tasks.json` task by task. Without
it, two branches that both change tasks conflict line by line:

```sh
taskgraph init --merge-driver
```

Day to day:

```sh
taskgraph github pull --yes             # first: record issues closed on GitHub
taskgraph next                          # what to work on now
taskgraph set-status 3 in-progress      # update a task
taskgraph github push --include-details # sync the issues and the board
```

- Start each task's branch with `taskgraph github pull --yes`, and pull before
  every push. A merged pull request closes its issue through `Closes #N`; pull
  then marks that task done, and the change goes in with your next commit. A
  push before the pull would move the closed issue's board card back.
- Don't set a task to `done` yourself: pushing `done` closes its issue while the
  pull request is still open. Set it to `review` when you open the pull request
  and let the merge close it.
- Push once more right after opening a pull request. The board's "Pull request
  linked to issue" workflow moves the issue back to In progress.
- Add new tasks on one branch at a time. Two branches that both add tasks give
  them the same numbers.
- Change task titles, descriptions, assignees and priorities with taskgraph,
  not on GitHub: a push overwrites them.
- Always push with `--include-details`. Without it the issues lose their
  implementation notes.
- Keep the `taskgraph:*` labels on the issues. taskgraph uses them to find and
  sync its issues.

## License

[MIT](LICENSE)
