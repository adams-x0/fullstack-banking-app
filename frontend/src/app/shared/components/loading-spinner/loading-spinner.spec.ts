import { TestBed } from '@angular/core/testing';
import { LoadingSpinner } from './loading-spinner';

describe('LoadingSpinner', () => {
  it('announces the configurable loading label', () => {
    const fixture = TestBed.createComponent(LoadingSpinner);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('label', 'Loading accounts');
    fixture.componentRef.setInput('size', 'small');
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Loading accounts');
    expect(root.querySelector('[data-size="small"]')?.getAttribute('aria-hidden')).toBe('true');
  });
});
