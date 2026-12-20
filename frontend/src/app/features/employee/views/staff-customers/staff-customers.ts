import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { AccountStatusBadge } from '../../../../shared/components/account-status-badge/account-status-badge';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { formatBalance, toCents } from '../../../accounts/models/account.model';
import { toDisplayStatus } from '../../../accounts/models/account-status.model';
import type { CustomerAccountResponse } from '../../models/customer-account-response.model';
import { EmployeeBankingService } from '../../services/employee-banking.service';

interface StaffAccount {
  id: number;
  type: string | null;
  status: string | null;
  balance: number | null;
}

interface StaffCustomer {
  id: number;
  username: string;
  name: string;
  email: string;
  accounts: StaffAccount[];
}

@Component({
  selector: 'app-staff-customers',
  standalone: true,
  imports: [RouterLink, AccountStatusBadge, EmptyState, ErrorMessage, LoadingSpinner],
  templateUrl: './staff-customers.html',
})
export class StaffCustomers implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly banking = inject(EmployeeBankingService);
  private readonly destroyRef = inject(DestroyRef);

  //   Listen for route changes so /customers/7 -> /customers/8 updates the
  //   detail even if Angular reuses the current component instance.
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly customers = signal<StaffCustomer[]>([]);

  //   An admin route can supply its own directory URL when it reuses this view.
  //   The surrounding route owns access control. This value is only for links.
  protected readonly customersUrl: string =
    this.route.snapshot.data['customersUrl'] ?? APP_ROUTES.employee.customers;

  protected readonly customerId = computed(() => this.params().get('id'));
  protected readonly search = signal('');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly selectedCustomer = computed(() => {
    const id = this.customerId();
    return this.customers().find((customer) => String(customer.id) === id);
  });

  protected readonly matchingCustomers = computed(() => {
    const query = this.search().trim().toLowerCase();

    return this.customers().filter((customer) =>
      [customer.name, customer.username, customer.email, String(customer.id)].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  });

  protected readonly hasCustomers = computed(() => this.customers().length > 0);
  protected readonly displayStatus = toDisplayStatus;

  ngOnInit(): void {
    this.loadCustomers();
  }

  protected loadCustomers(): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.errorMessage.set(null);

  //   Both pages use the existing staff GET. A direct detail URL fetches
  //   the directory and selects the matching customer from those rows.
    this.banking
      .getCustomers()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (rows) => {
          if (!Array.isArray(rows)) {
            this.errorMessage.set('The customer list could not be read.');
            return;
          }

          this.customers.set(groupCustomers(rows));
        },
        error: (error: unknown) => {
        //   ApiError already contains display text from the shared interceptor.
          this.errorMessage.set(
            error instanceof ApiError ? error.message : 'Customers could not be loaded.',
          );
        },
      });
  }

  protected displayBalance(balance: number | null): string {
  //   The API sends dollars. The shared formatter expects whole cents.
    return formatBalance(toCents(balance));
  }
}

function groupCustomers(rows: readonly CustomerAccountResponse[]): StaffCustomer[] {
  type Group = Omit<StaffCustomer, 'accounts'> & {accounts: Map<number, StaffAccount> };
  const groups = new Map<number, Group>();

  for (const row of rows) {
    let customer = groups.get(row.userId);
    if (!customer) {
      customer = {
        id: row.userId,
        username: row.username,
        name: `${row.firstName} ${row.lastName}`.trim(),
        email: row.email,
        accounts: new Map(),
      };
      groups.set(row.userId, customer);
    }

  //   A null account ID means the customer row has no associated account.
  //   Key accounts by ID within each customer to collapse duplicate rows.
    if (row.accountId !== null) {
      customer.accounts.set(row.accountId, {
        id: row.accountId,
        type: row.accountType,
        status: row.status,
        balance: row.balance,
      });
    }
  }

  return [...groups.values()].map((customer) => ({
    ...customer,
    accounts: [...customer.accounts.values()],
  }));
}
