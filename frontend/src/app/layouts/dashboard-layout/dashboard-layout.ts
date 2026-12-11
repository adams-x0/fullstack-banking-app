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
import { RouterOutlet } from '@angular/router';
import { APP_BRAND } from '../../core/constants/branding';
import { MEDIA_QUERIES } from '../../core/constants/breakpoints';
import { getNavigationForRole } from '../../core/constants/navigation.config';
import { ROLE_LABELS } from '../../core/models/user-role.model';
import { SessionService } from '../../core/services/session.service';
import { Header } from '../../shared/components/header/header';
import { Sidebar } from '../../shared/components/sidebar/sidebar';

const COLLAPSED_STORAGE_KEY = 'arcstone.sidebar-collapsed';

/**
 * Shell for every signed-in page (customer, employee, and admin).
 *
 * - Desktop: full sidebar that the header button collapses to an icon rail.
 * - Tablet: starts as the icon rail.
 * - Mobile: the sidebar becomes a drawer opened by the header button. While it
 *   is open the page behind is inert; Escape, the backdrop, or choosing a link
 *   closes it and returns focus to the button.
 */
@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [RouterOutlet, Header, Sidebar],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.css',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class DashboardLayout {
  readonly brandName = input<string>(APP_BRAND.name);

  protected readonly session = inject(SessionService);
  private readonly injector = inject(Injector);

  protected readonly navItems = computed(() => getNavigationForRole(this.session.role()));
  protected readonly roleLabel = computed(() => {
    const role = this.session.role();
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

  protected onEscape(): void {
    if (this.isMobile() && this.drawerOpen()) {
      this.closeDrawer();
    }
  }

  protected logout(): void {
    void this.session.logout();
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
