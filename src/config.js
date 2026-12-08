// Settings for a lint run. For now only the defaults: every rule on, and lines
// up to 80 columns. Reading .tidemark.json or --config comes later.
export const DEFAULTS = { rules: {}, lineLength: 80 };

// A problem the caller has to fix, such as a bad argument or a folder it can't
// read: the CLI prints just the message and exits 2.
export class UsageError extends Error {}
