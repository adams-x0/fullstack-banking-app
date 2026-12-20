import { Component, ElementRef, inject } from '@angular/core';
import { NotificationService } from './core/services/notification.service';
import { RouterOutlet } from '@angular/router';
import { ErrorMessage } from './shared/components/error-message/error-message';
import { SESSION_CHANGED_KEY } from './core/services/session-change';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ErrorMessage],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(window:storage)': 'onStorageChange($event)',
  },
})
export class App {
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly notifications = inject(NotificationService);

  protected onStorageChange(event: StorageEvent): void {
    if (event.key !== SESSION_CHANGED_KEY || event.newValue === null) return;

  //   A different tab changed the session. Hide the old Angular document
  //   immediately so its username and banking data cannot remain visible
  //   while the browser starts a fresh app with the current session cookie.
    this.hostElement.nativeElement.style.setProperty('display', 'none', 'important');
    window.location.reload();
  }

}
