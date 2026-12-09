import { TestBed } from '@angular/core/testing';
import { SuccessMessage } from './success-message';

describe('SuccessMessage', () => {
  it('announces success and emits optional dismissal', () => {
    const fixture = TestBed.createComponent(SuccessMessage);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('message', 'Application submitted');
    fixture.componentRef.setInput('title', 'Success');
    fixture.componentRef.setInput('dismissible', true);
    const dismissed = vi.fn();
    fixture.componentInstance.dismissed.subscribe(dismissed);
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Application submitted');
    expect(root.querySelector('strong')?.textContent).toContain('Success');
    root.querySelector('button')!.click();
    expect(dismissed).toHaveBeenCalledOnce();
  });
});
