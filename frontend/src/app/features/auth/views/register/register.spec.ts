/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the Register component's test (register.spec.ts), next to register.ts.
 *
 * These tests draw the real Register page in a test environment, type into its
 * inputs, submit the form, and check what appears on screen. The backend is
 * replaced by a fake AuthService, so each test decides what the "server" answers.
 *
 * What they check:
 *   1. An empty form shows "Enter your ..." messages and sends nothing.
 *   2. A valid form sends exactly the typed values, then shows the success
 *      message and a link to the login page.
 *   3. While a request is running, the button is disabled and a second submit
 *      is ignored.
 *   4. A duplicate username (a business error) shows as a form-level message.
 *   5. A backend validation error appears beside the matching field, linked to
 *      the input for screen readers, and disappears when the user edits that field.
 */

// ComponentFixture: a wrapper around a component drawn in a test.
// TestBed         : builds a small throwaway Angular environment for the test.
import { ComponentFixture, TestBed } from '@angular/core/testing';
// provideRouter([]): sets up routing with no routes, so [routerLink] works in the test.
import { provideRouter } from '@angular/router';
// RxJS helpers to make fake server answers:
//  - of        : a stream that instantly gives one value (a success).
//  - Subject   : a stream you control by hand, so a request can stay "pending".
//  - throwError: a stream that instantly fails (an error).
import { of, Subject, throwError } from 'rxjs';
// vi: Vitest's toolbox. vi.fn() makes a fake function that records its calls.
import { vi } from 'vitest';
import { ApiError } from '../../../../core/models/api-error.model';
import {
  AuthService,
  type RegisterRequest,
  type RegisterResponse,
} from '../../../../core/services/auth.service';
import { Register } from './register';

// `describe` groups related tests under one name.
describe('Register', () => {
  // Shared variables that every test uses. beforeEach fills them in.
  // The fixture controls the component; `root` is its HTML element, which lets
  // the tests read what is on the page.
  let fixture: ComponentFixture<Register>;
  let root: HTMLElement;

  // A fake version of AuthService.register. It records how it was called and
  // returns whatever each test tells it to. `<AuthService['register']>` gives
  // it the same shape as the real method.
  const register = vi.fn<AuthService['register']>();

  // The values a user would type into a correct form.
  const validRequest: RegisterRequest = {
    username: 'test-customer',
    firstName: 'Test',
    lastName: 'Customer',
    email: 'customer@example.com',
    password: 'Example123',
  };

  const registered: RegisterResponse = {
    userId: 7,
    username: validRequest.username,
    firstName: validRequest.firstName,
    lastName: validRequest.lastName,
    email: validRequest.email,
    role: 'CUSTOMER',
    createdAt: '2026-01-01T00:00:00',
  };

  // `beforeEach` runs before EVERY test, so each test starts from a clean setup.
  beforeEach(async () => {
    // Forget calls and answers left over from the previous test.
    register.mockReset();

    // Describe the mini Angular environment.
    await TestBed.configureTestingModule({
      // The component under test (a standalone component goes in `imports`).
      imports: [Register],
      providers: [
        provideRouter([]),
        // Whenever Register asks for AuthService, give it this fake instead,
        // which only has the one method the component uses.
        { provide: AuthService, useValue: { register } },
      ],
    }).compileComponents();

    // Draw the component, keep a handle on its HTML, and run the first update.
    fixture = TestBed.createComponent(Register);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  // Helper: types the valid values into all five inputs.
  function fillValidForm(): void {
    // Object.entries gives [name, value] pairs, e.g. ['email', 'customer@...'].
    for (const [field, value] of Object.entries(validRequest)) {
      // Find the input by its id (the template builds ids like register-email).
      // The `!` says "I'm sure it exists".
      const input = root.querySelector<HTMLInputElement>(`#register-${field}`)!;
      input.value = value;

      // Angular's form control updates when the input event fires.
      // Setting .value alone is not enough; the event tells Angular about it.
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
        // Let Angular redraw the page with the new state.
    fixture.detectChanges();
  }

  // Helper: submits the form like a user pressing the button.
  function submitForm(): void {
    root.querySelector('form')!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
  }

  // `it` defines one test. Its name says what should be true.
  it('shows required-field messages without calling the API when the form is empty', () => {
        // Submit without typing anything.
    submitForm();

    // expect(actual).matcher(expected) is a check. If any check is false, the
    // test fails. The fake API must not have been called...
    expect(register).not.toHaveBeenCalled();
    // ...and the page must show these messages.
    expect(root.textContent).toContain('Enter your username.');
    expect(root.textContent).toContain('Enter your password.');
  });

  it('sends valid fields and offers a sign-in link after registration', () => {
    // The fake server accepts the registration.
    register.mockReturnValue(of(registered));

    fillValidForm();
    submitForm();

          // The API was called exactly once, with exactly the typed values.

    expect(register).toHaveBeenCalledExactlyOnceWith(validRequest);
        // The success message is on the page...
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Account created.');
    // ...and the first link on the page goes to the login URL.
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/login');
  });

  it('prevents a second submission while the first request is pending', () => {
    // A Subject never answers until the test says so, so the request stays pending.
    const response = new Subject<RegisterResponse>();
    register.mockReturnValue(response);

    fillValidForm();
    submitForm();

    // While waiting, the submit button is disabled...
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    // ...and submitting again does nothing: still just one API call.
    submitForm();
    expect(register).toHaveBeenCalledTimes(1);

    // Now let the fake server answer: send a value, then finish.
    response.next(registered);
    response.complete();
    fixture.detectChanges();

    expect(root.querySelector('[role="status"]')?.textContent).toContain('Account created.');
  });

  it('shows a duplicate username as a form-level error', () => {
    // The fake server rejects the registration with the error the real
    // interceptor would produce: status 409, code USERNAME_TAKEN.
    register.mockReturnValue(
      throwError(() => new ApiError(409, 'USERNAME_TAKEN', 'That username is already taken.')),
    );

    fillValidForm();
    submitForm();

    // The message appears in the shared message component, at the top of the form.
    expect(root.querySelector('app-error-message')?.textContent).toContain('That username is already taken.');
        // The success message must NOT be on the page.
    expect(root.querySelector('[role="status"]')).toBeNull();
  });

  it('shows backend validation beside the matching field and clears it on edit', () => {
    // A 400 error that also names a problem field. The fourth argument is
    // `fieldErrors`: field name -> message.
    register.mockReturnValue(
      throwError(
        () =>
          new ApiError(400, 'VALIDATION_FAILED', 'Please check your input.', {
            email: 'Enter a valid email address.',
          }),
      ),
    );

    fillValidForm();
    submitForm();

    // The email input points (aria-describedby) at its message element, and that
    // element contains the backend's message.
    const email = root.querySelector<HTMLInputElement>('#register-email')!;
    expect(email.getAttribute('aria-describedby')).toBe('register-email-error');
    expect(root.querySelector('#register-email-error')?.textContent).toContain('Enter a valid email address.');

    // The user edits the email field...
    email.value = 'updated@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    // ...so the old backend message no longer applies and the link is removed.
    expect(email.hasAttribute('aria-describedby')).toBe(false);
  });
});