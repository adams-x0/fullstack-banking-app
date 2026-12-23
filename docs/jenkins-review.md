# Arcstone Bank deployment review

## Evidence and scope

Commit `09cfba2` relied on Jenkins SCM checkout, skipped backend tests, ran npm install and built Angular without running its tests. It then attempted an SSH Docker deployment and ran S3 sync from `frontend/` using source `dist/` with deletion enabled. That source preserves `banking-frontend/browser/` under the destination and includes sibling license files. A local AWS CLI dry run against a substitute bucket reproduced those keys. Other builds under dist can also leak into that upload. The default production build in angular.json and package.json emitted a root-based Angular app under `frontend/dist/banking-frontend/browser/`.

Commit `a314365` replaces those stages with CI and archiving. It cannot upload a new site by itself. Check Jenkins job type, script path, SCM revision, workspace and upload lines in the console log before attributing an existing object to a build. Compare the root index with the archived build. The reported layout explains the missing root document, but does not establish the live website configuration, permissions or last writer.

## Root Jenkinsfile

Use a trusted Linux agent and a job restricted to reviewed main for credentialed work. Keep untrusted PRs isolated from credentials and agent roles. Restrict approval and job configuration permissions. The pipeline skips implicit checkout, serializes builds and sets a 30-minute timeout.

1. **Checkout** uses checkout scm once. Record the SHA from Jenkins.
2. **Check build tools** prints Java, Node and npm versions and requires Node 26. Provide a compatible JDK (Java 17), git, npm, sh and Bash.
3. **Test and package backend** binds Jenkins secret text `bank-ci-db-url` and username/password `bank-ci-db-login` as DB_URL, DB_USER and DB_PASSWORD. Use a dedicated PostgreSQL test database initialized from backend/database/schema.sql with DB_SCHEMA=public. The Maven wrapper runs via sh because its executable bit is unset. Clean verify runs tests, packages the JAR and checks its path. JUnit collects Surefire XML even on failure.
4. **Test and build frontend** runs npm ci, offline deployment tests, Angular tests without watch, then npm run build in frontend. Production is the default. The stage checks the browser index.
5. **Archive build outputs** fingerprints the tested JAR and browser files in Jenkins. This is the default endpoint of CI.
6. **Optional S3 website root** defaults to skip. For a confirmed standalone static website only, set BANK_WEBSITE_REGION to the verified bucket region and use the existing Pipeline AWS Steps binding `aws-credentials`. The agent needs AWS CLI and cmp. Preview prints each root key with a dry run. Publish repeats preview and pauses for human approval before any write. Never approve if a key overlaps unrelated artifacts or the destination is uncertain. Verify version recovery or backups first. The script sets explicit metadata per file, uploads assets before index.html, then compares the downloaded index with the build. No remote objects are deleted. Same-name objects are replaced. A failed comparison requires investigation and does not undo writes.

## Read-only checks before approval

From repository root with approved AWS read access, check the account, region, website index suffix, error document, ownership and any distribution using the bucket. Check both candidate index keys and compare timestamps and bytes with the expected build. A missing object or access denial is a finding, not permission to change a bucket policy.

```sh
aws sts get-caller-identity
aws s3api get-bucket-location --bucket alex-jenkins
aws s3api get-bucket-website --bucket alex-jenkins
aws s3api get-bucket-versioning --bucket alex-jenkins
aws s3api head-object --bucket alex-jenkins --key banking-frontend/browser/index.html
aws s3api head-object --bucket alex-jenkins --key index.html
aws s3 sync frontend/dist/banking-frontend/browser/ s3://alex-jenkins/ --dryrun
```

Check head-object on the referenced JS and CSS too. Expect text/javascript and text/css, immutable caching for hashed bundles, short caching for stable assets and no-cache for index.html. Check GET / and refresh /login and /register. A root website needs index.html as index suffix. An S3 error document can return the shell with a 404 on deep links. S3 website endpoints are HTTP-only and cannot proxy /api. Do not enter banking credentials there. The Angular development proxy and the obsolete VITE_API_URL student endpoint provide no production route.

## Dedicated frontend/Jenkinsfile

See the [private hosting proposal](../frontend/docs/deployment.md). The implicit SCM checkout precedes **Check request**, which checks main for AWS actions and validates rollback input and target settings. **Build and test** runs deployment tests, checks the checkout, installs locked dependencies, tests and builds, and archives release.json. Verify stops here. **Approve site change** gates writes. **Publish and activate** uploads a versioned snapshot and promotes assets then index under site/. **Roll back** promotes an earlier snapshot. Both invalidate CloudFront, wait and run HTTP smoke tests. **List releases** reads release metadata. Optional **Role smoke tests** use approved Jenkins test accounts to check sign-in, session restore, token renewal and logout.

Keep the dedicated bucket separate. CloudFront uses a private /site origin and rewrites extensionless SPA routes only on the app behavior. The uncached /api/* behavior forwards cookies, methods and CSRF headers. Confirm a reachable approved HTTPS backend origin before use. The current loopback listener alone cannot serve that distribution.

## Backend deployment boundary

The old SSH stage disabled host verification, renamed the JAR to target/app.jar although the Dockerfile copies target/banking-app-0.0.1-SNAPSHOT.jar, and built in the remote home directory without the repository's .dockerignore. It wrote database settings remotely, replaced spring-backend on a public interface and pruned images without verifying health or retaining a clear recovery path. Leave it disabled.

Follow the [EC2 runbook](../backend/docs/EC2-DEPLOYMENT.md) for approved manual releases. Build the commit-tagged Linux image from backend/ after Maven verification. The allowlist excludes secrets and source. Transfer and verify the saved image with verified SSH host keys, preserve the prior image, use the protected EC2 runtime env file and publish only 127.0.0.1:8081:8080. Confirm DB_SCHEMA, JDBC TLS settings, approved SSH sources and RDS 5432 from the approved EC2 security group. The Java 17 container runs as UID 10001. A 401 on /api/auth/me tests the authentication chain. Check schema validation and an authorized account read separately for database health.
