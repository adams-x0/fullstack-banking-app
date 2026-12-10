import { TestBed } from '@angular/core/testing';
import { StyleGuideView } from './style-guide-view';

describe('StyleGuideView', () => {
  it('renders every design-system section', () => {
    const fixture = TestBed.createComponent(StyleGuideView);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    const sections = Array.from(root.querySelectorAll('section[id]')).map((section) => section.id);
    expect(sections).toEqual([
      'brand',
      'colour',
      'typography',
      'buttons',
      'forms',
      'messages',
      'status',
      'cards',
      'tables',
      'layout',
    ]);
    expect(root.querySelector('h1')?.textContent).toContain('style guide');
  });

  it('shows each account status with a visible word', () => {
    const fixture = TestBed.createComponent(StyleGuideView);
    fixture.detectChanges();
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('#status app-account-status-badge'),
    ).map((badge) => badge.textContent?.trim());

    expect(badges).toEqual(['Approved', 'Pending', 'Denied', 'Cancelled', 'Unknown status']);
  });
});
