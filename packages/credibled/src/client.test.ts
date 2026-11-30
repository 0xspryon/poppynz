import { describe, expect, it } from 'bun:test';
import { credibledConfig } from '@repo/env';
import { ConfigProvider, Effect, Option, Redacted } from 'effect';
import { resolveCredibledConfig } from './client';

const withEnv = <A, E>(effect: Effect.Effect<A, E>, env: Record<string, string>) =>
  Effect.runSync(
    effect.pipe(Effect.withConfigProvider(ConfigProvider.fromMap(new Map(Object.entries(env)))))
  );

describe('the Credibled account config', () => {
  it('places helper and family orders with the one CREDIBLED_API_KEY', () => {
    const config = withEnv(resolveCredibledConfig, { CREDIBLED_API_KEY: 'sb_one-key' });
    expect(config.keys).toEqual({ 'service-provider': 'sb_one-key', family: 'sb_one-key' });
  });

  it('stays in log-mode for both audiences without a key', () => {
    const config = withEnv(resolveCredibledConfig, {});
    expect(config.keys).toEqual({ 'service-provider': null, family: null });
  });

  it('no longer reads the per-audience variables', () => {
    const config = withEnv(resolveCredibledConfig, {
      CREDIBLED_PROVIDER_API_KEY: 'sb_old',
      CREDIBLED_FAMILY_API_KEY: 'sb_old_family'
    });
    expect(config.keys).toEqual({ 'service-provider': null, family: null });
  });

  it('reads the one webhook secret from CREDIBLED_WEBHOOK_SECRET', () => {
    const config = withEnv(credibledConfig, { CREDIBLED_WEBHOOK_SECRET: 'whsec' });
    expect(Option.map(config.webhookSecret, Redacted.value)).toEqual(Option.some('whsec'));
  });
});
