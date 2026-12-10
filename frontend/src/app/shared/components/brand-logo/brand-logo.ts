import { Component, input } from '@angular/core';
import { APP_BRAND } from '../../../core/constants/branding';

/**
 * The logo mark with the application name beside it.
 * The image is decorative; the visible name is the accessible text.
 */
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  templateUrl: './brand-logo.html',
  styleUrl: './brand-logo.css',
  host: {
    '[attr.data-tone]': 'tone()',
  },
})
export class BrandLogo {
  readonly name = input<string>(APP_BRAND.name);
  /** Hide the name visually (it stays available to screen readers). */
  readonly showName = input(true);
  /** "light" for dark backgrounds such as the sidebar. */
  readonly tone = input<'default' | 'light'>('default');
  readonly size = input(32);

  protected readonly logoPath = APP_BRAND.logoPath;
}
