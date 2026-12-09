import { TestBed } from '@angular/core/testing';
import { ErrorMessage } from './error-message';

describe('ErrorMessage', () => {
  it('announces an error and emits optional dismissal', () => {
    const fixture = TestBed.createComponent(ErrorMessage);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('message', 'Transfer failed');
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Transfer failed');
    expect(root.querySelector('button')).toBeNull();
    const dismissed = vi.fn();
    fixture.componentInstance.dismissed.subscribe(dismissed);
    fixture.componentRef.setInput('dismissible', true);
    fixture.componentRef.setInput('dismissLabel', 'Dismiss error');
    fixture.detectChanges();
    expect(root.querySelector('button')?.textContent).toContain('Dismiss error');
    root.querySelector('button')!.click();
    expect(dismissed).toHaveBeenCalledOnce();
  });
});
