import { TestBed } from '@angular/core/testing';
import { Icon } from './icon';
import { ICON_PATHS } from './icon-paths';

describe('Icon', () => {
  it('draws the paths for a known icon and hides it from screen readers', () => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', 'wallet');
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;

    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path').length).toBe(ICON_PATHS['wallet'].length);
  });

  it('renders an empty icon for an unknown name instead of failing', () => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', 'does-not-exist');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('path').length).toBe(0);
  });
});
