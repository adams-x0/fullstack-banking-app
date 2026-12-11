import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { APP_BRAND } from '../../../core/constants/branding';
import type { NavigationItem } from '../../../core/models/navigation-item.model';
import { BrandLogo } from '../brand-logo/brand-logo';
import { Icon } from '../icon/icon';

/**
 * The one reusable sidebar for every role. It only renders the `items` it is
 * given — the dashboard layout passes the list for the signed-in user's role
 * from NAVIGATION_CONFIG.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, BrandLogo, Icon],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
  host: {
    '[class.is-collapsed]': 'collapsed()',
  },
})
export class Sidebar {
  readonly items = input.required<readonly NavigationItem[]>();
  /** Icon-only rail. Labels stay in the page for screen readers. */
  readonly collapsed = input(false);
  /** Shown above the links, e.g. "Customer". */
  readonly roleLabel = input<string | null>(null);
  readonly brandName = input<string>(APP_BRAND.name);
  readonly showLogout = input(true);

  /** A link was chosen (the layout closes the mobile drawer). */
  readonly navigated = output<void>();
  readonly logoutRequested = output<void>();
  /** A group was chosen while collapsed, so the sidebar should expand. */
  readonly expandRequested = output<void>();

  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly openGroups = signal<ReadonlySet<string>>(new Set());

  constructor() {
    // Open the group that contains the current page, e.g. Transactions on /customer/transactions/deposit.
    effect(() => {
      const url = this.currentUrl();
      const activeGroups = this.items()
        .filter((item) => item.children?.length && isInSection(url, item.route))
        .map((item) => item.route);
      if (activeGroups.length) {
        untracked(() => this.openGroups.update((open) => new Set([...open, ...activeGroups])));
      }
    });
  }

  protected isOpen(item: NavigationItem): boolean {
    return this.openGroups().has(item.route);
  }

  protected containsActivePage(item: NavigationItem): boolean {
    return isInSection(this.currentUrl(), item.route);
  }

  protected toggleGroup(item: NavigationItem): void {
    if (this.collapsed()) {
      this.openGroups.update((open) => new Set([...open, item.route]));
      this.expandRequested.emit();
      return;
    }
    this.openGroups.update((open) => {
      const next = new Set(open);
      if (!next.delete(item.route)) {
        next.add(item.route);
      }
      return next;
    });
  }

  protected groupId(item: NavigationItem): string {
    return 'nav-group' + item.route.replace(/[^a-z0-9]+/gi, '-');
  }
}

function isInSection(url: string, prefix: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path === prefix || path.startsWith(prefix + '/');
}
