import { input, output, Component } from '@angular/core';

@Component({
  selector: 'app-error-message',
  standalone: true,
  templateUrl: './error-message.html',
  styleUrl: './error-message.css',
})
export class ErrorMessage {
  readonly message = input.required<string>();
  readonly title = input<string>();
  readonly dismissible = input(false);
  readonly dismissLabel = input('Dismiss');
  readonly dismissed = output<void>();
}
