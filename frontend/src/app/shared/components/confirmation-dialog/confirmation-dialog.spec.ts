import { TestBed } from '@angular/core/testing';
import { ConfirmationDialog } from './confirmation-dialog';

describe('ConfirmationDialog', () => {
  it('resolves once per opening and treats Escape as cancellation', () => {
    const fixture = TestBed.createComponent(ConfirmationDialog);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('title', 'Confirm transfer');
    fixture.componentRef.setInput('message', 'Send funds?');
    fixture.detectChanges();
    const dialog = root.querySelector('dialog')!;
    const show = vi.fn(() => {
      dialog.open = true;
    });
    const close = vi.fn(() => {
      dialog.open = false;
    });
    dialog.showModal = show;
    dialog.close = close;
    const confirm = vi.fn();
    const cancel = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirm);
    fixture.componentInstance.cancelled.subscribe(cancel);

    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(show).toHaveBeenCalledOnce();
    expect(dialog.getAttribute('aria-label')).toBe('Confirm transfer');
    expect(dialog.querySelector('button[autofocus]')?.textContent?.trim()).toBe('Cancel');
    const confirmButton = dialog.querySelector<HTMLButtonElement>('.confirm')!;
    confirmButton.click();
    confirmButton.click();
    expect(confirm).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(close).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    confirmButton.click();
    expect(confirm).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    confirmButton.click();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
