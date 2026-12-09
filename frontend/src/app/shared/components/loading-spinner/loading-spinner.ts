import { input, Component } from '@angular/core';

@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  templateUrl: './loading-spinner.html',
  styleUrl: './loading-spinner.css',
})
export class LoadingSpinner {
  readonly label = input('Loading');
  readonly size = input<'small' | 'medium' | 'large'>('medium');
}
