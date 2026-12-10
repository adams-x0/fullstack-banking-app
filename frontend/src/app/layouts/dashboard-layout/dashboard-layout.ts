import { Component, input } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { APP_BRAND } from '../../core/constants/branding';
import { BrandLogo } from '../../shared/components/brand-logo/brand-logo';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [RouterOutlet, BrandLogo],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.css',
})
export class DashboardLayout {
  readonly brandName = input<string>(APP_BRAND.name);

  protected skipToContent(event: MouseEvent, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }
}
