import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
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
