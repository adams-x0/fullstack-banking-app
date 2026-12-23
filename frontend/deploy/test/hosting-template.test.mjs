// Checks the CloudFormation template for BANK-73 hosting rules and runs the
// SPA fallback CloudFront Function exactly as it is written in the template.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const template = readFileSync(
  new URL('../cloudformation/frontend-hosting.yml', import.meta.url),
  'utf8',
);
const lines = template.split(/\r?\n/);

const indentOf = (line) => line.length - line.trimStart().length;

/** Returns the lines nested under the first line containing `marker`. */
function blockUnder(marker) {
  const start = lines.findIndex((line) => line.includes(marker));
  assert.notEqual(start, -1, `template contains ${marker}`);
  const indent = indentOf(lines[start]);
  const block = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== '' && indentOf(line) <= indent) break;
    block.push(line);
  }
  return block;
}

function loadSpaFallback() {
  const code = blockUnder('FunctionCode: |');
  const indent = Math.min(...code.filter((l) => l.trim()).map(indentOf));
  const source = code.map((l) => l.slice(indent)).join('\n');
  return new Function(`${source}\nreturn handler;`)();
}

const MANAGED_CACHING_DISABLED = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const MANAGED_ALL_VIEWER_EXCEPT_HOST = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';

describe('SPA fallback CloudFront Function', () => {
  const handler = loadSpaFallback();
  const route = (uri) => handler({ request: { uri, method: 'GET' } }).uri;

  for (const uri of ['/', '/login', '/admin/accounts/42', '/customer/dashboard', '/accounts/']) {
    it(`serves index.html for the Angular route ${uri}`, () => {
      assert.equal(route(uri), '/index.html');
    });
  }

  for (const uri of [
    '/main-2DW4ILJ5.js',
    '/chunk-BKXp-kxn.js',
    '/styles-WAB53NAK.css',
    '/images/logo.svg',
    '/favicon.ico',
    '/release.json',
    '/missing-file.js',
  ]) {
    it(`leaves the file request ${uri} unchanged`, () => {
      assert.equal(route(uri), uri);
    });
  }
});

describe('frontend-hosting.yml', () => {
  it('requires TLS on the backend origin', () => {
    const origin = blockUnder('CustomOriginConfig:').join('\n');
    assert.match(origin, /HTTPSPort: !Ref BackendOriginPort/);
    assert.match(origin, /OriginProtocolPolicy: https-only/);
  });

  it('never rewrites errors to index.html for the whole distribution', () => {
    assert.doesNotMatch(template, /^\s*CustomErrorResponses:/m);
  });

  it('forwards /api/* to the backend uncached, with every method, cookies and headers', () => {
    const api = blockUnder('- PathPattern: /api/*').join('\n');
    assert.match(api, /TargetOriginId: backend-ec2/);
    assert.match(api, new RegExp(`CachePolicyId: ${MANAGED_CACHING_DISABLED}`));
    assert.match(api, new RegExp(`OriginRequestPolicyId: ${MANAGED_ALL_VIEWER_EXCEPT_HOST}`));
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      assert.match(api, new RegExp(`AllowedMethods: \\[.*\\b${method}\\b.*\\]`));
    }
    assert.match(api, /ViewerProtocolPolicy: https-only/);
  });

  it('runs the SPA fallback on the app behavior only', () => {
    const app = blockUnder('DefaultCacheBehavior:').join('\n');
    assert.match(app, /TargetOriginId: frontend-s3/);
    assert.match(app, /ViewerProtocolPolicy: redirect-to-https/);
    assert.match(app, /SpaFallbackFunction/);
    assert.doesNotMatch(blockUnder('- PathPattern: /api/*').join('\n'), /FunctionAssociations/);
  });

  it('keeps the bucket private and lets CloudFront read only the live site', () => {
    const bucket = blockUnder('PublicAccessBlockConfiguration:').join('\n');
    for (const setting of [
      'BlockPublicAcls',
      'BlockPublicPolicy',
      'IgnorePublicAcls',
      'RestrictPublicBuckets',
    ]) {
      assert.match(bucket, new RegExp(`${setting}: true`));
    }
    assert.match(template, /OriginPath: \/site\n/);
    assert.match(template, /OriginAccessControlId: !GetAtt FrontendOriginAccessControl\.Id/);
    const policy = blockUnder('Sid: AllowThisDistributionToReadLiveSite').join('\n');
    assert.match(policy, /Action: s3:GetObject\n/);
    assert.match(policy, /Resource: !Sub '\$\{FrontendBucket\.Arn\}\/site\/\*'/);
    assert.match(policy, /AWS:SourceArn: .*distribution\/\$\{FrontendDistribution\}/);
  });
});

describe('frontend-deployer-policy.json', () => {
  const policy = JSON.parse(
    readFileSync(new URL('../iam/frontend-deployer-policy.json', import.meta.url), 'utf8'),
  );
  const actions = policy.Statement.flatMap((s) => [s.Action].flat());

  it('grants only what the release script uses', () => {
    assert.deepEqual([...actions].sort(), [
      'cloudfront:CreateInvalidation',
      'cloudfront:GetInvalidation',
      's3:GetObject',
      's3:ListBucket',
      's3:PutObject',
    ]);
  });

  it('cannot delete releases or use wildcards', () => {
    assert.ok(actions.every((action) => !action.includes('*') && !/Delete/.test(action)));
    const resources = policy.Statement.flatMap((s) => [s.Resource].flat());
    assert.ok(resources.every((resource) => resource !== '*'));
  });
});
