import { input, output, Component } from '@angular/core';

@Component({
  selector: 'app-success-message',
  standalone: true,
  templateUrl: './success-message.html',
  styleUrl: './success-message.css',
})
export class SuccessMessage {
  readonly message = input.required<string>();
  readonly title = input<string>();
  readonly dismissible = input(false);
  readonly dismissLabel = input('Dismiss');
  readonly dismissed = output<void>();
}
