import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterOutlet, RouterLinkWithHref } from '@angular/router';
import { CUSTOMER_DESTINATIONS } from '../../core/constants/customer-destinations';
import { APP_BRAND } from '../../core/constants/branding';
import { APP_ROUTES } from '../../core/constants/app-routes';
import { MEDIA_QUERIES } from '../../core/constants/breakpoints';
import { getNavigationForRole } from '../../core/constants/navigation.config';
import { ROLE_LABELS } from '../../core/models/user-role.model';
import { SessionService } from '../../core/services/session.service';
import { AccountService } from '../../features/accounts/services/account.service';
import { Header } from '../../shared/components/header/header';
import { Sidebar } from '../../shared/components/sidebar/sidebar';
import { ConfirmationDialog } from '../../shared/components/confirmation-dialog/confirmation-dialog';
import { ErrorMessage } from '../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../shared/components/loading-spinner/loading-spinner';

const COLLAPSED_STORAGE_KEY = 'arcstone.sidebar-collapsed';

/**
 * Shell for every signed-in page (customer, employee, and admin).
 *
 * - Desktop: full sidebar that the header button collapses to an icon rail.
 * - Tablet: starts as the icon rail.
 * - Mobile: the sidebar becomes a drawer opened by the header button. While it
 *   is open the page behind is inert; Escape, the backdrop, or choosing a link
 *   closes it and returns focus to the button.
 *
 * It also owns the logout experience and the browser-history protection that
 * goes with it:
 * - Log out opens a confirmation dialog. Confirming calls
 *   `SessionService.logout()`, and the layout hides the routed page while the
 *   request is pending or its outcome is uncertain.
 * - On success the session service navigates to sign-in with `replaceUrl`, so
 *   the dashboard entry the user was on is not left in the history.
 * - The Back button can still restore an older dashboard document from the
 *   browser's page cache. `pagehide` hides every dashboard document before it
 *   is cached, and a restored (persisted) `pageshow` reloads it so Angular
 *   boots again and the route guards verify the session with the server.
 */
@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    Header,
    Sidebar,
    ConfirmationDialog,
    ErrorMessage,
    LoadingSpinner,
    RouterLinkWithHref
  ],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.css',
  host: {
    '(window:pagehide)': 'hideBeforeHistorySnapshot()',
    '(window:pageshow)': 'reloadRestoredDashboard($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class DashboardLayout {
  readonly brandName = input<string>(APP_BRAND.name);

  protected readonly session = inject(SessionService);
  private readonly dashboardHost = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly loginUrl = APP_ROUTES.login;
  /**
   * Opening the dialog only changes what the layout displays. The API request
   * starts when the user confirms.
   */
  protected readonly logoutDialogOpen = signal(false);
  /** Set only if navigating to the sign-in page fails after the session was cleared. */
  protected readonly logoutNavigationError = signal<string | null>(null);

  protected readonly logoutPending = computed(
    () => this.session.logoutState() === 'pending',
  );

  protected readonly logoutUnconfirmed = computed(
    () => this.session.logoutState() === 'unconfirmed',
  );

  /**
   * Whether the routed banking pages may be shown.
   *
   * `SessionService` can keep the user while a failed logout is unresolved, so
   * being authenticated is not enough: the logout state must also be idle.
   * Everything that reveals user data (name, role, navigation, routed view)
   * depends on this.
   */
  protected readonly showProtectedContent = computed(
    () => this.session.isAuthenticated() && this.session.logoutState() === 'idle' &&
      this.session.status() !== 'verifying',
  );

  protected readonly userName = computed(() =>
    this.showProtectedContent() ? this.session.user()?.username ?? null : null,
  );

  private readonly destinations = inject(CUSTOMER_DESTINATIONS);
  private readonly accounts = inject(AccountService);
  protected readonly navItems = computed(() => {
    const role = this.showProtectedContent() ? this.session.role() : null;
    if (role !== 'CUSTOMER') return getNavigationForRole(role);
    // Customers only see the transaction links their accounts are eligible for.
    return getNavigationForRole(role, {
      applications: this.destinations.applications,
      transactions: this.destinations.transactions.filter((action) =>
        this.accounts.eligibleTransactions().includes(action),
      ),
    });
  });


  protected readonly roleLabel = computed(() => {
    const role = this.showProtectedContent() ? this.session.role() : null;
    return role ? ROLE_LABELS[role] : null;
  });

  protected readonly isMobile = signal(matches(MEDIA_QUERIES.mobile));
  protected readonly collapsed = signal(readCollapsedPreference());
  protected readonly drawerOpen = signal(false);
  /** Collapsing only applies to the docked sidebar, never to the mobile drawer. */
  protected readonly railMode = computed(() => this.collapsed() && !this.isMobile());
  protected readonly navExpanded = computed(() =>
    this.isMobile() ? this.drawerOpen() : !this.collapsed(),
  );

  private readonly header = viewChild.required(Header);
  private readonly sidebarElement = viewChild.required(Sidebar, { read: ElementRef });

  constructor() {
    // Follow the mobile breakpoint. Crossing it closes the drawer so it cannot
    // stay open after the layout switches to the docked sidebar.
    const query = typeof window !== 'undefined' && window.matchMedia?.(MEDIA_QUERIES.mobile);
    if (query) {
      const onChange = (event: MediaQueryListEvent) => {
        this.isMobile.set(event.matches);
        this.drawerOpen.set(false);
      };
      query.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  protected toggleNavigation(): void {
    if (this.isMobile()) {
      if (this.drawerOpen()) {
        this.closeDrawer();
      } else {
        this.openDrawer();
      }
      return;
    }
    this.setCollapsed(!this.collapsed());
  }

  protected expandSidebar(): void {
    this.setCollapsed(false);
  }

  protected onNavigated(): void {
    if (this.isMobile() && this.drawerOpen()) {
      this.closeDrawer(false);
    }
  }

  protected closeDrawer(returnFocus = true): void {
    this.drawerOpen.set(false);
    if (returnFocus) {
      this.header().focusMenuButton();
    }
  }

  /**
   * Runs when the page is being left (`pagehide`), including when the browser
   * is about to save this document in its back/forward cache.
   *
   * Hides the whole dashboard so that if the document is later restored from
   * the cache, banking data is not visible while the session is unchecked.
   * This handles the cached copy only. Removing the history entry is a separate
   * step done by `SessionService.logout()` with `replaceUrl`.
   */
  protected hideBeforeHistorySnapshot(): void {
    // Updating the element directly avoids waiting for another Angular render,
    // which would be too late for the browser's snapshot.
    this.dashboardHost.nativeElement.style.setProperty('display', 'none', 'important');
  }

  /**
   * Runs on every `pageshow`. Only a restored page (`event.persisted`, from the
   * back/forward cache) is reloaded. A normal first load is left alone.
   *
   * The reload starts Angular again, so the route guards call `/api/auth/me`.
   * If the session ended, that returns 401 and the user is sent to sign-in,
   * even though the old document was already hidden by `pagehide`.
   */
  protected reloadRestoredDashboard(event: PageTransitionEvent): void {
    if (!event.persisted) return;

    // The cached dashboard stays hidden (see hideBeforeHistorySnapshot) until
    // the fresh boot finishes verifying the current Spring session.
    window.location.reload();
  }

  protected onEscape(): void {
    if (this.isMobile() && this.drawerOpen()) {
      this.closeDrawer();
    }
  }

  /** Opens the logout confirmation dialog. No request is sent yet. */
  protected logout(): void {
    if (this.logoutPending()) return;

    // On mobile, make the dashboard content usable again before showing
    // the modal. This also gives the dialog a visible focus return target.
    if (this.drawerOpen()) {
      this.closeDrawer();
    }

    this.logoutNavigationError.set(null);
    this.logoutDialogOpen.set(true);
  }

  protected cancelLogout(): void {
    // Closing the dialog preserves the session and sends no request.
    this.logoutDialogOpen.set(false);
  }

  /**
   * Starts the real logout after the user confirms in the dialog.
   *
   * HTTP failures are reported by `SessionService` through `logoutError()`, so
   * the catch below only covers a rejected navigation after the session was
   * already cleared.
   */
  protected async confirmLogout(): Promise<void> {
    if (!this.logoutDialogOpen() || this.logoutPending()) return;

    // Close the dialog before starting the request. The layout shows the
    // spinner while SessionService handles the request.
    this.logoutDialogOpen.set(false);
    this.logoutNavigationError.set(null);

    try {
      await this.session.logout();
    } catch {
      this.logoutNavigationError.set(
        'The sign-in page could not be opened. Use the link below to continue.',
      );
    }
  }

  protected skipToContent(event: MouseEvent, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }

  private openDrawer(): void {
    this.drawerOpen.set(true);
    // Move focus into the drawer once it is visible.
    afterNextRender(
      () => {
        const sidebar: HTMLElement = this.sidebarElement().nativeElement;
        sidebar.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
      },
      { injector: this.injector },
    );
  }

  private setCollapsed(value: boolean): void {
    this.collapsed.set(value);
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, String(value));
    } catch {
      // Storage can be unavailable (private mode); the preference just isn't remembered.
    }
  }
}

function matches(query: string): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
}

/** Remembered choice, otherwise collapsed on tablets and expanded on desktops. */
function readCollapsedPreference(): boolean {
  try {
    const stored = localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (stored !== null) {
      return stored === 'true';
    }
  } catch {
    // Fall through to the screen-size default.
  }
  return matches(MEDIA_QUERIES.belowDesktop);
}
