import { describe, expect, it } from 'bun:test';
import { Effect, Option } from 'effect';
import {
  bucketCorsRules,
  createBucketInput,
  makeObjectStorage,
  makeS3ClientConfig,
  type ObjectStorageConfig
} from './index';

const aws: ObjectStorageConfig = {
  endpoint: Option.none(),
  publicEndpoint: Option.none(),
  accessKeyId: 'AKIA_TEST',
  secretAccessKey: 'secret',
  region: 'ca-central-1',
  forcePathStyle: Option.none()
};

const rustfs: ObjectStorageConfig = {
  ...aws,
  endpoint: Option.some('http://rustfs:9000'),
  publicEndpoint: Option.some('http://localhost:9000'),
  region: 'us-east-1'
};

describe('the S3 client config', () => {
  it('lets the SDK derive the AWS endpoint and uses virtual-hosted URLs', () => {
    const config = makeS3ClientConfig(aws, aws.endpoint);
    expect('endpoint' in config).toBe(false);
    expect(config.region).toBe('ca-central-1');
    expect(config.forcePathStyle).toBe(false);
  });

  it('uses path-style URLs with a custom endpoint', () => {
    const config = makeS3ClientConfig(rustfs, rustfs.endpoint);
    expect(config.endpoint).toBe('http://rustfs:9000');
    expect(config.forcePathStyle).toBe(true);
  });

  it('lets S3_FORCE_PATH_STYLE override the default', () => {
    expect(
      makeS3ClientConfig({ ...aws, forcePathStyle: Option.some(true) }, aws.endpoint).forcePathStyle
    ).toBe(true);
    expect(
      makeS3ClientConfig({ ...rustfs, forcePathStyle: Option.some(false) }, rustfs.endpoint)
        .forcePathStyle
    ).toBe(false);
  });

  it('only sends checksums when an operation requires one', () => {
    const config = makeS3ClientConfig(aws, aws.endpoint);
    expect(config.requestChecksumCalculation).toBe('WHEN_REQUIRED');
    expect(config.responseChecksumValidation).toBe('WHEN_REQUIRED');
  });
});

describe('presigned upload URLs', () => {
  const presign = (config: ObjectStorageConfig) =>
    Effect.runPromise(
      makeObjectStorage(config).createPresignedPutUrl({
        bucket: 'poppynz-kyc',
        key: 'users/u1/kyc/doc.pdf',
        contentType: 'application/pdf',
        expiresInSeconds: 60
      })
    ).then((result) => new URL(result.uploadUrl));

  it('carry no empty-body checksum, which S3 would reject on the real upload', async () => {
    const url = await presign(aws);
    const params = [...url.searchParams.keys()].map((key) => key.toLowerCase());
    expect(params.some((key) => key.startsWith('x-amz-checksum'))).toBe(false);
    expect(params).not.toContain('x-amz-sdk-checksum-algorithm');
  });

  it('point at the regional AWS host without a custom endpoint', async () => {
    const url = await presign(aws);
    expect(url.host).toBe('poppynz-kyc.s3.ca-central-1.amazonaws.com');
    expect(url.pathname).toBe('/users/u1/kyc/doc.pdf');
  });

  it('point at the public endpoint browsers can reach, path-style', async () => {
    const url = await presign(rustfs);
    expect(url.origin).toBe('http://localhost:9000');
    expect(url.pathname).toBe('/poppynz-kyc/users/u1/kyc/doc.pdf');
  });

  it('fall back to the endpoint when no public endpoint is set', async () => {
    const url = await presign({ ...rustfs, publicEndpoint: Option.none() });
    expect(url.origin).toBe('http://rustfs:9000');
  });
});

describe('bucket creation', () => {
  it('needs no location constraint in us-east-1', () => {
    expect(createBucketInput('b', 'us-east-1')).toEqual({ Bucket: 'b' });
  });

  it('names the region as the location constraint elsewhere', () => {
    expect(createBucketInput('b', 'ca-central-1')).toEqual({
      Bucket: 'b',
      CreateBucketConfiguration: { LocationConstraint: 'ca-central-1' }
    });
  });
});

describe('bucket CORS rules', () => {
  it('let the web app PUT uploads and GET objects', () => {
    const [rule] = bucketCorsRules(['https://app.staging.poppynz.com']);
    expect(rule.AllowedOrigins).toEqual(['https://app.staging.poppynz.com']);
    expect(rule.AllowedMethods).toEqual(['GET', 'HEAD', 'PUT']);
    expect(rule.AllowedHeaders).toEqual(['*']);
  });
});
