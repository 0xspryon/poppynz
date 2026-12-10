import { Effect, Exit, Option, Redacted } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFormsSheet } from './forms-sheet';

const row = {
  sheet: 'Daycare waitlist',
  values: [
    ['Name', 'Ana'],
    ['Phone', null]
  ] as const
};

const configured = makeFormsSheet({
  url: Option.some('https://script.google.test/exec'),
  secret: Option.some(Redacted.make('s3cret'))
});

afterEach(() => vi.unstubAllGlobals());

describe('makeFormsSheet', () => {
  it('skips quietly when no Sheet is configured', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const sheet = makeFormsSheet({ url: Option.none(), secret: Option.none() });
    expect(Exit.isSuccess(await Effect.runPromiseExit(sheet.append(row)))).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('posts the secret, the tab, the columns and the values', async () => {
    const fetchSpy = vi.fn(async () => new Response('{"ok":true}'));
    vi.stubGlobal('fetch', fetchSpy);
    expect(Exit.isSuccess(await Effect.runPromiseExit(configured.append(row)))).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://script.google.test/exec');
    expect(JSON.parse(String(init.body))).toEqual({
      secret: 's3cret',
      sheet: 'Daycare waitlist',
      columns: ['Name', 'Phone'],
      values: ['Ana', '']
    });
  });

  it('fails when the script refuses the row', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":false,"error":"bad secret"}')));
    const exit = await Effect.runPromiseExit(configured.append(row));
    expect(Exit.isFailure(exit)).toBe(true);
  });
});
