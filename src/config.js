// Settings for a lint run. For now only the defaults: every rule on, and lines
// up to 80 columns. Reading .tidemark.json or --config comes later.
export const DEFAULTS = { rules: {}, lineLength: 80 };

// A mistake in how tidemark was called: the CLI prints just the message and exits 2.
export class UsageError extends Error {}
