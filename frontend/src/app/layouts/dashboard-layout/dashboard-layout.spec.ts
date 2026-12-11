import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { SessionUser } from '../../core/models/session-user.model';
import { SessionService } from '../../core/services/session.service';
import { DashboardLayout } from './dashboard-layout';

@Component({ template: '<h1>Test child view</h1>' })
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
  it('renders the standalone shell and moves focus to main without changing the URL', () => {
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
    const harness = await RouterTestingHarness.create('/test/child');
    const root = harness.routeNativeElement!;
    expect(root.querySelector('main h1')?.textContent).toBe('Test child view');
    expect(root.querySelector('header nav')?.getAttribute('aria-label')).toBe('Dashboard');
  });
});

describe('DashboardLayout navigation', () => {
  @Component({ template: '<h1>Page</h1>' })
  class BlankPage {}

  const pages = ['customer', 'employee', 'admin'].map((area) => ({
    path: area,
    component: DashboardLayout,
    children: [{ path: '**', component: BlankPage }],
  }));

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
    TestBed.configureTestingModule({ providers: [provideRouter(pages)] });
    const session = TestBed.inject(SessionService);
    session.setUser(user);
    const harness = await RouterTestingHarness.create(url);
    const root = harness.routeNativeElement!.closest('app-dashboard-layout') as HTMLElement;
    const sidebar = root.querySelector('app-sidebar') as HTMLElement;
    const menuButton = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const navLabels = () =>
      Array.from(sidebar.querySelectorAll('nav > .nav-list > li > .nav-link')).map((link) =>
        link.textContent?.trim(),
      );
    return { harness, root, sidebar, menuButton, navLabels, session };
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('shows the navigation for the signed-in role', async () => {
    const { navLabels, session, harness } = await setup('/admin/dashboard', {
      userId: 1,
      username: 'boss',
      role: 'ADMIN',
    });
    expect(navLabels()).toContain('All Accounts');

    session.setUser({ userId: 2, username: 'jdoe', role: 'CUSTOMER' });
    harness.detectChanges();
    expect(navLabels()).toContain('My Accounts');
    expect(navLabels()).not.toContain('All Accounts');
  });

  it('shows no navigation or logout when nobody is signed in', async () => {
    const { navLabels, sidebar } = await setup('/customer/dashboard', null);
    expect(navLabels()).toEqual([]);
    expect(sidebar.textContent).not.toContain('Log out');
  });

  it('collapses the docked sidebar to icons and remembers the choice', async () => {
    const { menuButton, sidebar, harness } = await setup('/customer/dashboard', {
      userId: 2,
      username: 'jdoe',
      role: 'CUSTOMER',
    });
    expect(sidebar.classList).not.toContain('is-collapsed');

    menuButton.click();
    harness.detectChanges();
    expect(sidebar.classList).toContain('is-collapsed');
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('arcstone.sidebar-collapsed')).toBe('true');
  });

  it('logs out through the session', async () => {
    const { sidebar, session } = await setup('/customer/dashboard', {
      userId: 2,
      username: 'jdoe',
      role: 'CUSTOMER',
    });
    const logout = vi.spyOn(session, 'logout').mockResolvedValue();
    Array.from(sidebar.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Log out'))!
      .click();
    expect(logout).toHaveBeenCalledOnce();
  });

  it('opens a drawer on phones, keeps the page behind inert, and closes with Escape', async () => {
    stubMatchMedia(true);
    const { root, sidebar, menuButton, harness } = await setup('/customer/dashboard', {
      userId: 2,
      username: 'jdoe',
      role: 'CUSTOMER',
    });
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

  it('closes the phone drawer after a link is chosen', async () => {
    stubMatchMedia(true);
    const { root, sidebar, menuButton, harness } = await setup('/customer/dashboard', {
      userId: 2,
      username: 'jdoe',
      role: 'CUSTOMER',
    });
    menuButton.click();
    harness.detectChanges();
    sidebar.querySelector<HTMLAnchorElement>('a[href="/customer/accounts"]')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(root.querySelector('.shell')?.classList).not.toContain('is-drawer-open');
  });
});
