# Object storage on AWS S3 (staging, production)

Uploads (KYC documents, safety-verification evidence, profile photos) go
straight from the browser to S3 through presigned `PUT` URLs that the api
signs; every read is a presigned `GET` URL as well. Locally the same code
talks to the rustfs container in `compose.yml`.

## Environment

Set in the dokploy env of the deployment (they reach the api and worker
through `env_file: .env`):

| Variable                                   | Staging / production                       | Local (rustfs)                  |
| ------------------------------------------ | ------------------------------------------ | ------------------------------- |
| `S3_ENDPOINT`                              | unset — the SDK derives it from the region | `http://rustfs:9000`            |
| `S3_PUBLIC_ENDPOINT`                       | unset                                      | `http://localhost:9000`         |
| `S3_REGION`                                | the buckets' region, e.g. `ca-central-1`   | `us-east-1`                     |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | the app's IAM user (below)                 | `rustfsadmin`                   |
| `S3_MANAGE_BUCKETS`                        | `false`                                    | unset (`true`)                  |
| `S3_FORCE_PATH_STYLE`                      | unset (`false` without an endpoint)        | unset (`true` with an endpoint) |
| `S3_CORS_ALLOWED_ORIGINS`                  | unset (CORS is set on the buckets, below)  | unset                           |
| `OBJS_KYC_BUCKET`                          | e.g. `poppynz-staging-kyc`                 | `kyc-documents`                 |
| `OBJS_PUBLIC_BUCKET`                       | e.g. `poppynz-staging-public`              | `public-assets`                 |

With `S3_MANAGE_BUCKETS=false` the api only checks on startup that both
buckets exist and that the keys reach them (`HeadBucket`), and refuses to
start otherwise. It never creates buckets or changes their policy or CORS,
so the keys need no bucket-admin permissions.

## Provision each environment's buckets

Do this once per environment, in the region you set as `S3_REGION`.

1. **Create both buckets.** Keep _Block all public access_ **on** for both:
   every read is a presigned URL, so neither bucket needs a public policy.
   Default encryption (SSE-S3) and _ACLs disabled_ are fine.
2. **CORS on both buckets** (Permissions › Cross-origin resource sharing).
   Browsers `PUT` with a `Content-Type` header, which needs a preflight:

   ```json
   [
     {
       "AllowedOrigins": ["https://app.staging.poppynz.com"],
       "AllowedMethods": ["GET", "HEAD", "PUT"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   Use `https://app.poppynz.com` for production.

3. **An IAM user for the app** with an access key, and this policy (bucket
   names per environment):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:ListBucket"],
         "Resource": ["arn:aws:s3:::poppynz-staging-kyc", "arn:aws:s3:::poppynz-staging-public"]
       },
       {
         "Effect": "Allow",
         "Action": ["s3:GetObject", "s3:PutObject"],
         "Resource": ["arn:aws:s3:::poppynz-staging-kyc/*", "arn:aws:s3:::poppynz-staging-public/*"]
       }
     ]
   }
   ```

   `s3:ListBucket` is what `HeadBucket` checks on startup. Presigned URLs
   act with the permissions of the key that signed them, so `GetObject` and
   `PutObject` cover every read and upload.

## Letting the app manage the buckets instead

`S3_MANAGE_BUCKETS=true` (the default) makes the api create missing buckets
(with the region as location constraint), put a public-read policy on the
public bucket and, when `S3_CORS_ALLOWED_ORIGINS` is set, write both
buckets' CORS rules. On AWS that needs _Block public access_ off for the
public bucket and `s3:CreateBucket`, `s3:GetBucketPolicy`,
`s3:PutBucketPolicy` and `s3:PutBucketCORS` on the key — so staging and
production provision the buckets as above instead.
