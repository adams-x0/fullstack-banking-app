# BANK-73 frontend deployment (S3 and CloudFront)

The production Angular app is served from a **private S3 bucket behind CloudFront** over HTTPS. The same CloudFront address forwards `/api/*` to the Spring Boot backend on EC2 ([BANK-71 runbook](../../backend/docs/EC2-DEPLOYMENT.md)). Jenkins builds the reviewed `main` branch, publishes each build as an immutable release, and can make any earlier release live again. No Kubernetes or EKS.

```text
Browser ── HTTPS ──> CloudFront  https://dxxxxxxxxxxxx.cloudfront.net
                       │
                       ├── /api/*     no cache, all methods, cookies and headers ──> EC2 Spring Boot
                       │
                       └── everything else ──> S3 bucket, prefix site/ (private, Origin Access Control)
                             + SPA fallback: /admin/accounts/42 -> /index.html
```

**Why this shape:** the app already calls relative URLs such as `/api/auth/csrf`. Serving the app and the API from one HTTPS address keeps the `JSESSIONID` cookie, the `X-CSRF-TOKEN` header and session restore working exactly as they do with the Angular dev proxy. That means no CORS setup and no frontend code changes.

**Why no CloudFront error pages:** a custom error response (403/404 → `/index.html`) applies to every path, including `/api/*`. It would turn a real API 403 or 404 into the app page, and the error interceptor would lose the status. Instead, a small CloudFront Function on the app behavior only rewrites paths without a file extension to `/index.html`. Missing files such as `/missing.js` still fail, and API responses are never touched.

## Files

| File | Purpose |
| --- | --- |
| [`deploy/cloudformation/frontend-hosting.yml`](../deploy/cloudformation/frontend-hosting.yml) | Bucket, Origin Access Control, SPA fallback function, distribution, bucket policy |
| [`deploy/frontend-deploy.sh`](../deploy/frontend-deploy.sh) | Build, upload, activate, roll back, list and smoke-test releases |
| [`deploy/iam/frontend-deployer-policy.json`](../deploy/iam/frontend-deployer-policy.json) | Least-privilege permissions for Jenkins |
| [`Jenkinsfile`](../Jenkinsfile) | `deploy`, `rollback` and `list` pipeline |
| [`deploy/test/`](../deploy/test/) | Tests for the template, the function, the policy and the script (`npm run test:deploy`) |

## Releases and caching

Each build becomes a release named `<UTC build time>-<12-character commit>`, for example `20261223T174518Z-8f0c24d1a2b3`. The commit part matches the backend image tag style from BANK-71.

| S3 prefix | Contents |
| --- | --- |
| `releases/<release-id>/` | Every published build, unchanged, never overwritten. Not reachable through CloudFront. |
| `site/` | The live release. CloudFront reads only this prefix. |

Only the compiled browser output (`dist/banking-frontend/browser`) is uploaded. The script sets every MIME type explicitly and stops if it meets an unknown file extension, so nothing is published with a guessed type.

| Files | Cache-Control | Why |
| --- | --- | --- |
| `index.html`, `release.json` | `no-cache` | Browsers check for a new release on every visit |
| `main-<hash>.js`, `chunk-<hash>.js`, `styles-<hash>.css`, `media/*` | `public, max-age=31536000, immutable` | The name changes whenever the content changes |
| `favicon.ico`, `images/*` | `public, max-age=3600` | Not content-hashed |

**Making a release live** (`activate`, used by deploy and rollback) copies the release into `site/` with bundles first and `index.html` last. It then invalidates `/*` and waits for the invalidation to finish. Bundles from older releases stay in `site/`, so a tab that is already open can still load its lazy routes after a deploy. `GET /release.json` always tells you which release is live.

## One-time setup

The AWS account owner does this once, with administrator access. Agree the steps with the backend owner and the Jenkins owner first.

### 1. Approve the budget

Expected cost for a class project is well under US$1 a month:
- CloudFront: the always-free tier covers 1 TB of transfer, 10 million requests and 2 million CloudFront Function invocations a month.
- S3 storage: a few MB per release.
- Invalidations: the first 1,000 paths a month are free, and each deploy uses one (`/*`).

Before creating anything, the account owner should approve the spend. They should also create an AWS Budgets alert (for example US$5 a month) and record the approval in the BANK-73 ticket.

### 2. Expose the backend to CloudFront (backend owner)

BANK-71 binds the container to EC2 loopback `127.0.0.1:8081` for SSH tunnels, so CloudFront cannot reach it yet. The backend owner needs to:

1. Publish a port for CloudFront in addition to the existing tunnel port, for example by adding `-p 80:8080` to the `docker run` in section 4 of the runbook.
2. In the EC2 security group, allow TCP 80 **only** from the AWS managed prefix list `com.amazonaws.global.cloudfront.origin-facing`. Do not open it to `0.0.0.0/0`.
3. Give the instance an Elastic IP, or remember to update the stack parameter if the public DNS name changes after a stop and start.

**Known limitation:** the CloudFront-to-EC2 leg uses HTTP, because the instance has no TLS certificate. Browser-to-CloudFront traffic is HTTPS, but sign-in requests cross the internet unencrypted between CloudFront and EC2. This is acceptable only for demo data and with the backend owner's agreement. Fixing it needs a domain name and a certificate on the backend, or a CloudFront VPC origin.

### 3. Create the stack

The bucket is created in `us-east-2`, next to the backend. The template needs no custom domain or ACM certificate; it uses the default `*.cloudfront.net` HTTPS certificate.

```bash
aws cloudformation deploy \
  --region us-east-2 \
  --stack-name arcstone-bank-frontend \
  --template-file frontend/deploy/cloudformation/frontend-hosting.yml \
  --parameter-overrides BackendOriginDomain=ec2-x-x-x-x.us-east-2.compute.amazonaws.com BackendOriginPort=80

aws cloudformation describe-stacks --region us-east-2 --stack-name arcstone-bank-frontend \
  --query 'Stacks[0].Outputs' --output table
```

The outputs are the three settings the script and Jenkins need: `BANK_FRONTEND_BUCKET`, `BANK_CLOUDFRONT_ID` and `BANK_FRONTEND_URL`. None of them is a secret.

### 4. Create the Jenkins deployer identity

Copy [`frontend-deployer-policy.json`](../deploy/iam/frontend-deployer-policy.json) and replace `BUCKET_NAME`, `ACCOUNT_ID` and `DISTRIBUTION_ID`. Attach it to the IAM role of the Jenkins EC2 agent (preferred), or to a dedicated IAM user whose access key is stored only in Jenkins.

The policy can list, read and write the `releases/` and `site/` prefixes and refresh this one distribution. It cannot delete objects, change the bucket or distribution, or reach any other resource.

### 5. Configure the Jenkins job

- **Pipeline from SCM**: this repository, branch `main`, script path `frontend/Jenkinsfile`. The pipeline refuses to deploy any other branch.
- **Agent tools**: the Node.js version from the [frontend README](../README.md#local-development), npm, AWS CLI v2, bash, curl and git.
- **Environment variables**: `BANK_FRONTEND_BUCKET`, `BANK_CLOUDFRONT_ID` and `BANK_FRONTEND_URL`. Set `BANK_AWS_CREDENTIALS_ID` only when using an IAM user key; that requires the AWS Credentials plugin.
- **Optional signed-in smoke tests**: create *Username with password* credentials named `arcstone-smoke-customer`, `arcstone-smoke-employee` and `arcstone-smoke-admin`, using team-approved test accounts. Keep these passwords in Jenkins only, never in the repository, the docs or chat.

## Deploy

**From Jenkins:** run the job with `ACTION=deploy`. It builds `main` (`npm ci`, unit tests, production build), uploads the release, makes it live, waits for the cache refresh and runs the smoke tests. Tick `ROLE_SMOKE_TESTS` to also sign in and out as each role. `release.json` is archived with the build.

**From a computer** (same steps; needs AWS credentials with the deployer policy):

```bash
cd frontend
export BANK_FRONTEND_BUCKET=... BANK_CLOUDFRONT_ID=... BANK_FRONTEND_URL=https://dxxxxxxxxxxxx.cloudfront.net
bash deploy/frontend-deploy.sh deploy
```

`build` refuses to run while `frontend/` has uncommitted or untracked changes, so the release ID always names the exact commit that was built.

## Verify

`bash deploy/frontend-deploy.sh smoke [release-id]` runs these read-only checks:

| Check | Expected |
| --- | --- |
| `GET /` | 200 `text/html` app shell; `Cache-Control: no-cache` |
| `GET /admin/accounts/42` (direct link) | 200 app shell |
| `main-<hash>.js` | 200 `text/javascript`, `immutable` |
| `GET /release.json` | 200 JSON; equals the expected release when one is given |
| `GET /api/auth/csrf` | 200 JSON from Spring Boot |
| `GET /api/auth/me` signed out | 401 JSON, **not** `index.html` |
| `POST /api/auth/logout` without CSRF token | 403 JSON, **not** `index.html`. Spring rejects it before doing anything. |
| `http://` address | 301 to `https://` |

With `BANK_SMOKE_USERNAME`, `BANK_SMOKE_PASSWORD` and optionally `BANK_SMOKE_ROLE` set, it also:
1. signs in with a CSRF token and checks the role and the `JSESSIONID` cookie
2. restores the session from the cookie alone (`/api/auth/me`)
3. fetches the rotated CSRF token and signs out (204)
4. confirms the old session is rejected

Signing in and out creates and ends a server session but writes nothing to the database.

### Manual role checklist

Do this in a private browser window after the first deploy and after any rollback. **Tell the team first:** the deployed backend uses the shared RDS database. Use team-approved test accounts, and only make deposits or transfers the team has agreed to.

| Role | Check |
| --- | --- |
| Anyone | Refresh on a deep link such as `/login` and `/admin/accounts/42` keeps the page. An unknown path shows Page not found. |
| Customer | Sign in, land on the customer dashboard, refresh (still signed in), open accounts and transactions, sign out. Back does not show customer data. |
| Employee | Sign in, land on the employee dashboard, open customers and applications, cannot open `/admin`. |
| Admin | Sign in, open All Accounts and account details, cannot open the customer dashboard. |
| Registration | Only with team approval, because it creates a real user on the shared database. Register, then sign in as the new user. |

Record the release ID, the date and the results in the BANK-73 ticket.

## Cache refresh

`activate` already refreshes the cache. To refresh it by hand, for example after editing an object in the console:

```bash
aws cloudfront create-invalidation --distribution-id "$BANK_CLOUDFRONT_ID" --paths '/*'
```

Browsers revalidate `index.html` on every visit, so users get the new release on their next page load. Open tabs keep their current release until they reload.

## Roll back

1. Find a known-good release: Jenkins `ACTION=list`, or `bash deploy/frontend-deploy.sh list`. The live one is marked `<- live`.
2. Run Jenkins with `ACTION=rollback` and `RELEASE_ID=<id>`, or run `bash deploy/frontend-deploy.sh rollback <id>`.
3. The smoke tests confirm `/release.json` names the restored release.

Rollback only changes the frontend. If a backend change caused the problem, follow section 7 of the [BANK-71 runbook](../../backend/docs/EC2-DEPLOYMENT.md#7-recover-or-test-rollback) as well. Check that the frontend and backend releases you restore work together.

## Secrets

The frontend bundle contains no secrets and no environment-specific values. It only uses relative `/api` URLs, and `release.json` holds the release ID, commit and build time.

AWS credentials stay in Jenkins or the agent's IAM role. Database credentials stay in the backend's EC2 env file (BANK-71). Smoke-test passwords stay in Jenkins credentials and are sent to curl on stdin, never as command arguments.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `/api/...` returns 502 or 504 from CloudFront | Backend is down, or the port or security group from setup step 2 is missing. Check container health on EC2. |
| Every page is 403 `AccessDenied` | No release is live yet (`site/index.html` is missing), or the bucket policy names another distribution. Run `list`, then `rollback <id>`. |
| A deep link shows an XML error | The SPA function is not attached to the default behavior. Check the distribution. |
| Signed in, but refresh signs you out | `/api/*` is not forwarding cookies. It must use the AllViewerExceptHostHeader origin request policy. |
| Writes return 403 | The CSRF header is not forwarded, or the token is stale after sign-in. Same policy as above. |
| Old UI after a deploy | Reload the page. If `/release.json` shows the old ID, the invalidation has not finished or `activate` failed. |

## Testing these deployment files

```bash
cd frontend
npm run test:deploy
```

The tests run without AWS:
- They run the SPA function copied straight from the template.
- They check that the template has no error pages, `/api/*` is uncached with all methods, and the bucket is private.
- They keep the IAM policy limited to the actions the script uses.
- They run the script against a fake `aws` command, covering MIME types, cache headers, upload order, immutable releases, activation order and release ID validation.
- They run the smoke checks against a local server that imitates CloudFront and Spring Boot, including a misconfigured error page.
