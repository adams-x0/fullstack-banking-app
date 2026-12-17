import { Component, computed, input, model } from '@angular/core';
import {
  ACCOUNT_STATUS_OPTIONS,
  ACCOUNT_TYPE_OPTIONS,
  DEFAULT_ACCOUNT_FILTER,
  type AccountFilter,
  type FilterOption,
} from '../../models/account-filter.model';
import { hasActiveFilters } from '../../utils/account-filter.utils';

let nextId = 0;

/**
 * Search box, type and status filters, result count, and Reset for a list of accounts.
 * Presentation only: the parent owns the accounts and does the filtering.
 *
 *   <app-account-filters [(filter)]="criteria" [total]="accounts().length" [matching]="items().length" />
 */
@Component({
  selector: 'app-account-filters',
  standalone: true,
  templateUrl: './account-filters.html',
  styleUrl: './account-filters.css',
})
export class AccountFilters {
  /** The current criteria. Two-way: changes made here are sent back to the parent. */
  readonly filter = model.required<AccountFilter>();
  /** How many accounts the customer has. */
  readonly total = input.required<number>();
  /** How many of them match the criteria. */
  readonly matching = input.required<number>();

  protected readonly typeOptions = ACCOUNT_TYPE_OPTIONS;
  protected readonly statusOptions = ACCOUNT_STATUS_OPTIONS;

  /** Unique element IDs, so each <label for> points at its own control. */
  protected readonly ids = (() => {
    const n = ++nextId;
    return {
      title: `account-filters-title-${n}`,
      search: `account-search-${n}`,
      type: `account-type-${n}`,
      status: `account-status-${n}`,
    };
  })();

  protected readonly search = computed(() => this.filter().search.trim());
  protected readonly isActive = computed(() => hasActiveFilters(this.filter()));
  protected readonly typeLabel = computed(() =>
    labelOf(this.typeOptions, this.filter().accountType),
  );
  protected readonly statusLabel = computed(() =>
    labelOf(this.statusOptions, this.filter().accountStatus),
  );
  protected readonly summary = computed(
    () =>
      `Showing ${this.matching()} of ${this.total()} ${this.total() === 1 ? 'account' : 'accounts'}`,
  );

  protected onSearch(event: Event): void {
    this.update({ search: (event.target as HTMLInputElement).value });
  }

  protected onTypeChange(event: Event): void {
    const option = findOption(this.typeOptions, (event.target as HTMLSelectElement).value);
    if (option) {
      this.update({ accountType: option.value });
    }
  }

  protected onStatusChange(event: Event): void {
    const option = findOption(this.statusOptions, (event.target as HTMLSelectElement).value);
    if (option) {
      this.update({ accountStatus: option.value });
    }
  }

  clearSearch(): void {
    this.update({ search: '' });
  }

  clearType(): void {
    this.update({ accountType: 'ALL' });
  }

  clearStatus(): void {
    this.update({ accountStatus: 'ALL' });
  }

  resetFilters(): void {
    this.filter.set({ ...DEFAULT_ACCOUNT_FILTER });
  }

  /** Changes one criterion and keeps the others. */
  private update(changes: Partial<AccountFilter>): void {
    this.filter.update((current) => ({ ...current, ...changes }));
  }
}

/** Only values from the option list are accepted, never arbitrary text from the page. */
function findOption<T extends string>(
  options: readonly FilterOption<T>[],
  value: string,
): FilterOption<T> | undefined {
  return options.find((option) => option.value === value);
}

function labelOf<T extends string>(options: readonly FilterOption<T>[], value: T): string {
  return findOption(options, value)?.label ?? value;
}