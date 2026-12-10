/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/services/notification.service.ts
 *
 * This is a small shared "mailbox" for one error message that the whole app
 * can use. One part of the app puts a message in, and another part shows it,
 * without the two needing to know about each other.
 *
 * Who uses it:
 *   - errorInterceptor calls showError(...) when an API request fails.
 *   - The ErrorMessage component reads `error()` and displays the text.
 *   - The Dismiss button in ErrorMessage calls clear() to hide the message.
 *
 * Limits to know about:
 *   - It holds ONE message at a time. A new showError replaces the old one.
 *   - Nothing clears the message automatically. Something has to call clear().
 */

// `Injectable` marks a class as a service that Angular can create and hand out.
// `signal` creates a reactive value: when it changes, anything that reads it
// (like a template) updates by itself.

import { Injectable, signal } from '@angular/core';

// `@Injectable` is a decorator: a label placed above a class that tells
// Angular something about it.
// `providedIn: 'root'` means Angular creates exactly ONE copy of this service
// for the whole app and shares it everywhere. The interceptor and the
// ErrorMessage component both get the same copy, which is why a message put in
// by one can be seen by the other.
@Injectable({ providedIn: 'root' })
// `export` lets other files import this class.
export class NotificationService {
  // A signal holds a value and updates templates that read it.
  // Only this service can change the value.
  //
  // `private` means only code inside this class can use this property.
  // `readonly` means the property can't be pointed at a different signal later.
  // (The value INSIDE the signal can still change with .set(...).)
  // `signal<string | null>(null)` creates a signal that holds either text
  // (an error message) or null (meaning "no error"). It starts as null.
    private readonly currentError = signal<string | null>(null);

  // A read-only view of the same signal, made public for other code to use.
  // Components can read it by calling `error()`, but they can't call .set() on
  // it, so changes have to go through showError and clear below.
    readonly error = this.currentError.asReadonly();

  // Stores a message so the app can display it.
  // `message: string` is the text to show. `: void` means the method gives
  // nothing back.
    showError(message: string): void {
        this.currentError.set(message);
    }

  // Removes the message so nothing is shown.
    clear(): void {
    // null means "no error", so the display hides itself.
        this.currentError.set(null);
    }
}