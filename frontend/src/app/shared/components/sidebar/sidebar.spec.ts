import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { getNavigationForRole } from '../../../core/constants/navigation.config';
import type { UserRole } from '../../../core/models/user-role.model';
import { Sidebar } from './sidebar';

@Component({ template: '<h1>Page</h1>' })
class BlankPage {}

/** Hosts the sidebar the way the dashboard layout does. */
@Component({
  imports: [Sidebar],
  template: `
    <app-sidebar
      [items]="items()"
      [collapsed]="collapsed()"
      roleLabel="Customer"
      (navigated)="navigatedCount = navigatedCount + 1"
      (logoutRequested)="logoutCount = logoutCount + 1"
      (expandRequested)="collapsed.set(false)"
    />
  `,
})
class SidebarHost {
  readonly role = signal<UserRole | null>('CUSTOMER');
  readonly items = () => getNavigationForRole(this.role());
  readonly collapsed = signal(false);
  navigatedCount = 0;
  logoutCount = 0;
}

const pages = ['customer', 'employee', 'admin'].map((area) => ({
  path: area,
  children: [{ path: '**', component: BlankPage }],
}));

async function setup(url = '/customer/dashboard', role: UserRole | null = 'CUSTOMER') {
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: '', component: SidebarHost, children: pages }])],
  });
  const harness = await RouterTestingHarness.create();
  const host = await harness.navigateByUrl(url, SidebarHost);
  host.role.set(role);
  harness.detectChanges();
  await harness.fixture.whenStable();
  const root = harness.routeNativeElement as HTMLElement;
  const sidebar = root.querySelector('app-sidebar') as HTMLElement;
  const linkLabels = () =>
    Array.from(sidebar.querySelectorAll('nav > .nav-list > li > .nav-link .nav-label')).map(
      (label) => label.textContent?.trim(),
    );
  const link = (label: string) =>
    Array.from(sidebar.querySelectorAll<HTMLElement>('.nav-link')).find(
      (element) => element.textContent?.trim() === label,
    )!;
  return { harness, host, sidebar, linkLabels, link };
}

describe('Sidebar', () => {
  it('shows customer links for a customer', async () => {
    const { linkLabels } = await setup('/customer/dashboard', 'CUSTOMER');
    expect(linkLabels()).toEqual([
      'Dashboard',
      'My Accounts',
      'Applications',
      'Invitations',
      'Transactions',
    ]);
  });

  it('shows employee links for an employee', async () => {
    const { linkLabels } = await setup('/employee/dashboard', 'EMPLOYEE');
    expect(linkLabels()).toEqual(['Dashboard', 'Customers', 'Applications']);
  });

  it('shows administrator links for an administrator', async () => {
    const { linkLabels } = await setup('/admin/dashboard', 'ADMIN');
    expect(linkLabels()).toEqual([
      'Dashboard',
      'Customers',
      'All Accounts',
      'Applications',
      'Transactions',
    ]);
  });

  it('shows no links when nobody is signed in', async () => {
    const { sidebar } = await setup('/customer/dashboard', null);
    expect(sidebar.querySelectorAll('nav .nav-link').length).toBe(0);
  });

  it('highlights only the current page and marks it for screen readers', async () => {
    const { link } = await setup('/customer/accounts');
    expect(link('My Accounts').classList).toContain('is-active');
    expect(link('My Accounts').getAttribute('aria-current')).toBe('page');
    expect(link('Dashboard').classList).not.toContain('is-active');
    expect(link('Dashboard').getAttribute('aria-current')).toBeNull();
  });

  it('uses router links (real hrefs, no full page reload)', async () => {
    const { link, harness } = await setup('/customer/dashboard');
    expect(link('Invitations').getAttribute('href')).toBe('/customer/invitations');

    link('Invitations').click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(link('Invitations').getAttribute('aria-current')).toBe('page');
  });

  it('expands and collapses a navigation group', async () => {
    const { link, harness, sidebar } = await setup('/customer/dashboard');
    const group = link('Transactions');
    const sublist = sidebar.querySelector<HTMLElement>('#' + group.getAttribute('aria-controls'))!;
    expect(group.tagName).toBe('BUTTON');
    expect(group.getAttribute('aria-expanded')).toBe('false');
    expect(sublist.hidden).toBe(true);

    group.click();
    harness.detectChanges();
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(sublist.hidden).toBe(false);

    group.click();
    harness.detectChanges();
    expect(group.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the group that contains the current page', async () => {
    const { link } = await setup('/customer/transactions/transfer');
    expect(link('Transactions').getAttribute('aria-expanded')).toBe('true');
    expect(link('Transactions').classList).toContain('has-active-page');
    expect(link('Transfer').getAttribute('aria-current')).toBe('page');
  });

  it('collapses to icons while keeping labels for screen readers', async () => {
    const { host, harness, sidebar, link } = await setup('/customer/dashboard');
    host.collapsed.set(true);
    harness.detectChanges();

    expect(sidebar.classList).toContain('is-collapsed');
    expect(link('My Accounts').getAttribute('title')).toBe('My Accounts');
    expect(link('My Accounts').querySelector('.nav-label')?.textContent?.trim()).toBe(
      'My Accounts',
    );
  });

  it('asks to expand when a group is chosen in the collapsed rail', async () => {
    const { host, harness, link } = await setup('/customer/dashboard');
    host.collapsed.set(true);
    harness.detectChanges();

    link('Transactions').click();
    harness.detectChanges();
    expect(host.collapsed()).toBe(false);
    expect(link('Transactions').getAttribute('aria-expanded')).toBe('true');
  });

  it('reports navigation and logout to the layout', async () => {
    const { host, link } = await setup('/customer/dashboard');
    link('My Accounts').click();
    link('Log out').click();
    expect(host.navigatedCount).toBe(1);
    expect(host.logoutCount).toBe(1);
  });

  it('is fully keyboard reachable with native links and buttons', async () => {
    const { sidebar } = await setup('/customer/dashboard');
    const controls = Array.from(sidebar.querySelectorAll<HTMLElement>('.nav-link'));
    for (const control of controls) {
      const native =
        control.tagName === 'BUTTON' || (control.tagName === 'A' && control.hasAttribute('href'));
      expect(native, control.textContent ?? '').toBe(true);
      expect(control.tabIndex).toBe(0);
    }
    expect(sidebar.querySelector('nav')?.getAttribute('aria-label')).toBe('Main');
  });
});
