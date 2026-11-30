import { makeObjectStorageTest, ObjectStorageError } from '@repo/objs';
import { ConfigProvider, Effect, Either, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { ensureInitialAppState } from './startup';

type Call = [operation: string, bucket: string, origins?: ReadonlyArray<string>];

const run = (env: Record<string, string>, failOn?: string, omit: ReadonlyArray<string> = []) => {
  const calls: Array<Call> = [];
  const record = (operation: string) => (bucket: string, origins?: ReadonlyArray<string>) => {
    calls.push(origins ? [operation, bucket, origins] : [operation, bucket]);
    return operation === failOn
      ? Effect.fail(new ObjectStorageError({ operation: 'headBucket', bucket, cause: 'denied' }))
      : Effect.void;
  };
  const storage = makeObjectStorageTest({
    ensureBucketExists: record('ensureBucketExists'),
    ensurePublicReadBucket: record('ensurePublicReadBucket'),
    ensureBucketCors: record('ensureBucketCors'),
    checkBucketExists: record('checkBucketExists'),
    createPresignedPutUrl: () => Effect.die('unused'),
    createPresignedGetUrl: () => Effect.die('unused')
  });
  const config = Layer.setConfigProvider(
    ConfigProvider.fromMap(
      new Map(
        Object.entries({
          S3_ACCESS_KEY_ID: 'key',
          S3_SECRET_ACCESS_KEY: 'secret',
          OBJS_KYC_BUCKET: 'kyc',
          OBJS_PUBLIC_BUCKET: 'public',
          ...env
        }).filter(([name]) => !omit.includes(name))
      )
    )
  );
  const result = Effect.runSync(
    Effect.either(ensureInitialAppState.pipe(Effect.provide(Layer.merge(storage, config))))
  );
  return { calls, result };
};

describe('ensureInitialAppState', () => {
  it('creates the buckets and the public read policy by default (local rustfs)', () => {
    const { calls, result } = run({});
    expect(Either.isRight(result)).toBe(true);
    expect(calls).toEqual([
      ['ensureBucketExists', 'kyc'],
      ['ensurePublicReadBucket', 'public']
    ]);
  });

  it('also writes both buckets’ CORS rules when origins are configured', () => {
    const { calls } = run({
      S3_CORS_ALLOWED_ORIGINS: 'https://app.staging.poppynz.com/; http://localhost:5173'
    });
    const origins = ['https://app.staging.poppynz.com', 'http://localhost:5173'];
    expect(calls).toEqual([
      ['ensureBucketExists', 'kyc'],
      ['ensurePublicReadBucket', 'public'],
      ['ensureBucketCors', 'kyc', origins],
      ['ensureBucketCors', 'public', origins]
    ]);
  });

  it('only checks the buckets exist when they are provisioned outside the app (AWS)', () => {
    const { calls, result } = run({
      S3_MANAGE_BUCKETS: 'false',
      S3_CORS_ALLOWED_ORIGINS: 'https://app.staging.poppynz.com'
    });
    expect(Either.isRight(result)).toBe(true);
    expect(calls).toEqual([
      ['checkBucketExists', 'kyc'],
      ['checkBucketExists', 'public']
    ]);
  });

  it('fails startup when a bucket is missing or unreachable', () => {
    const { calls, result } = run({ S3_MANAGE_BUCKETS: 'false' }, 'checkBucketExists');
    expect(calls).toEqual([['checkBucketExists', 'kyc']]);
    expect(Either.isLeft(result) && result.left._tag).toBe('ObjectStorageError');
  });

  it('fails startup before touching storage when the S3 keys are missing', () => {
    const { calls, result } = run({}, undefined, ['S3_SECRET_ACCESS_KEY']);
    expect(calls).toEqual([]);
    expect(Either.isLeft(result)).toBe(true);
  });
});
