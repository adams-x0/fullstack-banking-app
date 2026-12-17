import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_ACCOUNT_FILTER, type AccountFilter } from '../../models/account-filter.model';
import { AccountFilters } from './account-filters';

/** A parent page that uses the component the same way the account list does. */
@Component({
  standalone: true,
  imports: [AccountFilters],
  template: `<app-account-filters [(filter)]="criteria" [total]="5" [matching]="matching()" />`,
})
class Host {
  readonly criteria = signal<AccountFilter>({ ...DEFAULT_ACCOUNT_FILTER });
  readonly matching = signal(5);
}

function setup(start: Partial<AccountFilter> = {}) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.criteria.set({ ...DEFAULT_ACCOUNT_FILTER, ...start });
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const search = root.querySelector<HTMLInputElement>('input.search')!;
  const type = root.querySelector<HTMLSelectElement>('select.type')!;
  const status = root.querySelector<HTMLSelectElement>('select.status')!;
  const criteria = () => fixture.componentInstance.criteria();
  const typeInto = (value: string) => {
    search.value = value;
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const choose = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const click = (selector: string) => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, root, search, type, status, criteria, typeInto, choose, click };
}

describe('AccountFilters', () => {
  it('shows a labelled search box and type and status filters with the default values', () => {
    const { root, search, type, status } = setup();
    expect(root.querySelector('h2')?.textContent).toBe('Search and Filter Accounts');

    for (const control of [search, type, status]) {
      const label = root.querySelector(`label[for="${control.id}"]`);
      expect(label).not.toBeNull();
    }
    expect(search.value).toBe('');
    expect(Array.from(type.options).map((o) => o.textContent?.trim())).toEqual([
      'All Account Types',
      'Individual',
      'Joint',
    ]);
    expect(Array.from(status.options).map((o) => o.textContent?.trim())).toEqual([
      'All Statuses',
      'Pending',
      'Approved',
      'Denied',
      'Cancelled',
    ]);
    expect(type.value).toBe('ALL');
    expect(status.value).toBe('ALL');
    expect(root.querySelector('.active-filters')).toBeNull();
  });

  it('gives each copy of the component its own element IDs', () => {
    const first = setup().search.id;
    const second = setup().search.id;
    expect(first).not.toBe(second);
  });

  it('sends search, type, and status changes to the parent and keeps the other criteria', () => {
    const { criteria, typeInto, choose, type, status } = setup();
    typeInto('100');
    choose(type, 'JOINT');
    choose(status, 'APPROVED');
    expect(criteria()).toEqual({ search: '100', accountType: 'JOINT', accountStatus: 'APPROVED' });
  });

  it('ignores a value that is not one of the options', () => {
    const { criteria, choose, type } = setup();
    const option = document.createElement('option');
    option.value = 'SAVINGS';
    type.add(option);
    choose(type, 'SAVINGS');
    expect(criteria().accountType).toBe('ALL');
  });

  it('shows the number of matching accounts in a live status message', () => {
    const { fixture, root } = setup();
    const count = root.querySelector('.result-count')!;
    expect(count.getAttribute('role')).toBe('status');
    expect(count.textContent).toBe('Showing 5 of 5 accounts');

    fixture.componentInstance.matching.set(2);
    fixture.detectChanges();
    expect(count.textContent).toBe('Showing 2 of 5 accounts');
  });

  it('lists each active criterion with a button that clears only that one', () => {
    const { root, criteria, click } = setup({
      search: ' 100 ',
      accountType: 'JOINT',
      accountStatus: 'APPROVED',
    });
    const chips = Array.from(root.querySelectorAll('.active-filters button')).map((b) =>
      b.textContent?.replace('×', '').trim(),
    );
    expect(chips).toEqual(['Search: 100', 'Type: Joint', 'Status: Approved']);
    expect(root.querySelector('.clear-search')?.getAttribute('aria-label')).toBe(
      'Clear search 100',
    );

    click('.clear-type');
    expect(criteria()).toEqual({ search: ' 100 ', accountType: 'ALL', accountStatus: 'APPROVED' });
    click('.clear-search');
    expect(criteria()).toEqual({ search: '', accountType: 'ALL', accountStatus: 'APPROVED' });
    click('.clear-status');
    expect(criteria()).toEqual(DEFAULT_ACCOUNT_FILTER);
    expect(root.querySelector('.active-filters')).toBeNull();
  });

  it('resets every criterion and updates the controls', () => {
    const { criteria, click, search, type, status } = setup({
      search: '100',
      accountType: 'JOINT',
      accountStatus: 'DENIED',
    });
    expect(type.value).toBe('JOINT');
    click('.reset');
    expect(criteria()).toEqual(DEFAULT_ACCOUNT_FILTER);
    expect(search.value).toBe('');
    expect(type.value).toBe('ALL');
    expect(status.value).toBe('ALL');
  });

  it('does not submit or reload the page when Enter is pressed in the search box', () => {
    const { root } = setup();
    const event = new Event('submit', { cancelable: true });
    root.querySelector('form')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
