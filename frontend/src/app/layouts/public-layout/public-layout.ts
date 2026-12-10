import { Component, input } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { APP_BRAND } from '../../core/constants/branding';
import { BrandLogo } from '../../shared/components/brand-logo/brand-logo';

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [RouterOutlet, BrandLogo],
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.css',
})
export class PublicLayout {
  readonly brandName = input<string>(APP_BRAND.name);

  protected skipToContent(event: MouseEvent, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }
}
