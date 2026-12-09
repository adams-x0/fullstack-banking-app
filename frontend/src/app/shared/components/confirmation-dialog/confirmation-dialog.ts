import { effect, ElementRef, input, output, signal, viewChild, Component } from '@angular/core';

@Component({
  selector: 'app-confirmation-dialog',
  standalone: true,
  templateUrl: './confirmation-dialog.html',
  styleUrl: './confirmation-dialog.css',
})
export class ConfirmationDialog {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly tone = input<'default' | 'danger'>('default');
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly resolved = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open()) {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        if (dialog.open) {
          dialog.close();
        }
        this.resolved.set(false);
      }
    });
  }

  protected confirm(): void {
    this.resolve(this.confirmed);
  }

  protected cancel(event?: Event): void {
    event?.preventDefault();
    this.resolve(this.cancelled);
  }

  private resolve(result: typeof this.confirmed): void {
    if (!this.open() || this.resolved()) {
      return;
    }

    // Lock synchronously before handing control to the caller.
    this.resolved.set(true);
    result.emit();
  }
}
