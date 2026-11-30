export { Diag, RULES, RuleId, Severity } from './diagnostics';
export { parse, Parsed } from './parse';
export { ProjectIndex } from './projectIndex';
export { lintParsed, LintOptions } from './rules';
export { setLocale, getLocale, Locale } from './i18n';

import { parse } from './parse';
import { ProjectIndex } from './projectIndex';
import { lintParsed, LintOptions } from './rules';

/** Parses `text`, updates `index` with its symbols and returns its diagnostics. */
export function lintText(text: string, file: string, index: ProjectIndex, opts: LintOptions = {}) {
  const parsed = parse(text);
  index.set(file, parsed.symbols);
  return lintParsed(parsed, file, index, opts);
}
