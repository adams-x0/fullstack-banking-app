import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { ApiError } from '../../core/models/api-error.model';
import type { SessionUser } from '../../core/models/session-user.model';
import { AuthService } from '../../core/services/auth.service';
import { SessionService } from '../../core/services/session.service';
import { DashboardLayout } from './dashboard-layout';

const customer: SessionUser = {
  userId: 2,
  username: 'jdoe',
  role: 'CUSTOMER',
};

@Component({
  selector: 'app-test-dashboard-child',
  template: '<h1>Test child view</h1>',
})
class TestChildView {}

@Component({
  imports: [DashboardLayout],
  template: `
    <app-dashboard-layout brandName="Demo bank">
      <nav dashboard-navigation aria-label="Dashboard">
        <a href="/test">Test link</a>
      </nav>
    </app-dashboard-layout>
  `,
})
class TestDashboardHost {}

describe('DashboardLayout', () => {
  function setupSignedInShell(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'test',
            component: TestDashboardHost,
            children: [{ path: 'child', component: TestChildView }],
          },
        ]),
      ],
    });

    // The dashboard only renders its protected outlet for a signed-in user.
    TestBed.inject(SessionService).setUser(customer);
  }

  it('hides the dashboard immediately when leaving the document', () => {
    const fixture = TestBed.createComponent(DashboardLayout);
    fixture.detectChanges();
    const dashboard: HTMLElement = fixture.nativeElement;

    window.dispatchEvent(new Event('pagehide'));

    // No additional Angular render should be needed to hide the dashboard.
    expect(dashboard.style.display).toBe('none');
  });

  it('leaves the dashboard visible on an ordinary page show', () => {
    const fixture = TestBed.createComponent(DashboardLayout);
    fixture.detectChanges();
    const dashboard: HTMLElement = fixture.nativeElement;

    // An ordinary load also fires pageshow. Only a cached restore needs recovery.
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));

    expect(dashboard.style.display).toBe('');
  });

  it('renders the shell and moves focus to main without changing the URL', () => {
    setupSignedInShell();

    const fixture = TestBed.createComponent(DashboardLayout);
    fixture.componentRef.setInput('brandName', 'Demo bank');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const main = root.querySelector('main')!;
    const skipLink = root.querySelector<HTMLAnchorElement>('a.skip-link')!;

    expect(fixture.componentInstance).toBeInstanceOf(DashboardLayout);
    expect(root.querySelector('header')?.textContent).toContain('Demo bank');
    expect(main.querySelector('router-outlet')).not.toBeNull();
    expect(main.tabIndex).toBe(-1);
    expect(skipLink.getAttribute('href')).toBe('#' + main.id);
    expect(skipLink.textContent?.trim()).toBe('Skip to main content');

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    skipLink.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main);
  });

  it('renders a routed child inside the main landmark', async () => {
    setupSignedInShell();

    const harness = await RouterTestingHarness.create('/test/child');
    const root = harness.routeNativeElement!;

    expect(root.querySelector('main h1')?.textContent).toBe('Test child view');
    expect(root.querySelector('header nav')?.getAttribute('aria-label')).toBe('Dashboard');
  });
});

describe('DashboardLayout navigation and logout', () => {
  @Component({
    selector: 'app-test-banking-page',
    template: '<h1>Protected banking page</h1>',
  })
  class BankingPage {}

  @Component({
    selector: 'app-test-login-page',
    template: '<h1>Sign in</h1>',
  })
  class LoginPage {}

  const pages = [
    ...['customer', 'employee', 'admin'].map((area) => ({
      path: area,
      component: DashboardLayout,
      children: [{ path: '**', component: BankingPage }],
    })),
    { path: 'login', component: LoginPage },
  ];

  const auth = { logout: vi.fn<AuthService['logout']>() };

  function stubMatchMedia(mobile: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: mobile && query.includes('max-width: 767px'),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
  }

  async function setup(url: string, user: SessionUser | null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(pages),
        { provide: AuthService, useValue: auth },
      ],
    });

    const session = TestBed.inject(SessionService);
    session.setUser(user);

    const harness = await RouterTestingHarness.create(url);
    const root = harness.routeNativeElement!.closest('app-dashboard-layout') as HTMLElement;
    const sidebar = root.querySelector('app-sidebar')!;
    const menuButton = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const dialog = root.querySelector('dialog')!;

    // Model the browser's dialog methods in the unit test environment,
    // matching the approach in the shared ConfirmationDialog spec.
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };

    const navLabels = () =>
      Array.from(sidebar.querySelectorAll('nav > .nav-list > li > .nav-link')).map((link) =>
        link.textContent?.trim(),
      );

    const openLogout = () => {
      sidebar.querySelector<HTMLButtonElement>('.sidebar-footer button')!.click();
      harness.detectChanges();
    };

    const confirmLogout = () => {
      dialog.querySelector<HTMLButtonElement>('button.confirm')!.click();
      harness.detectChanges();
    };

    return {
      harness, root, sidebar, menuButton, dialog, navLabels, session, openLogout, confirmLogout,
    };
  }

  beforeEach(() => {
    localStorage.clear();
    stubMatchMedia(false);
    auth.logout.mockReset();
    auth.logout.mockReturnValue(of(undefined));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the navigation for the signed-in role', async () => {
    const { navLabels, session, harness } = await setup('/admin/dashboard', {
      userId: 1,
      username: 'boss',
      role: 'ADMIN',
    });

    expect(navLabels()).toContain('All Accounts');
    session.setUser(customer);
    harness.detectChanges();

    expect(navLabels()).toContain('My Accounts');
    expect(navLabels()).not.toContain('All Accounts');
  });

  it('hides navigation, logout, and routed content when nobody is signed in', async () => {
    const { navLabels, sidebar, root } = await setup('/customer/dashboard', null);

    expect(navLabels()).toEqual([]);
    expect(sidebar.querySelector('.sidebar-footer')).toBeNull();
    expect(root.querySelector('main h1')).toBeNull();
  });

  it('collapses the docked sidebar and remembers the choice', async () => {
    const { menuButton, sidebar, harness } = await setup('/customer/dashboard', customer);

    expect(sidebar.classList).not.toContain('is-collapsed');
    menuButton.click();
    harness.detectChanges();

    expect(sidebar.classList).toContain('is-collapsed');
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('arcstone.sidebar-collapsed')).toBe('true');
  });

  it.each(['CUSTOMER', 'EMPLOYEE', 'ADMIN'] as const)(
    'offers logout confirmation to %s and preserves the session on cancel',
    async (role) => {
      const { harness, dialog, root, session, openLogout } = await setup(
        `/${role.toLowerCase()}/dashboard`,
        { ...customer, role },
      );

      openLogout();

      expect(dialog.open).toBe(true);
      expect(dialog.getAttribute('aria-label')).toBe('Confirm Logout');
      expect(dialog.textContent).toContain(
        'Are you sure you want to log out of your banking session?',
      );
      expect(auth.logout).not.toHaveBeenCalled();

      dialog.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
      harness.detectChanges();

      expect(dialog.open).toBe(false);
      expect(auth.logout).not.toHaveBeenCalled();
      expect(session.role()).toBe(role);
      expect(root.querySelector('main h1')?.textContent).toBe('Protected banking page');
    },
  );

  it('shows progress, hides protected content, and goes to login on success', async () => {
    const response = new Subject<void>();
    auth.logout.mockReturnValue(response);

    const { harness, root, dialog, session, openLogout, confirmLogout } =
      await setup('/customer/dashboard', customer);

    openLogout();
    confirmLogout();
    confirmLogout();

    expect(dialog.open).toBe(false);
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(root.querySelector('main [role="status"]')?.textContent).toContain('Logging out');
    expect(root.querySelector('main h1')).toBeNull();
    expect(root.querySelector('header .user-name')).toBeNull();

    // Release the mocked response and let Angular finish navigation.
    response.next(undefined);
    response.complete();
// The click starts an async logout. Wait for its router navigation to finish.
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe('/login');
    });
    harness.detectChanges();

    expect(session.user()).toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('Sign in');
  });

  it('keeps content hidden after an unconfirmed logout and asks before retrying', async () => {
    const response = new Subject<void>();
    auth.logout.mockReturnValueOnce(response);

    const { harness, root, dialog, session, openLogout, confirmLogout } =
      await setup('/customer/dashboard', customer);

    openLogout();
    confirmLogout();

    response.error(new ApiError(0, 'UNKNOWN_ERROR', 'Connection lost.'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(session.logoutState()).toBe('unconfirmed');
    expect(root.querySelector('main [role="alert"]')?.textContent).toContain('couldn’t confirm');
    expect(root.querySelector('main h1')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/customer/dashboard');

    root.querySelector<HTMLButtonElement>('main button')!.click();
    harness.detectChanges();

    expect(dialog.open).toBe(true);
    expect(auth.logout).toHaveBeenCalledTimes(1);

    confirmLogout();
// The click starts an async logout. Wait for its router navigation to finish.
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe('/login');
    });
    harness.detectChanges();

    expect(auth.logout).toHaveBeenCalledTimes(2);
  });

  it('opens the mobile drawer, keeps the page behind it inert, and closes on Escape', async () => {
    stubMatchMedia(true);
    const { root, sidebar, menuButton, harness } = await setup('/customer/dashboard', customer);
    const content = root.querySelector('.shell-content')!;

    expect(sidebar.hasAttribute('inert')).toBe(true);
    expect(menuButton.getAttribute('aria-label')).toBe('Open navigation');

    menuButton.click();
    harness.detectChanges();
    await harness.fixture.whenStable();

    expect(sidebar.hasAttribute('inert')).toBe(false);
    expect(content.hasAttribute('inert')).toBe(true);
    expect(sidebar.contains(document.activeElement)).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    harness.detectChanges();

    expect(sidebar.hasAttribute('inert')).toBe(true);
    expect(content.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(menuButton);
  });

  it('closes the mobile drawer after a link is chosen', async () => {
    stubMatchMedia(true);
    const { root, sidebar, menuButton, harness } = await setup('/customer/dashboard', customer);

    menuButton.click();
    harness.detectChanges();
    sidebar.querySelector<HTMLAnchorElement>('a[href="/customer/accounts"]')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(root.querySelector('.shell')?.classList).not.toContain('is-drawer-open');
  });
});