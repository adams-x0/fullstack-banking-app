// Tests frontend-deploy.sh without AWS: a fake `aws` command records every
// call, and a local HTTP server plays CloudFront plus Spring Boot for smoke tests.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, describe, it } from 'node:test';

// Use Git Bash on Windows. MSYS expects forward slashes for shell paths.
const shellPath = (path) => path.replaceAll('\\', '/').replace(/^([A-Za-z]):\//, '/$1/');
const SCRIPT = shellPath(fileURLToPath(new URL('../frontend-deploy.sh', import.meta.url)));
const RELEASE_ID = '20261223T174518Z-8f0c24d1a2b3';
const SEP = '\x1f';

const FAKE_AWS = `#!/usr/bin/env bash
{ printf '%s${SEP}' "$@"; printf '\\n'; } >> "$FAKE_AWS_LOG"
case "$1 $2" in
  's3 cp') if [ "$4" = - ]; then
    if [[ "$3" == "$BAD_OBJECT" ]]; then echo stale; else cat "$BANK_BUILD_DIR/\${3#s3://alex-jenkins/}"; fi
  fi ;;
  's3api get-bucket-location') echo None ;;
  's3api get-bucket-website') echo "\${FAKE_SUFFIX:-index.html}" ;;
  's3api head-object') exit "\${FAKE_HEAD_EXIT:-254}" ;;
  's3api list-objects-v2') printf '%s\\n' "\${FAKE_KEYS:-None}" ;;
  'cloudfront create-invalidation') printf 'I2EXAMPLE\\n' ;;
esac
exit 0
`;

let work;
let buildDir;
let awsLog;

function run(args, env = {}) {
  return new Promise((resolve) => {
    // Refuse to run the release script unless the fake CLI takes precedence.
    const wrapper = 'export PATH="$FAKE_BIN:$PATH"; [[ "$(command -v aws)" = "$FAKE_BIN/aws" ]] || exit 90; exec bash "$@"';
    const child = spawn('bash', ['-c', wrapper, 'test', SCRIPT, ...args], {
      env: {
        PATH: process.env.PATH,
        FAKE_BIN: shellPath(join(work, 'bin')),
        ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}),
        HOME: work,
        TMPDIR: shellPath(process.env.TMPDIR ?? tmpdir()),
        FAKE_AWS_LOG: shellPath(awsLog),
        BANK_BUILD_DIR: shellPath(buildDir),
        BANK_WEBSITE_REGION: 'us-east-1',
        BANK_FRONTEND_BUCKET: 'arcstone-test-bucket',
        BANK_CLOUDFRONT_ID: 'E2EXAMPLE',
        ...env,
      },
    });
    child.on('error', (error) => resolve({ code: -1, output: error.message }));
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => resolve({ code, output }));
  });
}

function awsCalls() {
  let text = '';
  try {
    text = readFileSync(awsLog, 'utf8');
  } catch {
    return [];
  }
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(SEP).filter((part, i, all) => i < all.length - 1));
}

const option = (call, name) => call[call.indexOf(name) + 1];

function writeBuild(extraFiles = {}) {
  rmSync(buildDir, { recursive: true, force: true });
  const files = {
    'index.html': '<app-root></app-root><script src="main-2DW4ILJ5.js"></script>',
    'main-2DW4ILJ5.js': 'main',
    'chunk-BKXp-kxn.js': 'chunk',
    'styles-WAB53NAK.css': 'body{}',
    'favicon.ico': 'icon',
    'images/logo.svg': '<svg/>',
    'release.json': `{"releaseId":"${RELEASE_ID}","commit":"8f0c24d1a2b3","builtAt":"20261223T174518Z"}\n`,
    ...extraFiles,
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(buildDir, path, '..'), { recursive: true });
    writeFileSync(join(buildDir, path), content);
  }
}

before(() => {
  work = mkdtempSync(join(tmpdir(), 'frontend-deploy-test-'));
  buildDir = join(work, 'browser');
  awsLog = join(work, 'aws.log');
  mkdirSync(join(work, 'bin'));
  writeFileSync(join(work, 'bin', 'aws'), FAKE_AWS);
  chmodSync(join(work, 'bin', 'aws'), 0o755);
});

after(() => rmSync(work, { recursive: true, force: true }));

beforeEach(() => {
  rmSync(awsLog, { force: true });
  writeBuild();
});

describe('website root', () => {
  for (const mode of ['preview', 'publish']) {
    it(mode + ' maps the browser contents to root keys and preserves artifacts', async () => {
      writeBuild({'index.html': '<base href="/">'});
      const {code, output} = await run(['website', mode]);
      assert.equal(code, 0, output);
      const calls = awsCalls().slice(2);
      assert.ok(calls.every(c => c[0] === 's3' && c[1] === 'cp'));
      const uploads = calls.filter(c => c[3] !== '-');
      assert.ok(uploads.every(c => c.includes('--dryrun') === (mode === 'preview')));
      assert.deepEqual(uploads.map(c => c[3]), [
        'chunk-BKXp-kxn.js', 'favicon.ico', 'images/logo.svg', 'main-2DW4ILJ5.js',
        'release.json', 'styles-WAB53NAK.css', 'index.html',
      ].map(path => 's3://alex-jenkins/' + path));
      assert.equal(option(uploads.at(-1), '--cache-control'), 'no-cache');
    });
  }
  it('checks every published key without writes and rejects stale assets', async () => {
    writeBuild({ 'index.html': '<base href="/">' });
    const verified = await run(['website', 'verify']);
    assert.equal(verified.code, 0, verified.output);
    const downloads = awsCalls().filter(([service]) => service === 's3');
    assert.equal(downloads.length, 7);
    assert.ok(downloads.every((call) => call[3] === '-'));
    const stale = await run(['website', 'verify'], { BAD_OBJECT: 's3://alex-jenkins/main-2DW4ILJ5.js' });
    assert.notEqual(stale.code, 0);
  });
  for (const env of [{ BANK_WEBSITE_REGION: 'us-east-2' }, { FAKE_SUFFIX: 'other.html' }]) {
    it('blocks publication on a website mismatch in ' + Object.keys(env)[0], async () => {
      writeBuild({ 'index.html': '<base href="/">' });
      const result = await run(['website', 'publish'], env);
      assert.notEqual(result.code, 0);
      assert.ok(awsCalls().length > 0);
      assert.ok(awsCalls().every(([service]) => service === 's3api'));
    });
  }
  it('rejects a non-root base before issuing AWS requests', async () => {
    const result = await run(['website','publish']);
    assert.notEqual(result.code, 0);
    assert.deepEqual(awsCalls(), []);
  });
});

describe('upload', () => {
  it('publishes each file under releases/<id>/ with an explicit MIME type and cache policy', async () => {
    const { code, output } = await run(['upload']);
    assert.equal(code, 0, output);

    const uploads = awsCalls().filter((call) => call[0] === 's3' && call[1] === 'cp');
    const byKey = Object.fromEntries(
      uploads.map((call) => [
        call[3].replace(`s3://arcstone-test-bucket/releases/${RELEASE_ID}/`, ''),
        [option(call, '--content-type'), option(call, '--cache-control')],
      ]),
    );
    const immutable = 'public, max-age=31536000, immutable';
    assert.deepEqual(byKey, {
      'index.html': ['text/html; charset=utf-8', 'no-cache'],
      'release.json': ['application/json; charset=utf-8', 'no-cache'],
      'main-2DW4ILJ5.js': ['text/javascript; charset=utf-8', immutable],
      'chunk-BKXp-kxn.js': ['text/javascript; charset=utf-8', immutable],
      'styles-WAB53NAK.css': ['text/css; charset=utf-8', immutable],
      'favicon.ico': ['image/x-icon', 'public, max-age=3600'],
      'images/logo.svg': ['image/svg+xml', 'public, max-age=3600'],
    });
    const indexUploads = uploads.filter((call) => call[3].endsWith('/index.html'));
    assert.equal(indexUploads.length, 1, 'index.html is uploaded once');
    assert.equal(uploads.at(-1), indexUploads[0], 'index.html is uploaded last');
  });

  it('uploads nothing when a file has no known MIME type', async () => {
    writeBuild({ 'main-2DW4ILJ5.js.map': '{}' });
    const { code, output } = await run(['upload']);
    assert.notEqual(code, 0);
    assert.match(output, /No MIME type is defined for 'main-2DW4ILJ5\.js\.map'/);
    assert.deepEqual(awsCalls(), []);
  });

  it('never overwrites an existing release', async () => {
    const { code, output } = await run(['upload'], { FAKE_HEAD_EXIT: '0' });
    assert.notEqual(code, 0);
    assert.match(output, /already exists/);
    assert.ok(!awsCalls().some((call) => call[1] === 'cp'));
  });
});

describe('activate (used by release and rollback)', () => {
  const keys = ['release.json', 'main-2DW4ILJ5.js', 'index.html', 'images/logo.svg']
    .map((path) => `releases/${RELEASE_ID}/${path}`)
    .join('\t');

  it('copies bundles first, index.html last, then waits for the cache refresh', async () => {
    const { code, output } = await run(['activate', RELEASE_ID], { FAKE_KEYS: keys });
    assert.equal(code, 0, output);

    const calls = awsCalls();
    const copies = calls.filter((call) => call[1] === 'cp');
    assert.deepEqual(
      copies.map((call) => call[3]),
      ['release.json', 'main-2DW4ILJ5.js', 'images/logo.svg', 'index.html'].map(
        (path) => `s3://arcstone-test-bucket/site/${path}`,
      ),
    );
    for (const copy of copies) {
      assert.equal(option(copy, '--metadata-directive'), 'REPLACE');
    }
    assert.equal(option(copies.at(-1), '--cache-control'), 'no-cache');

    const tail = calls.slice(-2).map((call) => `${call[0]} ${call[1]}`);
    assert.deepEqual(tail, ['cloudfront create-invalidation', 'cloudfront wait']);
    assert.equal(option(calls.at(-2), '--paths'), '/*');
    assert.equal(option(calls.at(-1), '--id'), 'I2EXAMPLE');
  });

  it('refuses a release that is missing or incomplete', async () => {
    const partial = `releases/${RELEASE_ID}/main-2DW4ILJ5.js`;
    const { code, output } = await run(['activate', RELEASE_ID], { FAKE_KEYS: partial });
    assert.notEqual(code, 0);
    assert.match(output, /not found or is incomplete/);
    assert.ok(!awsCalls().some((call) => call[1] === 'cp' || call[0] === 'cloudfront'));
  });

  for (const id of ['', '../site', 'latest', '20261223T174518Z-8F0C24D1A2B3']) {
    it(`rejects the release ID '${id}' before calling AWS`, async () => {
      const { code } = await run(['rollback', id]);
      assert.notEqual(code, 0);
      assert.deepEqual(awsCalls(), []);
    });
  }
});

describe('smoke', () => {
  const INDEX =
    '<!doctype html><html><head><script src="main-2DW4ILJ5.js" type="module"></script>' +
    '</head><body><app-root></app-root></body></html>';
  const USER = { username: 'smoke_customer', password: 'pa"ss\\word', role: 'CUSTOMER' };

  /**
   * Plays CloudFront + Spring Boot. errorPage imitates a CloudFront custom
   * error response that turns 403/404 into index.html, either as 200 or
   * keeping the original status.
   */
  function startServer({ errorPage = null } = {}) {
    const sessions = new Map();
    let next = 1;
    const server = createServer((req, res) => {
      const send = (status, type, body, headers = {}) => {
        if (errorPage && (status === 403 || status === 404)) {
          const pageStatus = errorPage === 'keep-status' ? status : 200;
          [status, type, body] = [pageStatus, 'text/html; charset=utf-8', INDEX];
        }
        res.writeHead(status, { 'Content-Type': type, ...headers });
        res.end(body);
      };
      const json = (status, value, headers) =>
        send(status, 'application/json', JSON.stringify(value), headers);
      const sessionId = /JSESSIONID=(\w+)/.exec(req.headers.cookie ?? '')?.[1];
      const session = sessions.get(sessionId);
      const tokenOk = session && req.headers['x-csrf-token'] === session.token;
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const path = req.url;
        if (path === '/api/auth/csrf') {
          let id = sessionId;
          if (!session) {
            id = `s${next++}`;
            sessions.set(id, {});
          }
          sessions.get(id).token = `t${next++}`;
          return json(
            200,
            { headerName: 'X-CSRF-TOKEN', token: sessions.get(id).token },
            { 'Set-Cookie': `JSESSIONID=${id}; Path=/; HttpOnly` },
          );
        }
        if (path === '/api/auth/login' && req.method === 'POST') {
          const credentials = JSON.parse(body);
          if (!tokenOk) return json(403, { code: 'CSRF' });
          if (credentials.username !== USER.username || credentials.password !== USER.password) {
            return json(401, { code: 'INVALID_CREDENTIALS' });
          }
          sessions.delete(sessionId);
          const id = `s${next++}`;
          sessions.set(id, { user: USER.username });
          return json(
            200,
            { userId: 7, username: USER.username, role: USER.role },
            { 'Set-Cookie': `JSESSIONID=${id}; Path=/; HttpOnly` },
          );
        }
        if (path === '/api/auth/me') {
          return session?.user
            ? json(200, { userId: 7, username: session.user, role: USER.role })
            : json(401, { code: 'AUTHENTICATION_REQUIRED' });
        }
        if (path === '/api/auth/logout' && req.method === 'POST') {
          if (!tokenOk) return json(403, { code: 'CSRF' });
          sessions.delete(sessionId);
          return send(204, 'text/plain', '');
        }
        if (path.startsWith('/api/')) return json(404, { code: 'NOT_FOUND' });
        if (path === '/release.json') {
          return json(200, { releaseId: RELEASE_ID }, { 'Cache-Control': 'no-cache' });
        }
        if (path === '/main-2DW4ILJ5.js') {
          return send(200, 'text/javascript; charset=utf-8', 'main', {
            'Cache-Control': 'public, max-age=31536000, immutable',
          });
        }
        if (!path.split('/').pop().includes('.')) {
          return send(200, 'text/html; charset=utf-8', INDEX, { 'Cache-Control': 'no-cache' });
        }
        return send(403, 'application/xml', '<Error>AccessDenied</Error>');
      });
    });
    return new Promise((resolve) =>
      server.listen(0, '127.0.0.1', () =>
        resolve({ server, url: `http://127.0.0.1:${server.address().port}` }),
      ),
    );
  }

  const smokeEnv = (url, extra = {}) => ({
    BANK_FRONTEND_URL: url,
    BANK_SMOKE_ALLOW_HTTP: '1',
    ...extra,
  });

  it('passes against a correctly configured site, including sign-in and sign-out', async () => {
    const { server, url } = await startServer();
    try {
      const { code, output } = await run(
        ['smoke', RELEASE_ID],
        smokeEnv(url, {
          BANK_SMOKE_USERNAME: USER.username,
          BANK_SMOKE_PASSWORD: USER.password,
          BANK_SMOKE_ROLE: 'CUSTOMER',
        }),
      );
      assert.equal(code, 0, output);
      assert.doesNotMatch(output, /FAIL/);
      for (const check of [
        /PASS {2}Direct link \/admin\/accounts\/42 serves the app/,
        /PASS {2}API errors stay API errors \(\/api\/auth\/me/,
        /PASS {2}API errors stay API errors \(logout without CSRF token: 403/,
        /PASS {2}Live release is 20261223T174518Z-8f0c24d1a2b3/,
        /PASS {2}Session restores from the cookie alone/,
        /PASS {2}Sign out with the refreshed CSRF token \(204\)/,
        /PASS {2}Signed-out session is rejected/,
      ]) {
        assert.match(output, check);
      }
      assert.doesNotMatch(output, /pa"ss/, 'the password is never printed');
    } finally {
      server.close();
    }
  });

  for (const errorPage of ['status-200', 'keep-status']) {
    it(`fails when CloudFront rewrites 403/404 to index.html (${errorPage})`, async () => {
      const { server, url } = await startServer({ errorPage });
      try {
        const { code, output } = await run(['smoke'], smokeEnv(url));
        assert.notEqual(code, 0);
        assert.match(output, /FAIL {2}API errors stay API errors \(logout without CSRF token/);
      } finally {
        server.close();
      }
    });
  }

  it('fails when a different release is live', async () => {
    const { server, url } = await startServer();
    try {
      const { code, output } = await run(['smoke', '20261224T090000Z-aaaaaaaaaaaa'], smokeEnv(url));
      assert.notEqual(code, 0);
      assert.match(output, /FAIL {2}Live release is 20261224T090000Z-aaaaaaaaaaaa/);
    } finally {
      server.close();
    }
  });

  it('requires an HTTPS address for real sites', async () => {
    const { code, output } = await run(['smoke'], {
      BANK_FRONTEND_URL: 'http://example.cloudfront.net',
    });
    assert.notEqual(code, 0);
    assert.match(output, /must start with https:\/\//);
  });
});
