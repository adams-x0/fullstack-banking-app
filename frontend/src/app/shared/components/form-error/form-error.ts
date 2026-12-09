import { computed, input, Component } from '@angular/core';

@Component({
  selector: 'app-form-error',
  standalone: true,
  templateUrl: './form-error.html',
  styleUrl: './form-error.css',
})
export class FormError {
  readonly messageId = input.required<string>();
  readonly clientMessages = input<readonly string[]>([]);
  readonly serverMessages = input<readonly string[]>([]);
  readonly show = input(false);

  protected readonly messages = computed(() => {
    const messages = [...this.clientMessages(), ...this.serverMessages()].map((message) =>
      message.trim(),
    );
    return [...new Set(messages.filter(Boolean))];
  });
}
