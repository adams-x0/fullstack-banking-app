
/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/interceptors/error.interceptor.spec.ts
 *
 * A "spec" file is an automated test. It runs your code with made-up inputs and
 * checks the results, so you find out the interceptor broke without clicking
 * through the app. Nothing here talks to the real backend: Angular provides a
 * fake backend, and each test decides what the fake server answers.
 *
 * What these tests check:
 *   1. For HTTP 400, 401, 403, 404, 409, 500 and 503, the interceptor throws an
 *      ApiError, shows safe frontend text (never the server's text), and does
 *      not retry the POST.
 *   2. When a request opts into inline handling, the banner stays empty and the
 *      form still gets the field errors with safe text.
 *   3. The backend error codes INVALID_CREDENTIALS and AUTHENTICATION_REQUIRED
 *      are passed through, so authentication code can react to them.
 *   4. A network failure (status 0) shows the connectivity message.
 */

// HttpClient           : the class services use to make requests.
// HttpContext          : carries extra info (like our inline flag) on one request.
// provideHttpClient / withInterceptors : the same setup used in app.config.ts.
import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
// The fake backend tools:
//  - HttpTestingController: lets the test see requests and answer them by hand.
//  - provideHttpClientTesting: swaps the real network for that fake backend.
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
// TestBed builds a small throwaway Angular environment just for the test.
import { TestBed } from '@angular/core/testing';
// The code under test, and the things it works with.
import { ApiError } from '../models/api-error.model';
import { NotificationService } from '../services/notification.service';
import { errorInterceptor, HANDLE_ERROR_INLINE } from './error.interceptor';

// `describe` groups related tests under one name.
describe('errorInterceptor', () => {
  // Shared variables that every test uses. They are filled in by beforeEach.
  let http: HttpClient;
  let requests: HttpTestingController;
  let notifications: NotificationService;

  // `beforeEach` runs before EVERY test, so each test starts from a clean setup.
  beforeEach(() => {
    // Describe the mini Angular environment: the same HttpClient + interceptor
    // wiring as the real app, but with a fake backend underneath.
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        // This replaces the network backend with a test backend.
        provideHttpClientTesting(),
      ],
    });
    // Ask the environment for the objects the tests need.
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
  });

  // `afterEach` runs after every test. verify() fails the test if any request
  // was left unanswered or an unexpected one was made.
  afterEach(() => requests.verify());

  // A loop that creates one test per status code in the list.
  for (const status of [400, 401, 403, 404, 409, 500, 503]) {
    // `it` defines one test. The backticks let the name include the status.
    it(`shows safe text for HTTP ${status} and does not retry a POST`, () => {
      // Will hold the error the interceptor throws. `| undefined` because it is
      // empty until the callback below runs.
      let received: ApiError | undefined;
      // Make a POST request. subscribe's `error` callback runs if it fails, and
      // stores the thrown error in `received`.
      http.post('/api/test', {}).subscribe({ error: (error) => (received = error) });
      // expectOne finds the one pending POST to /api/test (and fails if there
      // isn't exactly one). flush answers it: first the fake response body,
      // then the status. A status of 400 or more counts as a failure.
      requests.expectOne({ method: 'POST', url: '/api/test' }).flush(
        // This body contains "Internal SQL details" on purpose, to prove that
        // the server's text never reaches the user.
        { code: 'UNKNOWN', message: 'Internal SQL details', fieldErrors: {} },
        { status, statusText: 'Request failed' },
      );

      // expect(actual).matcher(expected) is a check. If any check is false,
      // the test fails.
      // The thrown error is our ApiError type...
      expect(received).toBeInstanceOf(ApiError);
      // ...and it carries the HTTP status.
      expect(received?.status).toBe(status);
      // The banner text equals the error's message.
      expect(notifications.error()).toBe(received?.message);
      // The server's own text was NOT shown.
      expect(notifications.error()).not.toContain('Internal SQL details');
      // No second POST appeared, so the interceptor did not retry.
      requests.expectNone('/api/test');
    });
  }

  it('keeps validation fields available when a form handles the error inline', () => {
    let received: ApiError | undefined;
    // The third argument holds options. `context` attaches our flag, set to
    // true, which means "I'll handle this error myself, skip the banner".
    http.post('/api/auth/register', {}, {
      context: new HttpContext().set(HANDLE_ERROR_INLINE, true),
    }).subscribe({ error: (error) => (received = error) });

    // Answer with a 400 whose fieldErrors contains server text that must not
    // be shown.
    requests.expectOne('/api/auth/register').flush(
      {
        code: 'VALIDATION_FAILED',
        message: 'Invalid input',
        fieldErrors: { email: 'Backend-only details' },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    // The backend code is kept so the feature can react to it.
    expect(received?.code).toBe('VALIDATION_FAILED');
        // The field name is kept, but the text is the frontend's own copy, not
    // 'Backend-only details'.
    expect(received?.fieldErrors['email']).toBe('Enter a valid email address.');
    // The banner stayed empty because the request handled the error inline.
    expect(notifications.error()).toBeNull();
  });

  // Another loop: one test for each backend code the authentication code cares about.
  for (const code of ['INVALID_CREDENTIALS', 'AUTHENTICATION_REQUIRED']) {
    it(`preserves ${code} for authentication handling`, () => {
      let received: ApiError | undefined;
      http.get('/api/auth/test').subscribe({ error: (error) => (received = error) });
      // `{ code, ... }` is shorthand for `{ code: code, ... }`. Status 401 is
      // "Unauthorized".
      requests.expectOne('/api/auth/test').flush(
        { code, message: 'Server text', fieldErrors: {} },
        { status: 401, statusText: 'Unauthorized' },
      );

      // The code survives, so a wrong password and an expired session can be
      // told apart.
      expect(received?.code).toBe(code);
    });
  }

  it('shows a connectivity message for a network failure', () => {
    let received: ApiError | undefined;
    http.get('/api/auth/me').subscribe({ error: (error) => (received = error) });

    // .error(...) simulates "no response at all" (offline, server unreachable)
    // instead of answering with a status. Angular reports that as status 0.
    requests.expectOne('/api/auth/me').error(new ProgressEvent('error'));

    expect(received?.status).toBe(0);
    // toContain checks that the text includes this phrase.
    expect(notifications.error()).toContain('Could not reach the server');
  });
});