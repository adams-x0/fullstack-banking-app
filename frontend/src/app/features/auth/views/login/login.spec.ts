import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NEVER, of } from 'rxjs';
import { vi } from 'vitest';
import type { UserRole } from '../../../../core/models/user-role.model';
import { AuthService } from '../../../../core/services/auth.service';
import { SessionService } from '../../../../core/services/session.service';
import { Login } from './login';

describe('Login navigation', () => {
    const login = vi.fn<AuthService['login']>();
    const loginHelper = vi.fn<SessionService['loginHelper']>();

    beforeEach(() => {
        login.mockReset();
        loginHelper.mockReset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function createLoginPage(
        role: UserRole,
        returnUrl: string | null,
    ): ComponentFixture<Login> {
        // Stand in for the authenticated user returned by Spring Boot.
        login.mockReturnValue(of({ userId: 7, username: 'test-user', role }));

        TestBed.configureTestingModule({
            imports: [Login],
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { login } },
                { provide: SessionService, useValue: { loginHelper } },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        // This is the same query parameter the auth guard sets when
                        // it redirects a signed-out visitor to the login page.
                        snapshot: {
                            queryParamMap: convertToParamMap(
                                returnUrl === null ? {} : { returnUrl },
                            ),
                        },
                    },
                },
            ],
        });

        const fixture = TestBed.createComponent(Login);
        fixture.detectChanges();
        return fixture;
    }

    function submitCredentials(fixture: ComponentFixture<Login>): void {
        const root: HTMLElement = fixture.nativeElement;

        const username = root.querySelector<HTMLInputElement>('#login-username')!;
        const password = root.querySelector<HTMLInputElement>('#login-password')!;

        // Assigning input.value alone doesn't notify Angular's form controls.
        username.value = 'test-user';
        username.dispatchEvent(new Event('input', { bubbles: true }));
        password.value = 'Example123';
        password.dispatchEvent(new Event('input', { bubbles: true }));

        root.querySelector('form')!.dispatchEvent(
            new Event('submit', { bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();
    }

    it('offers registration without submitting credentials and pauses navigation during sign-in', () => {
        const fixture = createLoginPage('CUSTOMER', '/customer/accounts');
        const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(link.textContent?.trim()).toBe('Create Account');
        expect(link.getAttribute('href')).toBe('/register');
        expect(login).not.toHaveBeenCalled();

        login.mockReturnValue(NEVER);
        submitCredentials(fixture);
        expect(link.hasAttribute('href')).toBe(false);
        expect(link.getAttribute('aria-disabled')).toBe('true');
    });

    const cases: ReadonlyArray<{
        description: string;
        role: UserRole;
        returnUrl: string | null;
        expectedUrl: string;
    }> = [
            {
                description: 'opens the customer dashboard when there is no returnUrl',
                role: 'CUSTOMER',
                returnUrl: null,
                expectedUrl: '/customer/dashboard',
            },
            {
                description: 'opens the employee dashboard when there is no returnUrl',
                role: 'EMPLOYEE',
                returnUrl: null,
                expectedUrl: '/employee/dashboard',
            },
            {
                description: 'opens the admin dashboard when there is no returnUrl',
                role: 'ADMIN',
                returnUrl: null,
                expectedUrl: '/admin/dashboard',
            },
            {
                description: 'preserves the query and fragment on an allowed customer route',
                role: 'CUSTOMER',
                returnUrl: '/customer/accounts?tab=active#details',
                expectedUrl: '/customer/accounts?tab=active#details',
            },
            {
                description: 'accepts a registered admin account detail route',
                role: 'ADMIN',
                returnUrl: '/admin/accounts/123',
                expectedUrl: '/admin/accounts/123',
            },
            {
                description: 'falls back when a customer requests an admin route',
                role: 'CUSTOMER',
                returnUrl: '/admin/accounts',
                expectedUrl: '/customer/dashboard',
            },
            {
                description: 'falls back when an admin requests an unregistered detail route',
                role: 'ADMIN',
                returnUrl: '/admin/customers/123',
                expectedUrl: '/admin/dashboard',
            },
            {
                description: 'rejects an absolute external URL',
                role: 'CUSTOMER',
                returnUrl: 'https://example.com/customer/accounts',
                expectedUrl: '/customer/dashboard',
            },
            {
                description: 'rejects a protocol-relative external URL',
                role: 'CUSTOMER',
                returnUrl: '//example.com/customer/accounts',
                expectedUrl: '/customer/dashboard',
            },
            {
                description: 'falls back when the destination is the login page',
                role: 'CUSTOMER',
                returnUrl: '/login',
                expectedUrl: '/customer/dashboard',
            },
        ];

    it.each(cases)('$description', ({ role, returnUrl, expectedUrl }) => {
        const fixture = createLoginPage(role, returnUrl);
        const router = TestBed.inject(Router);

        // Keep Angular's parseUrl behavior. Stop only the final navigation so
        // the test can inspect what the login component asked the router to do.
        const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

        submitCredentials(fixture);

        expect(login).toHaveBeenCalledExactlyOnceWith('test-user', 'Example123');
        expect(loginHelper).toHaveBeenCalledExactlyOnceWith({ userId: 7, username: 'test-user', role });
        expect(loginHelper).toHaveBeenCalledBefore(navigate);
        expect(fixture.nativeElement.querySelector('#login-password').value).toBe('');
        expect(navigate).toHaveBeenCalledTimes(1);

        const [destination, options] = navigate.mock.calls[0]!;

        // Default destinations are strings. Validated return URLs are UrlTrees.
        // Compare both as URLs so the query string and fragment are checked too.
        const actualUrl =
            typeof destination === 'string' ? destination : router.serializeUrl(destination);

        expect(actualUrl).toBe(expectedUrl);
        expect(options).toEqual({ replaceUrl: true });
    });

    it('rejects an unknown role before creating a session or navigating', () => {
        const fixture = createLoginPage('CUSTOMER', '/customer/accounts');
        login.mockReturnValue(of({ userId: 7, username: 'test-user', role: 'UNKNOWN' }));
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

        submitCredentials(fixture);

        expect(loginHelper).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
        expect(fixture.nativeElement.textContent).toContain('role could not be recognized');
    });
});
