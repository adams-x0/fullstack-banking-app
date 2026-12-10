
/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/interceptors/csrf.interceptor.spec.ts
 *
 * An automated test for the whole CSRF chain working together:
 * csrfInterceptor + CsrfTokenService + AuthService.login().
 *
 * It replays a real login against a fake backend and checks, step by step:
 *   1. The login POST waits until the first token request (GET) has finished.
 *   2. The login POST carries that first token ('before-login').
 *   3. After a successful login there is exactly ONE refresh of the token.
 *   4. Later write requests reuse the refreshed token ('after-login') and do
 *      NOT fetch it again.
 *
 * Nothing talks to the real backend. The test plays the part of the server and
 * answers each request by hand.
 */

// HttpClient / provideHttpClient / withInterceptors: the same HTTP setup the
// real app uses in app.config.ts.
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
// The fake backend tools:
//  - HttpTestingController: lets the test see requests and answer them by hand.
//  - provideHttpClientTesting: swaps the real network for that fake backend.
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
// TestBed builds a small throwaway Angular environment just for the test.
import { TestBed } from '@angular/core/testing';
// The code under test.
import { AuthService, AuthUser } from '../services/auth.service';
import { csrfInterceptor } from './csrf.interceptor';
import { errorInterceptor } from './error.interceptor';

// `describe` groups related tests under one name.
describe('CSRF token reuse after login', () => {
  // Shared variables that every test uses. beforeEach fills them in.
  let auth: AuthService;
  let http: HttpClient;
  let requests: HttpTestingController;

  // `beforeEach` runs before EVERY test, so each test starts from a clean setup.
  beforeEach(() => {
    // Describe the mini Angular environment: the same interceptors, in the same
    // order as the real app, on top of a fake backend.
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        // Register this second so it replaces the real network backend.
        // It also replaces HttpBackend, which CsrfTokenService uses to skip the
        // interceptors. That is why the token requests (GET /api/auth/csrf) show
        // up in `requests` below even though they bypass the interceptors.
        provideHttpClientTesting(),
      ],
    });

    // Ask the environment for the objects the test needs. Services are created
    // with all their dependencies filled in automatically.
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });

  // `afterEach` runs after every test. verify() fails the test if any request
  // was left unanswered or an unexpected one was made.
  afterEach(() => requests.verify());

  // `it` defines one test. Its name says what should be true.
  it('refreshes once after login and reuses the new token for later writes', () => {
    // The fake server's answer for the login.
    const user: AuthUser = { userId: 1, username: 'test-user', role: 'CUSTOMER' };

    // Will hold the user that login() delivers. `| undefined` because it is
    // empty until the callback below runs.
    let signedInUser: AuthUser | undefined;

    // Start the login. subscribe's callback receives the successful result.
    auth.login('test-user', 'test-password').subscribe((response) => {
      signedInUser = response;
    });

    // The login POST waits until the first token GET finishes.
    // expectNone checks that NO such request is pending right now.
    requests.expectNone('/api/auth/login');

    // expectOne finds exactly one pending request matching this (and fails
    // otherwise). flush answers it with the given body. Here the fake server
    // hands out the pre-login token. Answering runs the waiting code
    // immediately, so the login POST is sent as soon as this line finishes.
    requests.expectOne({ method: 'GET', url: '/api/auth/csrf' }).flush({
      headerName: 'X-CSRF-TOKEN',
      token: 'before-login',
    });

    // Now the login POST should be pending. Keep the handle so we can look at
    // the request and answer it.
    const login = requests.expectOne({ method: 'POST', url: '/api/auth/login' });

    // expect(actual).matcher(expected) is a check. If any check is false, the
    // test fails. The login POST must carry the first token in its header.
    expect(login.request.headers.get('X-CSRF-TOKEN')).toBe('before-login');

    // Answer the login with the user. AuthService now clears its saved token
    // and asks for a new one.
    login.flush(user);

    // Successful login triggers exactly one token refresh.
    // Answer it with the post-login token.
    requests.expectOne({ method: 'GET', url: '/api/auth/csrf' }).flush({
      headerName: 'X-CSRF-TOKEN',
      token: 'after-login',
    });

    // login() delivered the user to the subscriber.
    // toEqual compares contents, not whether it is the same object.
    expect(signedInUser).toEqual(user);

    // These are fake endpoints. Both writes should use the same cached token.
    // The loop runs the same steps once for each URL.
    for (const url of ['/api/test/first-write', '/api/test/second-write']) {
      // Make a write request. subscribe() with no arguments just starts it.
      http.post(url, {}).subscribe();

      // The token is cached, so there must be NO new token request.
      requests.expectNone('/api/auth/csrf');

      // The write itself is pending, and it carries the refreshed token.
      const write = requests.expectOne({ method: 'POST', url });
      expect(write.request.headers.get('X-CSRF-TOKEN')).toBe('after-login');

      // Answer it so nothing is left pending when verify() runs.
      write.flush({});
    }
  });
});