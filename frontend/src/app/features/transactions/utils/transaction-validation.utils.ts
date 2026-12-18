import { ApiError } from '../../../core/models/api-error.model';
import type {
  AmountRequest,
  TransferInput,
  TransferRequest,
  Validation,
} from '../models/transaction.model';

/*
 * Checks for money operations, shared by the customer pages and, later, the admin pages.
 *
 * They mirror the backend's TransactionService so the user hears about a mistake before
 * anything is sent. They are a convenience only: the backend still checks ownership,
 * account status, funds and limits, and its answer is the one that counts.
 *
 * Amounts are whole cents inside the app (like Account.balanceCents), so no decimal
 * rounding can happen. They become dollars only in the request body (toApiAmount).
 */

/** The largest amount the backend accepts: $9,999,999,999,999.99 (NUMERIC(15,2)), in cents. */
export const MAX_AMOUNT_CENTS = 999_999_999_999_999;

/** Messages shown when a check fails. */
export const TRANSACTION_MESSAGES = {
  amountRequired: 'Enter an amount.',
  amountInvalid: 'Enter a valid amount, such as 25 or 25.50.',
  amountNotPositive: 'Amount must be greater than zero.',
  amountFractionalCents: 'Amount must not contain fractional cents.',
  amountTooLarge: 'Amount exceeds the supported limit.',
  accountRequired: 'Choose a valid account.',
  sameAccount: 'Source and destination accounts must be different.',
  invalidResponse:
    'The transaction was sent, but the response could not be read. Check your account before trying again.',
} as const;

function valid<T>(value: T): Validation<T> {
  return { valid: true, value };
}

function invalid<T>(message: string): Validation<T> {
  return { valid: false, message };
}

// Optional minus (so we can say "greater than zero"), optional "$", whole dollars written
// plainly or with correct thousands commas, then optional decimals.
const AMOUNT_PATTERN = /^(-)?\$?(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d*))?$/;

/**
 * Reads what the user typed (e.g. "25", "25.5", "$1,250.00") as whole cents.
 * A number from <input type="number"> is accepted too.
 *
 * Like the backend, trailing zeros are fine ("10.500") but a fraction of a cent is not ("10.005").
 * The text is read digit by digit, never through floating point, so no cent is lost.
 */
export function parseAmount(input: string | number | null | undefined): Validation<number> {
  let text: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return invalid(TRANSACTION_MESSAGES.amountInvalid);
    if (input <= 0) return invalid(TRANSACTION_MESSAGES.amountNotPositive);
    if (input > MAX_AMOUNT_CENTS / 100) return invalid(TRANSACTION_MESSAGES.amountTooLarge);
    text = String(input);
  } else {
    text = (input ?? '').trim();
  }

  if (text === '') return invalid(TRANSACTION_MESSAGES.amountRequired);

  const match = AMOUNT_PATTERN.exec(text);
  if (!match) return invalid(TRANSACTION_MESSAGES.amountInvalid);
  const [, minus, wholeText = '', fraction = ''] = match;
  const whole = wholeText.replaceAll(',', '');
  if (whole === '' && fraction === '') return invalid(TRANSACTION_MESSAGES.amountInvalid);

  const isZero = !/[1-9]/.test(whole + fraction);
  if (minus || isZero) return invalid(TRANSACTION_MESSAGES.amountNotPositive);
  if (/[1-9]/.test(fraction.slice(2))) return invalid(TRANSACTION_MESSAGES.amountFractionalCents);

  const centsText = (whole + fraction.slice(0, 2).padEnd(2, '0')).replace(/^0+/, '');
  if (centsText.length > String(MAX_AMOUNT_CENTS).length) {
    return invalid(TRANSACTION_MESSAGES.amountTooLarge);
  }
  return validateAmountCents(Number(centsText));
}

/** Checks an amount that is already in cents, e.g. one passed to TransactionService. */
export function validateAmountCents(cents: number): Validation<number> {
  if (typeof cents !== 'number' || Number.isNaN(cents)) {
    return invalid(TRANSACTION_MESSAGES.amountInvalid);
  }
  if (cents <= 0) return invalid(TRANSACTION_MESSAGES.amountNotPositive);
  if (cents > MAX_AMOUNT_CENTS) return invalid(TRANSACTION_MESSAGES.amountTooLarge);
  if (!Number.isInteger(cents)) return invalid(TRANSACTION_MESSAGES.amountFractionalCents);
  return valid(cents);
}

/**
 * Whole cents as the dollar number the backend reads into a BigDecimal: 12550 → 125.5.
 *
 * This is exact. Any amount up to MAX_AMOUNT_CENTS has at most 15 digits, and JSON.stringify
 * writes the shortest text that reads back as the same number, which is always the
 * two-decimal amount itself (e.g. "19.99", never "19.990000000000002").
 * Pass only a valid amount (see validateAmountCents).
 */
export function toApiAmount(cents: number): number {
  return cents / 100;
}

/** An account ID as the app keeps it ("1001") as the number the API expects. */
export function validateAccountId(id: string | null | undefined): Validation<number> {
  if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return invalid(TRANSACTION_MESSAGES.accountRequired);
  }
  return valid(Number(id));
}

/** The body for a deposit or withdrawal. */
export function buildAmountRequest(amountCents: number): Validation<AmountRequest> {
  const amount = validateAmountCents(amountCents);
  return amount.valid ? valid({ amount: toApiAmount(amount.value) }) : invalid(amount.message);
}

/** The body for a transfer: two different, valid accounts and a valid amount. */
export function buildTransferRequest(input: TransferInput): Validation<TransferRequest> {
  const source = validateAccountId(input.sourceAccountId);
  if (!source.valid) return invalid(source.message);
  const destination = validateAccountId(input.destinationAccountId);
  if (!destination.valid) return invalid(destination.message);
  if (source.value === destination.value) return invalid(TRANSACTION_MESSAGES.sameAccount);
  const amount = validateAmountCents(input.amountCents);
  if (!amount.valid) return invalid(amount.message);
  return valid({
    sourceAccountId: source.value,
    destinationAccountId: destination.value,
    amount: toApiAmount(amount.value),
  });
}

/**
 * True when a money request failed in a way that says nothing about whether the money moved:
 * no response at all (status 0), a server error (5xx), or a success we could not read.
 * "A success we could not read" covers two cases: our own INVALID_RESPONSE (the JSON was
 * read but isn't the expected account), and any 2xx error, which is what Angular reports
 * when the server answered 200 but the body was not valid JSON (errorInterceptor keeps
 * the 200 status). The server accepted the request, so the money may have moved.
 * The page should tell the user to check the account before submitting again, and must
 * never resend the request on its own.
 *
 * False for clear refusals such as 400 (e.g. insufficient funds), 403 or 404: nothing changed.
 */
export function isOutcomeUnknown(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 ||
      (error.status >= 200 && error.status < 300) ||
      error.status >= 500 ||
      error.code === 'INVALID_RESPONSE')
  );
}
