import { intlLocale, type MailLocale } from './locale';
import { button, escapeHtml, labelled, paragraph } from './templates';

/**
 * Mail copy kept as data (the files in ./copy), so wording can change without
 * touching code. A text is one of:
 *
 *   - a string with `{variables}`, e.g. "You've finished {done_count} of
 *     {total_count} steps."
 *   - singular/plural forms chosen by a number variable:
 *       { count: 'remaining', one: 'One step is left.', other: '{remaining} steps are left.' }
 *     with an optional `zero`, used when it is 0.
 *   - a form chosen by whether a variable has a value:
 *       { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' }
 *
 * In a body, a paragraph wrapped in square brackets, such as "[{button}]" or
 * "[Upload a new {doc_name}]", is the mail's button. A paragraph that uses a
 * variable with no value is left out ("It takes about {minutes} minutes."
 * while a step has no estimate).
 *
 * Which variables each text may use is listed in ./copy/variables.ts, and
 * copy.test.ts holds every copy file to it.
 */

export type PluralText = { count: string; zero?: string; one: string; other: string };
export type PresenceText = { if: string; then: string; else?: string };
export type CopyText = string | PluralText | PresenceText;

export type MailCopy = {
  subject: CopyText;
  preview: CopyText;
  body: ReadonlyArray<CopyText>;
};

export type CopyValues = Readonly<Record<string, string | number | null | undefined>>;

const placeholder = /\{([a-z_]+)\}/g;

const hasValue = (value: CopyValues[string]) =>
  value !== null && value !== undefined && value !== '';

/** Every form a text can take. */
export const formsOf = (text: CopyText): Array<string> => {
  if (typeof text === 'string') return [text];
  if ('count' in text)
    return [text.zero, text.one, text.other].filter((form) => form !== undefined);
  return [text.then, ...(text.else === undefined ? [] : [text.else])];
};

/** The variables a text uses, including the ones that choose its form. */
export const variablesOf = (text: CopyText): Array<string> => {
  const chooser = typeof text === 'string' ? [] : ['count' in text ? text.count : text.if];
  const used = formsOf(text).flatMap((form) => [...form.matchAll(placeholder)].map((m) => m[1]!));
  return [...new Set([...chooser, ...used])];
};

const choose = (text: CopyText, values: CopyValues, locale: MailLocale): string | null => {
  if (typeof text === 'string') return text;
  if ('if' in text) return hasValue(values[text.if]) ? text.then : (text.else ?? null);
  const count = Number(values[text.count]);
  if (!hasValue(values[text.count]) || Number.isNaN(count)) return null;
  if (count === 0 && text.zero !== undefined) return text.zero;
  return new Intl.PluralRules(intlLocale(locale)).select(count) === 'one' ? text.one : text.other;
};

/** The text with its variables filled in; null when one has no value. */
export const fill = (text: CopyText, values: CopyValues, locale: MailLocale): string | null => {
  const chosen = choose(text, values, locale);
  if (chosen === null) return null;
  let missing = false;
  const filled = chosen.replace(placeholder, (_, name: string) => {
    const value = values[name];
    if (!hasValue(value)) {
      missing = true;
      return '';
    }
    return String(value);
  });
  return missing ? null : filled;
};

/** For subjects, previews and step lines, which can't be left out. */
export const fillRequired = (text: CopyText, values: CopyValues, locale: MailLocale): string => {
  const filled = fill(text, values, locale);
  if (filled === null) {
    throw new Error(`Mail copy is missing a value: ${JSON.stringify(text)}`);
  }
  return filled;
};

const buttonLabel = /^\[(.+)\]$/s;

/** A paragraph that is the mail's button: its label, still to be filled. */
export const buttonOf = (paragraph: string) => buttonLabel.exec(paragraph.trim())?.[1] ?? null;

/** A body's paragraphs as HTML and as plain text; the button opens `link`. */
export const renderBody = (
  body: ReadonlyArray<CopyText>,
  values: CopyValues,
  locale: MailLocale,
  link: string
): { html: string; text: Array<string> } => {
  const html: Array<string> = [];
  const text: Array<string> = [];
  for (const entry of body) {
    const filled = fill(entry, values, locale);
    if (filled === null) continue;
    const label = buttonOf(filled);
    if (label !== null) {
      html.push(button(link, label));
      text.push(labelled[locale](label, link));
    } else {
      html.push(paragraph(escapeHtml(filled)));
      text.push(filled);
    }
  }
  return { html: html.join(''), text };
};
