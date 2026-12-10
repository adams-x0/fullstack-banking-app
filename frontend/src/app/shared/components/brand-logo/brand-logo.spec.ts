import { TestBed } from '@angular/core/testing';
import { APP_BRAND } from '../../../core/constants/branding';
import { BrandLogo } from './brand-logo';

describe('BrandLogo', () => {
  it('shows the application name next to a decorative logo', () => {
    const fixture = TestBed.createComponent(BrandLogo);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent?.trim()).toBe(APP_BRAND.name);
    expect(root.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(root.querySelector('img')?.getAttribute('src')).toBe(APP_BRAND.logoPath);
  });

  it('can hide the name visually but keep it for screen readers', () => {
    const fixture = TestBed.createComponent(BrandLogo);
    fixture.componentRef.setInput('showName', false);
    fixture.detectChanges();
    const name = (fixture.nativeElement as HTMLElement).querySelector('.brand-name')!;

    expect(name.classList).toContain('visually-hidden');
    expect(name.textContent?.trim()).toBe(APP_BRAND.name);
  });
});
