import { TestBed } from '@angular/core/testing';
import { AccountCard, type AccountCardData } from './account-card';

describe('AccountCard', () => {
  it('renders a zero balance, status, and contextual action', () => {
    const fixture = TestBed.createComponent(AccountCard);
    const root: HTMLElement = fixture.nativeElement;
    const account: AccountCardData = {
      id: '42',
      type: 'JOINT',
      status: 'APPROVED',
      balanceText: '$0.00',
    };
    fixture.componentRef.setInput('account', account);
    fixture.detectChanges();
    expect(root.querySelector('h2')?.textContent).toContain('Joint account');
    expect(root.querySelector('dd')?.textContent).toBe('$0.00');
    expect(root.querySelector('app-account-status-badge')?.textContent).toContain('Approved');
    expect(root.querySelector('button')).toBeNull();
    const action = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(action);
    fixture.componentRef.setInput('actionLabel', 'View details');
    fixture.detectChanges();
    const button = root.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('View details for account 42');
    button.click();
    expect(action).toHaveBeenCalledExactlyOnceWith('42');
  });
});
