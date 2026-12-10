/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/app.ts
 *
 * This is the root component: the top-level component that Angular mounts
 * into index.html as <app-root>. Every other component lives inside it.
 *
 * Because Angular is a single-page app, this component stays on screen the
 * whole time. Its template (app.html) holds the parts that never change
 * (like the error banner) plus <router-outlet />, where the router swaps in
 * the view for the current URL.
 *
 * The key line is `imports: [..., ErrorMessage]`. It makes
 * <app-error-message /> usable in app.html. You must also write that tag in
 * app.html, or the banner will not appear.
 */

// Component: the decorator that turns a class into an Angular component.
// signal   : creates a reactive value (used for `title` below).
import { Component, inject, signal } from '@angular/core';

import { NotificationService } from './core/services/notification.service';
// RouterOutlet is the component behind <router-outlet />, the spot where the
// router draws the view for the current URL.
import { RouterOutlet } from '@angular/router';
// Our shared error banner component.
import { ErrorMessage } from './shared/components/error-message/error-message';

// `@Component({...})` tells Angular how this component works.
@Component({
  // The components this template is allowed to use. If a component is used in
  // app.html but not listed here, Angular reports an unknown element.
  // (Components are "standalone" by default in modern Angular, so no module
  // is needed.)
  imports: [RouterOutlet, ErrorMessage],
  // The custom HTML tag for this component. index.html contains <app-root>.
  selector: 'app-root',
  // The CSS file for this component, in the same folder.
  styleUrl: './app.css',
  // The HTML file for this component, in the same folder.
  templateUrl: './app.html',
})
// `export` lets main.ts import this class to start the app.
export class App {
  // A reactive value holding the app's title, from the CLI's starter code.
  // `protected` lets the template read it but hides it from other code.
  // `readonly` means the property can't be reassigned (the signal's value can
  // still change). Nothing in the error handling uses it, so you can keep it
  // or delete it, depending on whether app.html shows it.
  protected readonly title = signal('banking-frontend');
  // The interceptor publishes errors here. The root template reads and clears them.
  protected readonly notifications = inject(NotificationService);
}
