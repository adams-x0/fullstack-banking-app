import { ApiError } from '../../../core/models/api-error.model';
import {
  buildAmountRequest,
  buildTransferRequest,
  isOutcomeUnknown,
  MAX_AMOUNT_CENTS,
  parseAmount,
  TRANSACTION_MESSAGES as MESSAGES,
  toApiAmount,
  validateAccountId,
  validateAmountCents,
} from './transaction-validation.utils';

describe('transaction validation', () => {
  describe('parseAmount', () => {
    it.each([
      ['25', 2500],
      ['25.5', 2550],
      ['25.50', 2550],
      ['0.01', 1],
      ['.75', 75],
      ['10.', 1000],
      ['  42.10  ', 4210],
      ['$1,250.00', 125000],
      ['1,234,567.89', 123456789],
      ['007.10', 710],
      ['10.500', 1050],
      ['9999999999999.99', MAX_AMOUNT_CENTS],
    ])('reads "%s" as %i cents', (text, cents) => {
      expect(parseAmount(text)).toEqual({ valid: true, value: cents });
    });

    it.each([
      [12.5, 1250],
      [0.1, 10],
      [19.99, 1999],
      [100, 10000],
    ])('reads the number %d as %i cents', (amount, cents) => {
      expect(parseAmount(amount)).toEqual({ valid: true, value: cents });
    });

    it.each([
      ['', MESSAGES.amountRequired],
      ['   ', MESSAGES.amountRequired],
      [null, MESSAGES.amountRequired],
      [undefined, MESSAGES.amountRequired],
      ['abc', MESSAGES.amountInvalid],
      ['12abc', MESSAGES.amountInvalid],
      ['1.2.3', MESSAGES.amountInvalid],
      ['1e5', MESSAGES.amountInvalid],
      ['12,34', MESSAGES.amountInvalid],
      ['.', MESSAGES.amountInvalid],
      ['$', MESSAGES.amountInvalid],
      [Number.NaN, MESSAGES.amountInvalid],
      [Number.POSITIVE_INFINITY, MESSAGES.amountInvalid],
      ['0', MESSAGES.amountNotPositive],
      ['0.00', MESSAGES.amountNotPositive],
      ['-5', MESSAGES.amountNotPositive],
      ['-0.01', MESSAGES.amountNotPositive],
      [0, MESSAGES.amountNotPositive],
      [-3, MESSAGES.amountNotPositive],
      ['10.005', MESSAGES.amountFractionalCents],
      ['0.001', MESSAGES.amountFractionalCents],
      [0.1 + 0.2, MESSAGES.amountFractionalCents],
      ['10000000000000', MESSAGES.amountTooLarge],
      ['9999999999999.991', MESSAGES.amountFractionalCents],
      ['99999999999999999999', MESSAGES.amountTooLarge],
      [1e15, MESSAGES.amountTooLarge],
    ])('rejects %s', (input, message) => {
      expect(parseAmount(input)).toEqual({ valid: false, message });
    });
  });

  describe('validateAmountCents', () => {
    it('accepts whole cents from 1 to the limit', () => {
      expect(validateAmountCents(1)).toEqual({ valid: true, value: 1 });
      expect(validateAmountCents(MAX_AMOUNT_CENTS)).toEqual({
        valid: true,
        value: MAX_AMOUNT_CENTS,
      });
    });

    it.each([
      [0, MESSAGES.amountNotPositive],
      [-1, MESSAGES.amountNotPositive],
      [0.5, MESSAGES.amountFractionalCents],
      [MAX_AMOUNT_CENTS + 1, MESSAGES.amountTooLarge],
      [Number.NaN, MESSAGES.amountInvalid],
      [Number.POSITIVE_INFINITY, MESSAGES.amountTooLarge],
      ['100' as unknown as number, MESSAGES.amountInvalid],
    ])('rejects %s', (cents, message) => {
      expect(validateAmountCents(cents)).toEqual({ valid: false, message });
    });
  });

  describe('toApiAmount', () => {
    it.each([
      [1, '0.01'],
      [10, '0.1'],
      [1999, '19.99'],
      [12550, '125.5'],
      [100000, '1000'],
      [MAX_AMOUNT_CENTS, '9999999999999.99'],
    ])('writes %i cents as exactly %s in JSON', (cents, json) => {
      expect(JSON.stringify(toApiAmount(cents))).toBe(json);
    });

    it('never loses a cent for any two-decimal amount', () => {
      for (let cents = 1; cents <= 100_000; cents++) {
        const text = JSON.stringify(toApiAmount(cents));
        const [whole, fraction = ''] = text.split('.');
        expect(Number(whole) * 100 + Number(fraction.padEnd(2, '0'))).toBe(cents);
      }
    });
  });

  describe('validateAccountId', () => {
    it('turns a valid ID into a number', () => {
      expect(validateAccountId('1001')).toEqual({ valid: true, value: 1001 });
    });

    it.each(['', '0', '-1', '01', '1.5', 'abc', ' 1001', '99999999999999999999', null, undefined])(
      'rejects %s',
      (id) => {
        expect(validateAccountId(id)).toEqual({ valid: false, message: MESSAGES.accountRequired });
      },
    );
  });

  describe('request bodies', () => {
    it('builds { amount } for a deposit or withdrawal', () => {
      expect(buildAmountRequest(2550)).toEqual({ valid: true, value: { amount: 25.5 } });
      expect(buildAmountRequest(0)).toEqual({ valid: false, message: MESSAGES.amountNotPositive });
    });

    it('builds the transfer body with numeric account IDs', () => {
      expect(
        buildTransferRequest({
          sourceAccountId: '1001',
          destinationAccountId: '2002',
          amountCents: 100,
        }),
      ).toEqual({
        valid: true,
        value: { sourceAccountId: 1001, destinationAccountId: 2002, amount: 1 },
      });
    });

    it.each([
      ['the same account twice', '1001', '1001', 100, MESSAGES.sameAccount],
      ['no source', '', '2002', 100, MESSAGES.accountRequired],
      ['no destination', '1001', '', 100, MESSAGES.accountRequired],
      ['a negative amount', '1001', '2002', -100, MESSAGES.amountNotPositive],
      ['a fraction of a cent', '1001', '2002', 0.1, MESSAGES.amountFractionalCents],
    ])('refuses a transfer with %s', (_label, source, destination, amountCents, message) => {
      expect(
        buildTransferRequest({
          sourceAccountId: source,
          destinationAccountId: destination,
          amountCents,
        }),
      ).toEqual({ valid: false, message });
    });
  });

  describe('isOutcomeUnknown', () => {
    it.each([
      [new ApiError(0, 'UNKNOWN_ERROR', 'x'), true],
      [new ApiError(500, 'DATABASE_ERROR', 'x'), true],
      [new ApiError(504, 'UNKNOWN_ERROR', 'x'), true],
      [new ApiError(502, 'INVALID_RESPONSE', 'x'), true],
      // Regression: a 200 whose body Angular could not parse arrives as an error with status 200.
      [new ApiError(200, 'UNKNOWN_ERROR', 'x'), true],
      [new ApiError(201, 'UNKNOWN_ERROR', 'x'), true],
      [new ApiError(299, 'UNKNOWN_ERROR', 'x'), true],
      [new ApiError(300, 'UNKNOWN_ERROR', 'x'), false],
      [new ApiError(400, 'BAD_REQUEST', 'x'), false],
      [new ApiError(403, 'ACCESS_DENIED', 'x'), false],
      [new ApiError(404, 'RESOURCE_NOT_FOUND', 'x'), false],
      [new Error('not an API error'), false],
      [null, false],
    ])('%s → %s', (error, unknown) => {
      expect(isOutcomeUnknown(error)).toBe(unknown);
    });
  });
});
