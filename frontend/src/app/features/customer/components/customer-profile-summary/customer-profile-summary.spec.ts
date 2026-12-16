import { TestBed } from '@angular/core/testing';
import { CustomerProfileSummary } from './customer-profile-summary';

describe('CustomerProfileSummary', () => {
  it('greets by username and shows only public session fields', () => {
    const fixture = TestBed.createComponent(CustomerProfileSummary);
    fixture.componentRef.setInput('customer', {
      username: 'alex',
      userId: 987,
      role: 'CUSTOMER',
      password: 'secret',
      csrf: 'token',
      sessionId: 'cookie',
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Welcome back, alex');
    expect(text).toContain('Customer');
    expect(text).not.toMatch(/987|secret|token|cookie|undefined|email/i);
  });
  it('omits the separator when the username is blank', () => {
    const fixture = TestBed.createComponent(CustomerProfileSummary);
    fixture.componentRef.setInput('customer', { username: ' ', userId: 7, role: 'CUSTOMER' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('strong').textContent).toBe('Welcome back');
  });
});
