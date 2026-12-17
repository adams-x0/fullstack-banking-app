import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Account } from '../../../accounts/models/account.model';
import { summarizeAccounts } from '../../dashboard-accounts';
import { CustomerAccountOverview } from './customer-account-overview';

const account: Account = {
  id: '1',
  status: 'APPROVED',
  type: 'INDIVIDUAL',
  balanceCents: 10,
  appliedAt: '',
  reviewedAt: null,
  ownership: { appliedByUserId: 1, reviewedByUserId: null },
};
function render(rows: Account[]) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(CustomerAccountOverview);
  fixture.componentRef.setInput('summary', summarizeAccounts(rows));
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
describe('CustomerAccountOverview', () => {
  it('counts unique accounts, sums only approved cents and limits the preview', () => {
    const joint: Account = { ...account, id: '2', type: 'JOINT', balanceCents: 20 };
    const root = render([
      account,
      joint,
      joint,
      ...(['PENDING', 'DENIED', 'CANCELLED', 'UNKNOWN'] as const).map((status, i) => ({
        ...account,
        id: String(i + 3),
        status,
        balanceCents: 999,
      })),
    ]);
    expect(Array.from(root.querySelectorAll('.metrics dd'), (el) => el.textContent)).toEqual([
      '$0.30',
      '6',
      '2',
      '1',
    ]);
    expect(root.textContent).toContain('includes each shared joint balance once');
    expect(root.textContent).toContain('Shared balance with joint owners');
    expect(root.querySelectorAll('app-account-card')).toHaveLength(3);
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/customer/accounts');
    expect(root.querySelector('a[href="/customer/accounts/2"]')).toBeTruthy();
  });
  it('shows empty accounts', () => {
    expect(render([]).textContent).toContain('No accounts yet');
  });
  it('withholds an incomplete approved total', () => {
    expect(
      render([account, { ...account, id: '2', balanceCents: null }]).querySelector('.metrics dd')
        ?.textContent,
    ).toBe('Balance unavailable');
  });
});
