# BANK-71 EC2 deployment runbook

The Spring Boot backend runs on Amazon Linux 2023 in AWS US East (Ohio), `us-east-2`, and connects to PostgreSQL on RDS. Docker publishes container port `8080` on EC2 loopback port `8081`. SSH forwards local Windows port `18081` to that loopback address for Postman testing.

Run **Windows PowerShell** commands on your computer and **EC2** commands in the instance's SSH session. Installing Docker, managing Linux accounts, and deploying containers require approved administrator access.

## 1. Connect and check infrastructure

### Windows PowerShell

Use the EC2 instance's current public DNS from the AWS console. The example below is the original BANK-71 instance address.

```powershell
$BankEc2Host = 'ec2-18-191-18-36.us-east-2.compute.amazonaws.com'
$BankEc2Key = Read-Host 'Full path to your EC2 private key'
ssh -i $BankEc2Key "ec2-user@$BankEc2Host"
```

### AWS console

For a new instance or a networking change, complete these checks before deploying:

1. Confirm the instance, IAM permissions, budget, network access, and database access with the AWS account owner.
2. Verify that EC2 and `database-1` use the approved network. For the BANK-71 deployment they are in the same VPC.
3. In **RDS → Databases → database-1 → Connectivity & security**, open the attached RDS security group. Verify that an inbound PostgreSQL rule allows TCP `5432` from the approved EC2 security group. Coordinate changes to any shared RDS rules with the account owner.
4. Check that the EC2 security group permits the required outbound connection to RDS on TCP `5432`. Keep EC2 inbound SSH limited to approved sources. The app tunnel uses the existing SSH rule and the backend port stays bound to loopback.

### EC2

On a new instance, install and enable Docker:

```bash
sudo dnf install -y docker
sudo systemctl enable --now docker
sudo docker version
```

On the existing BANK-71 instance, run `sudo docker version` to check that Docker is available.

Check connectivity to the database endpoint from EC2:

```bash
BANK_RDS_HOST='database-1.c504cqg8enc0.us-east-2.rds.amazonaws.com'

if timeout 5 bash -c 'exec 3<>"/dev/tcp/$1/5432"' bash "$BANK_RDS_HOST"; then
  printf 'EC2 can reach RDS on TCP 5432.\n'
else
  printf 'RDS TCP check failed. Check DNS, routing, and security groups before deploying.\n' >&2
fi
```

A successful TCP check verifies reachability. The container startup and authenticated Postman checks verify the application connection.

## 2. Grant a teammate SSH access

Use an individual Linux account and key for each teammate. Choose **tunnel-only** for someone who needs Postman access. Use **shell access** only when the administrator has approved access to an EC2 shell. Neither setup grants `sudo` or Docker access.

### Teammate on Windows PowerShell

Generate a dedicated key and choose a passphrase:

```powershell
$BankTeammateKey = Join-Path $env:USERPROFILE '.ssh\bank71_ed25519'
New-Item -ItemType Directory -Force -Path (Split-Path $BankTeammateKey) | Out-Null
ssh-keygen -t ed25519 -f $BankTeammateKey -C 'bank71-teammate'
```

If prompted to overwrite an existing key, answer `n` and choose another filename or use an approved existing key. Send the administrator the public key line and your public IPv4 address:

```powershell
Get-Content -LiteralPath "$BankTeammateKey.pub"
curl.exe -4 https://checkip.amazonaws.com
```

Share the `.pub` file or its single `ssh-ed25519` line. Keep the private key on your computer.

### Administrator in the AWS console

1. In `us-east-2`, open **EC2 → Instances → arcstone-bank-71-backend → Security**.
2. Open the security group for SSH and choose **Edit inbound rules**.
3. Add **SSH**, TCP `22`, with source **Custom**. Enter the teammate's public IPv4 address with `/32` appended, for example `203.0.113.10/32`.
4. Describe whose access the rule grants and save. Keep other approved rules in place.

### Administrator on EC2

Keep the current administrator session open during onboarding. Create a new account with a unique, approved Linux username:

```bash
read -r -p 'Approved Linux username for the new account: ' BANK_TEAM_USER

if [[ ! "$BANK_TEAM_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]]; then
  printf 'Invalid Linux username. Stop here.\n' >&2
elif getent passwd "$BANK_TEAM_USER" >/dev/null; then
  printf 'Account already exists. Stop and verify ownership before changing access.\n' >&2
elif sudo useradd --create-home --shell /bin/bash -- "$BANK_TEAM_USER"; then
  printf 'Created account: %s\n' "$BANK_TEAM_USER"
else
  printf 'Account creation failed. Stop here. Do not install a key.\n' >&2
fi
```

Continue only after `Created account` appears. Set up the key directory:

```bash
BANK_TEAM_HOME="$(getent passwd "$BANK_TEAM_USER" | cut -d: -f6)"
BANK_TEAM_GROUP="$(id -gn "$BANK_TEAM_USER")"

sudo install -d -m 0700 -o "$BANK_TEAM_USER" -g "$BANK_TEAM_GROUP" \
  "$BANK_TEAM_HOME/.ssh"

sudo install -m 0600 -o "$BANK_TEAM_USER" -g "$BANK_TEAM_GROUP" \
  /dev/null "$BANK_TEAM_HOME/.ssh/authorized_keys"
```

The last command initializes an empty key file. Use it only for the newly created account. If onboarding stops partway through and you need to retry, inspect the account and existing file before continuing.

For **tunnel-only access**, configure this account in OpenSSH before installing its key. Check that the main SSH configuration includes `/etc/ssh/sshd_config.d/*.conf`, then open a dedicated file for the account:

```bash
sudo grep -n '^[[:space:]]*Include' /etc/ssh/sshd_config
sudoedit "/etc/ssh/sshd_config.d/90-bank71-${BANK_TEAM_USER}.conf"
```

Paste this configuration, replacing `TEAMMATE_USERNAME` with the actual Linux username:

```text
Match User TEAMMATE_USERNAME
    AuthenticationMethods publickey
    AllowTcpForwarding local
    PermitOpen 127.0.0.1:8081
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTTY no
    PermitTunnel no
    ForceCommand /bin/false
Match all
```

If the include is missing, stop and have the administrator apply the equivalent account policy using the host's SSH configuration. Validate and reload:

```bash
sudo sshd -t && sudo systemctl reload sshd
```

If validation or reload fails, stop and correct the configuration while the administrator session remains open. The tunnel uses `ssh -N`, which requests forwarding without a shell session.

For **approved shell access**, skip the tunnel-only SSH configuration. The key below allows shell login, disables agent and X11 forwarding, and restricts local TCP forwarding to the backend destination.

For either access type, install the public key:

```bash
read -r -p 'Paste the teammate public key line: ' BANK_TEAM_PUBLIC_KEY

if [[ "$BANK_TEAM_PUBLIC_KEY" == ssh-ed25519\ * ]]; then
  printf 'no-agent-forwarding,no-X11-forwarding,permitopen="127.0.0.1:8081" %s\n' \
    "$BANK_TEAM_PUBLIC_KEY" |
    sudo tee -a "$BANK_TEAM_HOME/.ssh/authorized_keys" >/dev/null
else
  printf 'Expected a public key beginning with ssh-ed25519. Stop and check the key.\n' >&2
fi
```

### Teammate on Windows PowerShell

Set your actual hostname, private key path, and approved Linux username:

```powershell
$BankEc2Host = 'ec2-18-191-18-36.us-east-2.compute.amazonaws.com'
$BankTeammateKey = Join-Path $env:USERPROFILE '.ssh\bank71_ed25519'
$BankTeamUser = Read-Host 'Your approved EC2 Linux username'
```

Verify the host fingerprint with the administrator on the first connection. For approved shell access, connect and run `whoami`, then `exit`:

```powershell
ssh -i $BankTeammateKey "${BankTeamUser}@${BankEc2Host}"
```

For Postman access, open the tunnel:

```powershell
ssh -i $BankTeammateKey -o ExitOnForwardFailure=yes -N -L 127.0.0.1:18081:127.0.0.1:8081 "${BankTeamUser}@${BankEc2Host}"
```

Leave the tunnel running and follow section 6. For a tunnel-only account, verify that a separate SSH attempt cannot run a shell command:

```powershell
ssh -i $BankTeammateKey "${BankTeamUser}@${BankEc2Host}" whoami
```

That command should exit without printing the username. When access ends, remove the teammate's public key and their dedicated security-group rule. Terminate any existing SSH sessions for the account if access needs to end immediately.

## 3. Build and upload a release

### Windows PowerShell

Open a second PowerShell tab and set `$BankEc2Host` and `$BankEc2Key` as in section 1. Change the repository path to your checkout if needed. Run the build from a clean checkout so the image tag identifies the source being packaged.

```powershell
Set-Location 'C:\Users\ubini\banking-frontend' -ErrorAction Stop

$BankGitChanges = git status --porcelain
if ($LASTEXITCODE -ne 0) { throw 'Could not check repository status.' }
if ($BankGitChanges) { throw 'Working tree has changes. Preserve them before building a release.' }

git switch main
if ($LASTEXITCODE -ne 0) { throw 'Could not switch to main.' }

git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Could not update main.' }

$BankRelease = git rev-parse --short=12 HEAD
if ($LASTEXITCODE -ne 0 -or -not $BankRelease) { throw 'Could not read the release commit.' }
$BankRelease = $BankRelease.Trim()
$BankImage = "arcstone-banking-backend:$BankRelease"
$BankImageTar = Join-Path $env:TEMP "arcstone-bank-backend-$BankRelease.tar"

Set-Location '.\backend' -ErrorAction Stop
.\mvnw.cmd clean verify
if ($LASTEXITCODE -ne 0) { throw 'Maven verification failed.' }

docker build --platform linux/amd64 --tag $BankImage .
if ($LASTEXITCODE -ne 0) { throw 'Docker build failed.' }

docker image save --output $BankImageTar $BankImage
if ($LASTEXITCODE -ne 0) { throw 'Docker image export failed.' }

scp -i $BankEc2Key $BankImageTar "ec2-user@${BankEc2Host}:arcstone-bank-backend-$BankRelease.tar"
if ($LASTEXITCODE -ne 0) { throw 'Image upload failed.' }

Write-Output "EC2 release tag is $BankRelease"
```

## 4. Verify and deploy the release

### EC2

Load and inspect the image before touching the running backend:

```bash
read -r -p 'Release tag from PowerShell: ' BANK_RELEASE
BANK_IMAGE="arcstone-banking-backend:${BANK_RELEASE}"
BANK_ENV="$HOME/arcstone-bank-71/backend.env"

if sudo docker load --input "$HOME/arcstone-bank-backend-${BANK_RELEASE}.tar" &&
   BANK_IMAGE_PLATFORM="$(sudo docker image inspect "$BANK_IMAGE" --format '{{.Os}}/{{.Architecture}}')" &&
   [[ "$BANK_IMAGE_PLATFORM" == linux/amd64 ]]; then
  sudo docker image inspect "$BANK_IMAGE" --format 'Ready: {{.Id}} {{.Os}}/{{.Architecture}}'
else
  printf 'Image preflight failed. Stop here. Leave the active backend running.\n' >&2
fi
```

Continue only after the expected image ID and `linux/amd64` appear on the `Ready` line.

Use the existing EC2 runtime env file. On a new instance, create it with restricted permissions:

```bash
mkdir -p "$HOME/arcstone-bank-71"
chmod 700 "$HOME/arcstone-bank-71"
umask 077
touch "$BANK_ENV"
chmod 600 "$BANK_ENV"
vi "$BANK_ENV"
```

Enter the approved `DB_URL`, `DB_USER`, and `DB_PASSWORD` as `KEY=value` lines. Use the project's JDBC URL with the RDS endpoint, database name, and approved TLS settings. `DB_SCHEMA` defaults to `capstone_project`. Set it explicitly if the intended schema differs. Keep credentials in the EC2 runtime file and out of Git and images.

Check the required settings without printing values:

```bash
for key in DB_URL DB_USER DB_PASSWORD; do
  grep -q "^${key}=." "$BANK_ENV" || printf 'Missing or empty: %s\n' "$key"
done
```

Continue only when this reports no missing settings and the RDS connectivity check has passed.

For a **first deployment**, skip straight to the `docker run` block below.

For an **update**, record the current release and confirm it is the healthy rollback target:

```bash
sudo docker inspect arcstone-bank-71-backend \
  --format 'Current image={{.Config.Image}} Image ID={{.Image}} Health={{.State.Health.Status}}'

sudo docker ps -a --filter name=arcstone-bank-71-backend
```

If `arcstone-bank-71-backend-previous` already exists, preserve it under a unique name before continuing:

```bash
sudo docker rename arcstone-bank-71-backend-previous \
  "arcstone-bank-71-backend-previous-$(date -u +%Y%m%dT%H%M%SZ)"
```

Stop and retain the current container. This begins a brief outage. If either command fails, stop and inspect the container names and states before proceeding.

```bash
sudo docker stop arcstone-bank-71-backend &&
sudo docker rename arcstone-bank-71-backend arcstone-bank-71-backend-previous
```

Start the release:

```bash
sudo docker run -d \
  --name arcstone-bank-71-backend \
  --restart unless-stopped \
  --env-file "$BANK_ENV" \
  -p 127.0.0.1:8081:8080 \
  "$BANK_IMAGE"
```

If `docker run` fails, use section 7 to see whether Docker created the candidate before restoring the previous release. If it succeeds, check health:

```bash
sudo docker inspect arcstone-bank-71-backend \
  --format 'Image={{.Config.Image}} Image ID={{.Image}} Health={{.State.Health.Status}}'
```

While the status is `starting`, allow the startup health check time to finish. For `unhealthy`, `Exited`, or repeated restarts, review logs and recover the previous release if available. For `healthy`, continue to the Postman checks.

## 5. View logs and restart

### EC2

Show recent logs:

```bash
sudo docker logs --tail 100 arcstone-bank-71-backend
```

Follow live logs. Press Ctrl+C to stop following:

```bash
sudo docker logs --follow --tail 100 arcstone-bank-71-backend
```

Restart and recheck health:

```bash
sudo docker restart arcstone-bank-71-backend
sudo docker inspect arcstone-bank-71-backend \
  --format 'Image={{.Config.Image}} Health={{.State.Health.Status}}'
```

A restart uses the environment captured when the container was created. Apply changes to `backend.env` by creating a replacement container through section 4.

## 6. Verify with Postman

### Windows PowerShell

Use the teammate tunnel from section 2 or open an administrator tunnel using the variables from section 1:

```powershell
ssh -i $BankEc2Key -o ExitOnForwardFailure=yes -N -L 127.0.0.1:18081:127.0.0.1:8081 "ec2-user@$BankEc2Host"
```

Leave the tunnel open. A blank terminal is expected.

1. Send `GET http://127.0.0.1:18081/api/auth/csrf`. Expect HTTP `200`. Keep cookies enabled in Postman. Set the next request's header using the returned `headerName` and `token`.
2. In that session, send `POST http://127.0.0.1:18081/api/auth/login` with the approved test customer's credentials and the same body used in the local smoke test. Expect HTTP `200`.
3. Using the same Postman session, send `GET http://127.0.0.1:18081/api/accounts`. Expect HTTP `200` and the expected test customer's accounts.
4. Fetch a fresh CSRF token after login and use it with the session cookie for `POST /api/auth/logout`. Expect HTTP `204`. Record the release tag, image ID, health status and HTTP statuses only.

For the Windows Docker smoke test, repeat these steps using `http://127.0.0.1:8081` while the local container is running.

## 7. Recover or test rollback

Allow for a brief outage. Confirm that the previous application release supports the current RDS schema. These steps switch application containers without modifying the database.

### EC2

List containers after a failed deployment or before a rollback drill:

```bash
sudo docker ps -a --filter name=arcstone-bank-71-backend

sudo docker inspect arcstone-bank-71-backend-previous \
  --format 'Previous={{.Config.Image}} Image ID={{.Image}} State={{.State.Status}}'
```

Confirm `arcstone-bank-71-backend-previous` is the intended rollback target. If you are recovering a first deployment and no previous container exists, diagnose the startup failure using the container logs and configuration checks. There is no previous container to restore.

### If the replacement container exists

Use this path for a failed candidate that Docker created or for a planned rollback drill. Record the candidate image and preserve the container for inspection or restoration:

```bash
sudo docker inspect arcstone-bank-71-backend \
  --format 'Candidate={{.Config.Image}} Image ID={{.Image}} State={{.State.Status}}'

BANK_ROLLBACK_CANDIDATE="arcstone-bank-71-backend-candidate-$(date -u +%Y%m%dT%H%M%SZ)"

sudo docker stop arcstone-bank-71-backend &&
sudo docker rename arcstone-bank-71-backend "$BANK_ROLLBACK_CANDIDATE" &&
sudo docker rename arcstone-bank-71-backend-previous arcstone-bank-71-backend &&
sudo docker start arcstone-bank-71-backend
```

If a command fails, inspect the current names and states before retrying. Keep this SSH session open during a drill so `$BANK_ROLLBACK_CANDIDATE` remains available.

### If the replacement container was never created

Use this path only when the listing shows `arcstone-bank-71-backend-previous` and the exact name `arcstone-bank-71-backend` is free:

```bash
sudo docker rename arcstone-bank-71-backend-previous arcstone-bank-71-backend &&
sudo docker start arcstone-bank-71-backend
```

### Verify the restored release

```bash
sudo docker inspect arcstone-bank-71-backend \
  --format 'Restored={{.Config.Image}} Image ID={{.Image}} Health={{.State.Health.Status}}'
```

Verify that the image ID matches the recorded previous release. Once it is `healthy`, repeat both Postman checks in section 6 with a fresh login. Record the rollback as passed after both return HTTP `200`.

### Restore the newer release after a drill

Do this only after a planned drill where the newer release already passed its verification. If this was a real recovery, keep the known-good release active until a replacement is verified.

```bash
sudo docker inspect "$BANK_ROLLBACK_CANDIDATE" \
  --format 'Candidate={{.Config.Image}} Image ID={{.Image}} State={{.State.Status}}'

sudo docker stop arcstone-bank-71-backend &&
sudo docker rename arcstone-bank-71-backend arcstone-bank-71-backend-previous &&
sudo docker rename "$BANK_ROLLBACK_CANDIDATE" arcstone-bank-71-backend &&
sudo docker start arcstone-bank-71-backend

sudo docker inspect arcstone-bank-71-backend \
  --format 'Active={{.Config.Image}} Image ID={{.Image}} Health={{.State.Health.Status}}'
```

Confirm the newer image ID and healthy status, then repeat both Postman checks. Record the image IDs, health status, and HTTP results from both switches. Retain the known-good rollback container and its image.