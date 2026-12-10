
/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/services/notification.service.spec.ts
 *
 * An automated test for NotificationService, the shared "mailbox" that holds
 * one error message. It walks through the service's whole life in order:
 *   starts empty -> shows a message -> a new message replaces it -> clear empties it.
 *
 * The "replaces" step matters: it records that the service holds ONE message at
 * a time, so a newer error overwrites an older one.
 */

// The class under test.
import { NotificationService } from './notification.service';

// `describe` groups related tests under one name.
describe('NotificationService', () => {
  // `it` defines one test. Its name says what should be true.
  it('publishes, replaces, and clears an error message', () => {
    // Create the service directly with `new`. This works because the service
    // needs nothing else from Angular, so no TestBed setup is required.
    const service = new NotificationService();

    // expect(actual).matcher(expected) is a check. If any check is false, the
    // test fails.
    // At the start there is no message. `error()` reads the signal; null = none.
    expect(service.error()).toBeNull();
    // Put a message in; reading it back should give the same text.
    service.showError('First error');
    expect(service.error()).toBe('First error');
    // A second message replaces the first. It is not added alongside it.
    service.showError('Second error');
    expect(service.error()).toBe('Second error');
    // clear() empties the mailbox again.
    service.clear();
    expect(service.error()).toBeNull();
  });
});