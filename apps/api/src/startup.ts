import { objectBucketsConfig, s3Config } from '@repo/env';
import { ObjectStorage } from '@repo/objs';
import { Effect } from 'effect';

// Database seeding is NOT done here — @repo/seeder owns it (the `seeds`
// compose service, tracked per-database like migrations).
export const ensureInitialAppState = Effect.gen(function* () {
  const objectStorage = yield* ObjectStorage;
  const { kycBucket, publicBucket } = yield* objectBucketsConfig;
  const { manageBuckets, corsAllowedOrigins } = yield* s3Config;

  // Buckets provisioned outside the app (AWS S3 on staging and production):
  // only fail fast when one is missing or the keys cannot reach it.
  if (!manageBuckets) {
    yield* objectStorage.checkBucketExists(kycBucket);
    yield* objectStorage.checkBucketExists(publicBucket);
    return;
  }

  yield* objectStorage.ensureBucketExists(kycBucket);
  yield* objectStorage.ensurePublicReadBucket(publicBucket);

  if (corsAllowedOrigins.length > 0) {
    yield* objectStorage.ensureBucketCors(kycBucket, corsAllowedOrigins);
    yield* objectStorage.ensureBucketCors(publicBucket, corsAllowedOrigins);
  }
});
