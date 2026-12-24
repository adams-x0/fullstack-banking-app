# Arcstone Bank deployment review

## Evidence and scope

Commit `09cfba2` relied on Jenkins SCM checkout, skipped backend tests, ran npm install and built Angular without running its tests. It then attempted an SSH Docker deployment and ran S3 sync from `frontend/` using source `dist/` with deletion enabled. That source preserves `banking-frontend/browser/` under the destination and includes sibling license files. A local AWS CLI dry run against a substitute bucket reproduced those keys. Other builds under dist can also leak into that upload. The default production build in angular.json and package.json emitted a root-based Angular app under `frontend/dist/banking-frontend/browser/`.

Commit `a314365` replaces those stages with CI and archiving. It cannot upload a new site by itself. Check Jenkins job type, script path, SCM revision, workspace and upload lines in the console log before attributing an existing object to a build. Compare the root index with the archived build. The reported layout explains the missing root document, but does not establish the live website configuration, permissions or last writer.

## Root Jenkinsfile

Use a trusted Linux agent and a job restricted to reviewed main for credentialed work. Keep untrusted PRs isolated from credentials and agent roles. Restrict approval and job configuration permissions. The pipeline skips implicit checkout, serializes builds and sets a 60-minute timeout.

In Manage Jenkins > Tools, confirm the NodeJS plugin has a Node 26 installation named exactly `NodeJS26`. Both declarative pipelines select it at pipeline scope, including npm on PATH. Allow the trusted Linux agent to fetch the tool, Maven distribution and locked dependencies through approved mirrors or outbound access. Set JAVA_HOME to the JDK and ensure git, curl or wget, unzip and Bash are available. No global Maven installation is required.

Configure Pipeline from SCM with branch `*/main` and script path `Jenkinsfile`. Use Credentials Binding and JUnit. Run Build with Parameters with `PACKAGE_BACKEND=false` and `S3_WEBSITE=skip` first. On the first run Jenkins may use defaults before showing parameters. Confirm the checkout SHA, Node 26, npm, JDK and Maven versions, test totals and archived fingerprints in Console Output. A failed command or unstable test result blocks subsequent stages. For a separate frontend job use `frontend/Jenkinsfile` and `ACTION=verify` with role checks off.

1. **Checkout** uses checkout scm once. Record the SHA from Jenkins.
2. **Check build tools** prints Java, Node and npm versions and requires Node 26. Keep the working JDK 21 agent configuration (the runtime targets Java 17), git, npm, sh and Bash.
3. **Verify prerequisites** checks Docker, AWS CLI, cmp and SSH tools for the selected mode and runs isolated recovery tests.
4. **Test and package backend** binds Jenkins secret text `bank-ci-db-url` and username/password `bank-ci-db-login` as DB_URL, DB_USER and DB_PASSWORD. Use a dedicated PostgreSQL test database initialized from backend/database/schema.sql with DB_SCHEMA=public. The Maven wrapper runs via sh because its executable bit is unset. Clean verify runs tests, packages the JAR and checks its path. JUnit collects Surefire XML even on failure.
5. **Test and build frontend** runs npm ci, offline deployment tests, Angular tests without watch, then npm run build in frontend. Production is the default. The stage checks the browser index.
6. **Package and verify backend image** runs for release or with `PACKAGE_BACKEND=true`. Restrict this job to a trusted, isolated Linux amd64 Docker agent with sufficient disk and access to the base images. Docker daemon access is privileged. The script builds from the tested JAR, tags with the 12-character commit, starts PostgreSQL on an internal network, initializes the schema and checks Docker health, signed-out authentication, CSRF and protected accounts. It publishes no ports. Only the tested image is exported to a fingerprinted tar for authorized operators. Set Jenkins artifact retention to fit storage and preserve rollback images.
7. **Preview release and approve** requires main, previews browser keys, checks the running backend for release and waits up to 15 minutes for approval. Jenkins stage restart is disabled to prevent skipping gates.
8. **Deploy backend to EC2** streams the tested archive over authenticated SSH into Docker, checks the image ID and platform, creates the candidate and switches containers. The switch involves a short interruption.
9. **Verify deployed backend** checks the transaction labels, image ID, Docker health and signed-out API responses on EC2.
10. **Publish Angular to S3** writes assets before index.html at the bucket root. It never deletes objects. Confirm that same-name replacements are safe and a backup or version recovery is available before approving.
11. **Verify published browser files** compares each uploaded object byte-for-byte against the build. This tests S3 storage, not the public website or API routing.
12. **Archive build outputs** fingerprints the JAR, browser files and, when requested, the Docker tar and ID. Post actions report the revision, mode and outcome and attempt scoped backend recovery on release failure.

### Select a mode in Build with Parameters

| S3_WEBSITE | Effect |
| --- | --- |
| skip (default) | CI only |
| preview | CI and read-only S3 preflight with dry run |
| publish | CI and approved root website upload only |
| release | CI, Docker, one approval for EC2 and S3, backend switch and verification, S3 upload and verification |

`PACKAGE_BACKEND` adds a Docker build to any other mode. Release always packages the backend, even with the checkbox off. Do not run multiple jobs against these destinations concurrently. Restrict approvals to authorized release operators via job permissions. Review the exact SHA and target host before accepting.

### EC2-only rollback drill

Use a trusted main job with `BACKEND_ROLLBACK_DRILL=true` and `S3_WEBSITE=skip`. This mode builds and packages the candidate, checks the current BANK-71 backend, and prompts for approval before switching containers. All S3 stages are skipped. It restores the previous container after the candidate check, so the drill involves two brief interruptions.

Set `APP_SERVER_IP` to the verified BANK-71 host and `BANK_BACKEND_APPROVERS` to the authorized Jenkins user or group IDs, separated by commas. Verify the `app-server-ssh-key` credential and the agent's pinned host key as described below. Start the approved Postman tunnel before approving cutover. Do not run another release against this host during the drill.

1. At **Approve backend rollback drill**, review the host and commit before approving.
2. After **Verify deployed backend**, use a fresh Postman login and send authenticated `GET /api/accounts`. Confirm both returned HTTP 200 at the first prompt in **Restore previous backend after drill**. Abort the prompt if either request fails so Jenkins attempts to restore the previous backend.
3. Once Jenkins reports **Previous container healthy**, repeat the same two Postman requests with a fresh login. Approve the final confirmation only after both pass. Record the build URL, candidate commit and Postman results for both releases.

If Jenkins cannot confirm recovery, inspect the active and previous containers and follow the BANK-71 runbook before retrying.

### Configuration for the existing resources

- Use the root job with Pipeline AWS Steps and `aws-credentials`. Set `BANK_WEBSITE_REGION` to the actual region of alex-jenkins. Do not assume the historical us-east-1 or the backend region. Leave the separate CloudFront job variables unset. Preview and publish check s3:GetBucketLocation and s3:GetBucketWebsite and require index.html. Verify s3:PutObject and s3:GetObject for all approved website keys. No delete permission is needed.
- Set `APP_SERVER_IP` to the approved current DNS name or IP from the backend instance inventory. The historical address in 09cfba2 and the BANK-71 runbook differ. Confirm the instance identity with its owner. Use the original SSH Agent plugin credential `app-server-ssh-key` for ec2-user and pin the independently verified host key in the Jenkins agent account's known_hosts. Confirm SSH from the authorized Jenkins agent to port 22. A tunnel-only login cannot run this deployment.
- The remote host needs Bash, flock, curl and authorized noninteractive sudo for Docker. Docker control is privileged. Use only the trusted release job. Confirm disk space and the healthy existing container `arcstone-bank-71-backend` on loopback 8081. Check the owner-only mode 600 file `~/arcstone-bank-71/backend.env` with DB_URL, DB_USER, DB_PASSWORD and the approved DB_SCHEMA and TLS settings. No production database secrets are sent from Jenkins. The legacy db-url, db-username and db-password bindings are unused.
- Check the backend EC2 outbound and RDS inbound TCP 5432 rules with their owners. Do not open port 8080 or 8081 to Jenkins. SSH runs the health probes on EC2. Do not change IAM or networking as a workaround.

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

The release script requires an existing healthy BANK-71 container. It preserves older recovery containers under unique names. A failed cutover stops and renames the failed candidate and restores the previous container by ID. A later failure before S3 verification triggers a Jenkins rollback only if the active transaction and previous container still match. Inspect the console for confirmation. A failed archive after successful deployment does not undo the release. No images are pruned. Monitor disk usage.

An agent outage, SSH failure or lost response may prevent automatic recovery. Check the active and previous containers and follow section 7 of the runbook if necessary. S3 writes are not transactional. After a failed upload or verification, check index.html and restore a compatible known-good frontend from approved backups, with assets first and index last. Do not remove unrelated objects.

Follow the [EC2 runbook](../backend/docs/EC2-DEPLOYMENT.md) for approved manual releases. Build the commit-tagged Linux image from backend/ after Maven verification. The allowlist excludes secrets and source. Transfer and verify the saved image with verified SSH host keys, preserve the prior image, use the protected EC2 runtime env file and publish only 127.0.0.1:8081:8080. Confirm DB_SCHEMA, JDBC TLS settings, approved SSH sources and RDS 5432 from the approved EC2 security group. The Java 17 container runs as UID 10001. A 401 on /api/auth/me tests the authentication chain. Check schema validation and an authorized account read separately for database health.

## Public HTTPS frontend rollback drill

Create a separate trusted Pipeline job named bank-72-https-frontend-drill. Use Pipeline script from SCM, branch `*/main`, and script path `frontend/Jenkinsfile.nginx-drill`. Use the existing approved SSH credential, pin the backend host key on the Jenkins agent, and set `BANK_BACKEND_APPROVERS` to approved Jenkins user or group IDs.

The drill is specific to the verified BANK-71 demo host and staged releases. Confirm the expected target and the build #16 baseline and candidate directories before running it. The pipeline defaults to a setup run that skips cutover with `RUN_DRILL` unchecked. For a drill, check `RUN_DRILL`, wait for preflight to verify #16, then approve the cutover. The script verifies the candidate marker and CSRF response, restores #16, then Jenkins verifies the restored public HTTPS site. Expect `Finished: SUCCESS`. If recovery fails, stop and inspect the backup path in Console Output. This job does not restart Spring Boot or publish to S3.

Build #2 passed. Build #16 is the verified restore point. The Jenkins management access and instance-role findings remain open in [BANK-72](https://akhavankaveh.atlassian.net/browse/BANK-72). See the [progress tracker](progress.md) for evidence and outstanding work.
