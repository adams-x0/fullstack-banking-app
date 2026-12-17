import { SessionService } from './core/services/session.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { NotificationService } from './core/services/notification.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders routed content and keeps the dismissible notification across navigation', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const notifications = TestBed.inject(NotificationService);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    TestBed.inject(SessionService).clear();
    await router.navigateByUrl('/login');
    notifications.showError('A test error occurred.');
    await fixture.whenStable();
    expect(root.querySelector('router-outlet')).not.toBeNull();
    expect(root.querySelector('main h1')?.textContent).toBe('Sign in');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('A test error occurred.');

    await router.navigateByUrl('/not-found');
    await fixture.whenStable();
    expect(root.querySelector('main h1')?.textContent).toBe('Page not found');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('A test error occurred.');

    root.querySelector<HTMLButtonElement>('app-error-message button')!.click();
    await fixture.whenStable();
    expect(notifications.error()).toBeNull();
    expect(root.querySelector('app-error-message')).toBeNull();
  });
});
