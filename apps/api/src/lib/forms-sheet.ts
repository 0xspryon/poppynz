import { Config, Context, Data, Effect, Layer, Option, Redacted } from 'effect';

/**
 * Copies public form sign-ups into a Google Sheet. The Sheet has a small Apps
 * Script web app attached (docs/daycare-waitlist-google-sheet.md) that appends
 * one row per post. The secret travels in the body because Apps Script can't
 * read request headers. With no FORMS_SHEET_URL set, rows are only logged.
 */
export class FormsSheetError extends Data.TaggedError('FormsSheetError')<{ cause: unknown }> {}

export type FormsSheetRow = {
  /** Which tab of the Sheet the row goes to, e.g. "Daycare waitlist". */
  sheet: string;
  /** Column name -> value, in column order. */
  values: ReadonlyArray<readonly [string, string | number | null]>;
};

export class FormsSheet extends Context.Tag('@api/FormsSheet')<
  FormsSheet,
  { append: (row: FormsSheetRow) => Effect.Effect<void, FormsSheetError> }
>() {}

export const formsSheetConfig = Config.all({
  url: Config.option(Config.string('FORMS_SHEET_URL')),
  secret: Config.option(Config.redacted('FORMS_SHEET_SECRET'))
});

export const makeFormsSheet = (config: {
  url: Option.Option<string>;
  secret: Option.Option<Redacted.Redacted<string>>;
}): Context.Tag.Service<FormsSheet> => ({
  append: (row) =>
    Option.match(Option.all([config.url, config.secret]), {
      onNone: () => Effect.log(`[forms-sheet] not configured, skipped a "${row.sheet}" row`),
      onSome: ([url, secret]) =>
        Effect.tryPromise({
          try: async () => {
            const response = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                secret: Redacted.value(secret),
                sheet: row.sheet,
                columns: row.values.map(([name]) => name),
                values: row.values.map(([, value]) => value ?? '')
              }),
              redirect: 'follow',
              signal: AbortSignal.timeout(10_000)
            });
            const body = await response.text();
            if (!response.ok || !body.includes('"ok":true')) {
              throw new Error(`Forms sheet responded ${response.status}: ${body.slice(0, 200)}`);
            }
          },
          catch: (cause) => new FormsSheetError({ cause })
        })
    })
});

export const FormsSheetLive = Layer.effect(FormsSheet, formsSheetConfig.pipe(Effect.map(makeFormsSheet)));

export const makeFormsSheetTest = (implementation: Partial<Context.Tag.Service<FormsSheet>>) =>
  Layer.succeed(FormsSheet, { append: () => Effect.void, ...implementation });
