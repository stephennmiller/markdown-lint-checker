// Loads the lint rules and runs them over a parsed document. Each file in the
// rules folder exports one rule as its default:
//   { id, description, check(doc, options), fix?(doc, options) }
// where doc is what parseDocument returns and check returns problems as
// { line, column, message }, both counted from 1. A fixable rule's fix returns
// the document's lines with its fixes made, each still carrying its ending.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDocument } from './parse.js';

// Every rule in dir, in file name order. Each rule is its own file, so rules
// can be added in parallel branches without touching a shared list.
export async function loadRules(dir) {
  let names;
  try {
    names = readdirSync(dir).filter((name) => name.endsWith('.js')).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const rules = [];
  for (const name of names) {
    const rule = (await import(pathToFileURL(join(dir, name)))).default;
    if (typeof rule?.id !== 'string' || typeof rule.description !== 'string' || typeof rule.check !== 'function') {
      throw new Error(`${name}: a rule must export default { id, description, check(doc, options) }`);
    }
    if (rules.some((other) => other.id === rule.id)) throw new Error(`${name}: another rule already has the id "${rule.id}"`);
    rules.push(rule);
  }
  return rules;
}

// Code-unit order, so the output is the same whatever the machine's locale.
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const enabled = (rules, options) => rules.filter((rule) => options.rules[rule.id] !== false);

// Problems from every rule not turned off in options.rules, by line, then column, then rule id.
export function runRules(doc, options, rules) {
  return enabled(rules, options)
    .flatMap((rule) => rule.check(doc, options).map((problem) => ({ ...problem, rule: rule.id })))
    .sort((a, b) => a.line - b.line || a.column - b.column || compare(a.rule, b.rule));
}

// The text after every enabled fixable rule has had its turn, in rule order.
// Each fix gets the text parsed afresh, so it sees what the fixes before it did,
// and the lines it returns are joined back with their own endings.
export function fixText(text, options, rules) {
  for (const rule of enabled(rules, options)) {
    if (rule.fix) text = rule.fix(parseDocument(text), options).map((line) => line.content + line.ending).join('');
  }
  return text;
}
