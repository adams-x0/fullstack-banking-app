import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('shows an optional action and emits its activation', () => {
    const fixture = TestBed.createComponent(EmptyState);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('title', 'No accounts');
    fixture.componentRef.setInput('description', 'Apply to get started.');
    fixture.detectChanges();
    expect(root.querySelector('h2')?.textContent).toContain('No accounts');
    expect(root.querySelector('button')).toBeNull();
    const action = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(action);
    fixture.componentRef.setInput('actionLabel', 'Apply');
    fixture.detectChanges();
    expect(root.querySelector('button')?.textContent).toContain('Apply');
    root.querySelector('button')!.click();
    expect(action).toHaveBeenCalledOnce();
  });
});
