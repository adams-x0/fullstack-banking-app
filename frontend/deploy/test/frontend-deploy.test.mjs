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

const SCRIPT = fileURLToPath(new URL('../frontend-deploy.sh', import.meta.url));
const RELEASE_ID = '20261223T174518Z-8f0c24d1a2b3';
const SEP = '\x1f';

const FAKE_AWS = `#!/usr/bin/env bash
{ printf '%s${SEP}' "$@"; printf '\\n'; } >> "$FAKE_AWS_LOG"
case "$1 $2" in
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
    const child = spawn('bash', [SCRIPT, ...args], {
      env: {
        PATH: `${join(work, 'bin')}:${process.env.PATH}`,
        HOME: work,
        TMPDIR: process.env.TMPDIR ?? tmpdir(),
        FAKE_AWS_LOG: awsLog,
        BANK_BUILD_DIR: buildDir,
        BANK_FRONTEND_BUCKET: 'arcstone-test-bucket',
        BANK_CLOUDFRONT_ID: 'E2EXAMPLE',
        ...env,
      },
    });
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
