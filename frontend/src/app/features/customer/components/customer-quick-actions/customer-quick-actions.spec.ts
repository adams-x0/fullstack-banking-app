import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CustomerQuickActions } from './customer-quick-actions';
import { summarizeAccounts } from '../../dashboard-accounts';

describe('CustomerQuickActions', () => {
  it('navigates to accounts and invitations without sending transactions', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'customer/accounts', children: [] },
          { path: 'customer/invitations', children: [] },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(CustomerQuickActions);
    fixture.componentRef.setInput('summary', summarizeAccounts([]));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('You need an approved account');
    const buttons = root.querySelectorAll('button');
    expect(Array.from(buttons, (b) => b.textContent.trim())).toEqual([
      'Deposit',
      'Withdraw',
      'Transfer',
      'Apply for an individual account',
      'Apply for a joint account',
    ]);
    for (const button of buttons) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-describedby')).toContain('inactive');
      button.click();
    }
    expect(TestBed.inject(Router).url).toBe('/');
    root.querySelector('a')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/accounts');
    root.querySelector<HTMLAnchorElement>('a[href="/customer/invitations"]')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/invitations');
    TestBed.inject(HttpTestingController).verify();
  });
  it('keeps placeholder operations disabled even with approval', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CustomerQuickActions);
    fixture.componentRef.setInput('summary', { state: 'loaded', approved: 1 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('You need');
    expect(fixture.nativeElement.querySelectorAll('button[aria-disabled=true]')).toHaveLength(5);
  });
});
