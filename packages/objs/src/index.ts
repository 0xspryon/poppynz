import {
  type BucketLocationConstraint,
  CreateBucketCommand,
  GetBucketPolicyCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3Config } from '@repo/env';
import { Context, Data, Effect, Either, Layer, Option } from 'effect';

export type ObjectStorageConfig = {
  // None on AWS: the SDK derives the endpoint from the region.
  endpoint: Option.Option<string>;
  // Where browsers reach presigned URLs; falls back to endpoint.
  publicEndpoint: Option.Option<string>;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  // None: path-style with a custom endpoint, virtual-hosted on AWS.
  forcePathStyle: Option.Option<boolean>;
};

export type PresignedPutInput = {
  bucket: string;
  key: string;
  contentType: string;
  expiresInSeconds: number;
};

export type PresignedPutResult = {
  uploadUrl: string;
  expiresAt: Date;
};

export type PresignedGetInput = {
  bucket: string;
  key: string;
  expiresInSeconds: number;
  // Forwarded as response-content-disposition so viewers render inline
  // instead of triggering a download.
  contentDisposition?: string;
};

export type PresignedGetResult = {
  url: string;
  expiresAt: Date;
};

export class ObjectStorageError extends Data.TaggedError('ObjectStorageError')<{
  operation:
    | 'headBucket'
    | 'createBucket'
    | 'getBucketPolicy'
    | 'putBucketPolicy'
    | 'putBucketCors'
    | 'presignPutObject'
    | 'presignGetObject';
  bucket: string;
  key?: string;
  cause: unknown;
}> {}

export type ObjectStorageFailure = ObjectStorageError;

export class ObjectStorage extends Context.Tag('@repo/objs/ObjectStorage')<
  ObjectStorage,
  {
    ensureBucketExists: (bucket: string) => Effect.Effect<void, ObjectStorageError>;
    ensurePublicReadBucket: (bucket: string) => Effect.Effect<void, ObjectStorageError>;
    // Lets the given browser origins PUT presigned uploads and GET objects.
    ensureBucketCors: (
      bucket: string,
      allowedOrigins: ReadonlyArray<string>
    ) => Effect.Effect<void, ObjectStorageError>;
    // Fails when the bucket is missing or unreachable; never creates it.
    checkBucketExists: (bucket: string) => Effect.Effect<void, ObjectStorageError>;
    createPresignedPutUrl: (
      input: PresignedPutInput
    ) => Effect.Effect<PresignedPutResult, ObjectStorageError>;
    createPresignedGetUrl: (
      input: PresignedGetInput
    ) => Effect.Effect<PresignedGetResult, ObjectStorageError>;
  }
>() {}

export const makeS3ClientConfig = (
  config: ObjectStorageConfig,
  endpoint: Option.Option<string>
): S3ClientConfig => ({
  ...Option.match(endpoint, { onNone: () => ({}), onSome: (value) => ({ endpoint: value }) }),
  region: config.region,
  forcePathStyle: Option.getOrElse(config.forcePathStyle, () => Option.isSome(endpoint)),
  // Since @aws-sdk/client-s3 3.729 every request carries a CRC32 checksum by
  // default. In a presigned PUT that is the checksum of an empty body, so S3
  // rejects the browser's real upload (BadDigest). Only send checksums for
  // the operations that require one.
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey
  }
});

// Outside us-east-1, S3 refuses a CreateBucket without the region as its
// location constraint (IllegalLocationConstraintException).
export const createBucketInput = (bucket: string, region: string) =>
  region === 'us-east-1'
    ? { Bucket: bucket }
    : {
        Bucket: bucket,
        CreateBucketConfiguration: {
          LocationConstraint: region as BucketLocationConstraint
        }
      };

// Browsers PUT uploads straight to presigned URLs with a Content-Type header,
// which needs a CORS preflight the bucket must answer.
export const bucketCorsRules = (allowedOrigins: ReadonlyArray<string>) => [
  {
    AllowedOrigins: [...allowedOrigins],
    AllowedMethods: ['GET', 'HEAD', 'PUT'],
    AllowedHeaders: ['*'],
    ExposeHeaders: ['ETag'],
    MaxAgeSeconds: 3600
  }
];

const isMissingBucketError = (cause: unknown) => {
  if (!cause || typeof cause !== 'object') {
    return false;
  }

  const error = cause as { name?: string; $metadata?: { httpStatusCode?: number } };

  return (
    error.name === 'NotFound' ||
    error.name === 'NoSuchBucket' ||
    error.$metadata?.httpStatusCode === 404
  );
};

const isAlreadyExistsError = (cause: unknown) => {
  if (!cause || typeof cause !== 'object') {
    return false;
  }

  const error = cause as { name?: string; $metadata?: { httpStatusCode?: number } };

  return (
    error.name === 'BucketAlreadyOwnedByYou' ||
    error.name === 'BucketAlreadyExists' ||
    error.$metadata?.httpStatusCode === 409
  );
};

const publicReadPolicy = (bucket: string) =>
  JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: '*',
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${bucket}/*`]
      }
    ]
  });

export const makeObjectStorage = (
  config: ObjectStorageConfig
): Context.Tag.Service<ObjectStorage> => {
  const internalClient = new S3Client(makeS3ClientConfig(config, config.endpoint));
  const publicClient = new S3Client(
    makeS3ClientConfig(
      config,
      Option.orElse(config.publicEndpoint, () => config.endpoint)
    )
  );

  const ensureBucketExists = (bucket: string) =>
    Effect.tryPromise({
      try: async () => {
        try {
          await internalClient.send(new HeadBucketCommand({ Bucket: bucket }));
          return;
        } catch (cause) {
          if (!isMissingBucketError(cause)) {
            throw new ObjectStorageError({ operation: 'headBucket', bucket, cause });
          }
        }

        try {
          await internalClient.send(
            new CreateBucketCommand(createBucketInput(bucket, config.region))
          );
        } catch (cause) {
          if (isAlreadyExistsError(cause)) {
            return;
          }

          throw new ObjectStorageError({ operation: 'createBucket', bucket, cause });
        }
      },
      catch: (cause) =>
        cause instanceof ObjectStorageError
          ? cause
          : new ObjectStorageError({ operation: 'createBucket', bucket, cause })
    });

  return {
    ensureBucketExists,
    checkBucketExists: (bucket) =>
      Effect.tryPromise({
        try: () => internalClient.send(new HeadBucketCommand({ Bucket: bucket })),
        catch: (cause) => new ObjectStorageError({ operation: 'headBucket', bucket, cause })
      }).pipe(Effect.asVoid),
    ensureBucketCors: (bucket, allowedOrigins) =>
      Effect.tryPromise({
        try: () =>
          internalClient.send(
            new PutBucketCorsCommand({
              Bucket: bucket,
              CORSConfiguration: { CORSRules: bucketCorsRules(allowedOrigins) }
            })
          ),
        catch: (cause) => new ObjectStorageError({ operation: 'putBucketCors', bucket, cause })
      }).pipe(Effect.asVoid),
    ensurePublicReadBucket: (bucket) =>
      Effect.gen(function* () {
        yield* ensureBucketExists(bucket);

        const desiredPolicy = publicReadPolicy(bucket);
        const currentPolicy = yield* Effect.tryPromise({
          try: () => internalClient.send(new GetBucketPolicyCommand({ Bucket: bucket })),
          catch: (cause) => new ObjectStorageError({ operation: 'getBucketPolicy', bucket, cause })
        }).pipe(Effect.either);

        if (Either.isRight(currentPolicy) && currentPolicy.right.Policy === desiredPolicy) {
          return;
        }

        yield* Effect.tryPromise({
          try: () =>
            internalClient.send(
              new PutBucketPolicyCommand({ Bucket: bucket, Policy: desiredPolicy })
            ),
          catch: (cause) => new ObjectStorageError({ operation: 'putBucketPolicy', bucket, cause })
        });
      }),
    createPresignedPutUrl: (input) =>
      Effect.tryPromise({
        try: async () => {
          const uploadUrl = await getSignedUrl(
            publicClient,
            new PutObjectCommand({
              Bucket: input.bucket,
              Key: input.key,
              ContentType: input.contentType
            }),
            { expiresIn: input.expiresInSeconds }
          );

          return {
            uploadUrl,
            expiresAt: new Date(Date.now() + input.expiresInSeconds * 1000)
          };
        },
        catch: (cause) =>
          new ObjectStorageError({
            operation: 'presignPutObject',
            bucket: input.bucket,
            key: input.key,
            cause
          })
      }),
    createPresignedGetUrl: (input) =>
      Effect.tryPromise({
        try: async () => {
          const url = await getSignedUrl(
            publicClient,
            new GetObjectCommand({
              Bucket: input.bucket,
              Key: input.key,
              ...(input.contentDisposition
                ? { ResponseContentDisposition: input.contentDisposition }
                : {})
            }),
            { expiresIn: input.expiresInSeconds }
          );

          return {
            url,
            expiresAt: new Date(Date.now() + input.expiresInSeconds * 1000)
          };
        },
        catch: (cause) =>
          new ObjectStorageError({
            operation: 'presignGetObject',
            bucket: input.bucket,
            key: input.key,
            cause
          })
      })
  };
};

export const ObjectStorageLive = Layer.effect(
  ObjectStorage,
  s3Config.pipe(Effect.map(makeObjectStorage))
);

export const makeObjectStorageTest = (implementation: Context.Tag.Service<ObjectStorage>) =>
  Layer.succeed(ObjectStorage, implementation);
