import { Component, computed, input } from '@angular/core';
import { ICON_PATHS } from './icon-paths';

/**
 * Decorative line icon: <app-icon name="wallet" />.
 * It is hidden from screen readers, so always pair it with visible text or an
 * aria-label on the surrounding button or link. It takes the current text colour.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      inline-size: 1.25rem;
      block-size: 1.25rem;
    }

    svg {
      inline-size: 100%;
      block-size: 100%;
    }
  `,
})
export class Icon {
  readonly name = input.required<string>();
  protected readonly paths = computed(() => ICON_PATHS[this.name()] ?? []);
}
