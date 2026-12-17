/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the AccessDenied component's test (access-denied.spec.ts), next to
 * access-denied.ts. The name must end in ".spec.ts" (with a dot), or Angular's
 * test setup won't treat it as a test.
 *
 * These tests draw the real AccessDenied page and check what it offers for each
 * kind of visitor. SessionService is replaced by a fake whose "role" and
 * "signed in" state each test can change, so no backend is involved.
 *
 * What they check:
 *   1. The page shows the 403 code, the heading and the permission message.
 *   2. Each known role (CUSTOMER, EMPLOYEE, ADMIN) gets a link to its own
 *      dashboard, and nobody is signed out by merely viewing the page.
 *   3. A visitor who isn't signed in gets a link to the login page.
 *   4. A signed-in user whose role is missing or unknown gets no link, only a
 *      "Log Out" button, and logout runs only when they click it.
 *   5. If logging out fails, the page shows a safe message and never leaks the
 *      raw error text.
 */

// signal: creates a reactive value. Here it stands in for the session's state.
import { signal } from '@angular/core';
// ComponentFixture: a wrapper around a component drawn in a test.
// TestBed         : builds a small throwaway Angular environment for the test.
import { ComponentFixture, TestBed } from '@angular/core/testing';
// provideRouter([]): sets up routing with no routes, so [routerLink] works in the test.
import { provideRouter } from '@angular/router';
// vi: Vitest's toolbox. vi.fn() makes a fake function that records its calls.
import { vi } from 'vitest';
// The real service's class is only used as the "name" to replace with a fake.
import { SessionService } from '../../../../core/services/session.service';
import { AccessDenied } from './access-denied';

// `describe` groups related tests under one name.
describe('AccessDenied', () => {
  // Shared variables that every test uses. beforeEach fills them in.
  // The fixture controls the component; `root` is its HTML element, which lets
  // the tests read what is on the page.
  let fixture: ComponentFixture<AccessDenied>;
  let root: HTMLElement;

  // The fake session's state. Each test changes these to act out a situation.
  // Accept any string here so the test can simulate an unexpected API role.
  const role = signal<string | null>(null);
  const isAuthenticated = signal(false);
  // A fake logout function that records its calls. `() => Promise<void>` is its
  // shape: no arguments, and it returns a Promise (a value that arrives later).
  const logout = vi.fn<() => Promise<void>>();
  const logoutError = signal<string | null>(null);

  // `beforeEach` runs before EVERY test, so each test starts from a clean setup.
  beforeEach(async () => {
    // Back to "nobody signed in".
    role.set(null);
    logoutError.set(null);
    isAuthenticated.set(false);
    // Forget calls from the previous test, then make logout succeed by default.
    logout.mockReset();
    logout.mockResolvedValue(undefined);

    // Describe the mini Angular environment.
    await TestBed.configureTestingModule({
      // The component under test (a standalone component goes in `imports`).
      imports: [AccessDenied],
      providers: [
        provideRouter([]),
        // Whenever the component asks for SessionService, give it this fake
        // object, which has just the three members the component uses.
        {
          provide: SessionService,
          useValue: { role, isAuthenticated, logout, logoutError },
        },
      ],
    }).compileComponents();

    // Draw the component, keep a handle on its HTML, and run the first update.
    fixture = TestBed.createComponent(AccessDenied);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  // `it` defines one test. Its name says what should be true.
  it('shows the 403 heading and a friendly permission message', () => {
    // expect(actual).matcher(expected) is a check. If any check is false, the
    // test fails. `?.` safely reads a value that might not exist, and `.trim()`
    // removes spaces around the text.
    expect(root.textContent).not.toContain('>');
    expect(root.querySelector('.error-code')?.textContent?.trim()).toBe('403');
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Access Denied');
    // The shared message component draws its text inside an element with role="alert".
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'You do not have permission',
    );
  });

  // Use literal URLs so a mistake in ROLE_HOME would make the test fail.
  // `it.each` runs the same test once for each row below. In the test name, %s
  // is replaced by the row's first value.
  it.each([
    ['CUSTOMER', '/customer/dashboard'],
    ['EMPLOYEE', '/employee/dashboard'],
    ['ADMIN', '/admin/dashboard'],
  ])('links %s to their dashboard and preserves the session', (userRole, url) => {
    // Pretend this role is signed in, then redraw the page.
    role.set(userRole);
    isAuthenticated.set(true);
    fixture.detectChanges();

    // The first link on the page should be the dashboard link for that role.
    const link = root.querySelector('a');
    expect(link?.textContent?.trim()).toBe('Return to Dashboard');
    expect(link?.getAttribute('href')).toBe(url);
    // "Preserves the session": viewing this page must not have signed anyone out.
    expect(logout).not.toHaveBeenCalled();
  });

  it('offers a login link when there is no authenticated user', () => {
    // Nothing to set up: beforeEach already made nobody signed in.
    const link = root.querySelector('a');
    expect(link?.textContent?.trim()).toBe('Return to Login');
    expect(link?.getAttribute('href')).toBe('/login');
    expect(logout).not.toHaveBeenCalled();
  });

  // Two cases: a missing role (null) and a role the app doesn't know.
  it.each([null, 'UNKNOWN_ROLE'])(
    'offers explicit logout when an authenticated user has role %s',
    // `async` lets this test pause with `await` for work that finishes later.
    async (userRole) => {
      role.set(userRole);
      isAuthenticated.set(true);
      fixture.detectChanges();

      // Rendering the view must never sign the user out on its own.
      // No dashboard link, and logout has not been called.
      expect(root.querySelector('a')).toBeNull();
      expect(logout).not.toHaveBeenCalled();

      // The "Log Out" button is there. Clicking it is what runs logout.
      const button = root.querySelector<HTMLButtonElement>('button')!;
      expect(button.textContent?.trim()).toBe('Log Out');
      button.click();
      // Wait until the component has finished reacting to the click.
      await fixture.whenStable();

      expect(logout).toHaveBeenCalledTimes(1);
    },
  );

  it('shows safe feedback if the session recovery action rejects', async () => {
    // A signed-in user with no role sees the recovery button.
    isAuthenticated.set(true);
    // Make the NEXT call to logout fail, with an error carrying technical text.
    logout.mockRejectedValueOnce(new Error('Internal details'));
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    // Redraw so the failure message appears on the page.
    fixture.detectChanges();

    // The page shows the safe sentence...
    expect(root.textContent).toContain('Could not complete the sign-out flow.');
    // ...and never the raw error text.
    expect(root.textContent).not.toContain('Internal details');
  });

  it('shows the session service message when backend logout is unconfirmed', async () => {
    isAuthenticated.set(true);
    role.set('UNKNOWN_ROLE');

    // The real service reports this failure through its signal and resolves
    // the logout call. The page should display the message in that case.
    logout.mockImplementationOnce(async () => {
      logoutError.set('We couldn’t confirm that your session ended.');
    });

    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button')!.click();

    await fixture.whenStable();
    fixture.detectChanges();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('We couldn’t confirm that your session ended.');
  });
});
