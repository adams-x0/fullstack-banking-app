import { Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import { APP_BRAND } from '../../../core/constants/branding';
import { BrandLogo } from '../brand-logo/brand-logo';
import { Icon } from '../icon/icon';

/**
 * Top bar of the dashboard: the button that opens/collapses the sidebar, the
 * brand (on smaller screens), extra projected content, and the signed-in user.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  imports: [BrandLogo, Icon],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  readonly brandName = input<string>(APP_BRAND.name);
  readonly userName = input<string | null>(null);
  readonly roleLabel = input<string | null>(null);
  /** Whether the navigation is currently open (drawer) or expanded (sidebar). */
  readonly navExpanded = input(true);
  /** On phones the button opens a drawer; on larger screens it collapses the sidebar. */
  readonly mobile = input(false);
  readonly navControlsId = input('app-sidebar');

  readonly menuToggle = output<void>();

  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');

  protected readonly menuLabel = computed(() => {
    if (this.mobile()) {
      return this.navExpanded() ? 'Close navigation' : 'Open navigation';
    }
    return this.navExpanded() ? 'Collapse navigation' : 'Expand navigation';
  });

  protected readonly menuIcon = computed(() => {
    if (this.mobile()) {
      return this.navExpanded() ? 'close' : 'menu';
    }
    return this.navExpanded() ? 'chevrons-left' : 'chevrons-right';
  });

  focusMenuButton(): void {
    this.menuButton().nativeElement.focus();
  }
}
