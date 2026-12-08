// Formats lint results for standard output. results is [{ file, problems }] in
// the order to print, already sorted by the caller.
export function formatText(results) {
  return results
    .flatMap(({ file, problems }) => problems.map((p) => `${file}:${p.line}:${p.column} ${p.rule} ${p.message}\n`))
    .join('');
}
