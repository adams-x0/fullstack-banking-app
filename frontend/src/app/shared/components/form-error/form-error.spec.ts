import { TestBed } from '@angular/core/testing';
import { FormError } from './form-error';

describe('FormError', () => {
  it('combines client and server errors when shown', () => {
    const fixture = TestBed.createComponent(FormError);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('messageId', 'email-errors');
    fixture.componentRef.setInput('clientMessages', ['Enter an email address', ' ']);
    fixture.componentRef.setInput('serverMessages', [
      'Enter an email address',
      'Email already used',
    ]);
    fixture.detectChanges();
    expect(root.querySelector('#email-errors')?.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelectorAll('li')).toHaveLength(0);
    fixture.componentRef.setInput('show', true);
    fixture.detectChanges();
    expect(Array.from(root.querySelectorAll('li'), (item) => item.textContent)).toEqual([
      'Enter an email address',
      'Email already used',
    ]);
    fixture.componentRef.setInput('serverMessages', []);
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(1);
  });
});
