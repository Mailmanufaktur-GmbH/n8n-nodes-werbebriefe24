import { describe, expect, it } from 'vitest';
import { describeNetworkError, translateApiError } from '../nodes/Werbebriefe24/shared/errors';

describe('translateApiError', () => {
	it('explains 401 as a credentials problem', () => {
		const result = translateApiError(401, 'Zugangsdaten fehlen oder sind ungültig.');

		expect(result.message).toContain('Authentication was rejected');
		expect(result.httpCode).toBe('401');
		expect(result.description).toContain('Zugangsdaten fehlen oder sind ungültig.');
	});

	it('explains 402 as insufficient balance', () => {
		const result = translateApiError(402, 'Dein Guthaben reicht für diesen Brief nicht aus.');

		expect(result.message).toContain('balance is too low');
		expect(result.httpCode).toBe('402');
	});

	it('explains 403 and keeps the reason given by the API', () => {
		const result = translateApiError(403, 'Bitte bestätige zuerst den AV-Vertrag in der Plattform (Menü AV-Vertrag).');

		expect(result.message).toContain('Not allowed');
		expect(result.description).toContain('AV-Vertrag');
	});

	it('explains 429 as rate limit', () => {
		const result = translateApiError(429, 'Zu viele Anfragen. Bitte kurz warten.');

		expect(result.message).toContain('Too many requests');
		expect(result.message).toContain('120');
	});

	it.each([
		[400, 'request is invalid'],
		[404, 'Not found'],
		[409, 'duplicate'],
		[413, 'too large'],
		[422, 'could not be processed'],
		[500, 'Try again later'],
		[503, 'Try again later'],
	])('translates status %i', (status, expected) => {
		expect(translateApiError(status, 'x').message).toContain(expected);
	});

	it('falls back to a generic message for an unknown status', () => {
		const result = translateApiError(418, undefined);

		expect(result.message).toContain('HTTP 418');
		expect(result.description).toBe('');
	});

	it('lists missing template values from data.missing', () => {
		const result = translateApiError(422, 'Es fehlen Werte für: betrag.', { missing: ['betrag', 'datum'] });

		expect(result.description).toContain('Missing values: betrag, datum');
	});

	it('lists row errors from data.errors', () => {
		const result = translateApiError(422, '2 Zeilen sind unvollständig oder ungültig.', {
			errors: [
				{ row: 1, message: 'Es fehlen Werte für: plz.' },
				{ row: 3, message: 'Es fehlen Werte für: ort.' },
			],
		});

		expect(result.description).toContain('Row 1: Es fehlen Werte für: plz.');
		expect(result.description).toContain('Row 3: Es fehlen Werte für: ort.');
	});

	it('passes the German API message through untranslated', () => {
		const apiMessage = 'Dein Guthaben reicht für diesen Brief nicht aus.';

		const result = translateApiError(402, apiMessage);

		expect(result.description).toBe(apiMessage);
	});

	it.each([[400], [401], [402], [403], [404], [409], [413], [422], [429], [500], [418]])(
		'avoids discouraged words and non-ASCII text in the message for status %i',
		(status) => {
			const { message } = translateApiError(status, 'x');

			expect(message).not.toMatch(/\b(error|problem|failure|mistake)\b/i);
			expect(message).toMatch(/^[\x20-\x7e]+$/);
		},
	);

	it('ignores malformed data without throwing', () => {
		const result = translateApiError(422, 'x', { missing: 'kein Array', errors: [null, 7] });

		expect(result.description).toBe('x');
	});
});

describe('describeNetworkError', () => {
	it('returns an English message and keeps the technical reason', () => {
		const result = describeNetworkError(new Error('connect ECONNREFUSED'));

		expect(result.message).toContain('could not be reached');
		expect(result.description).toContain('ECONNREFUSED');
	});

	it('handles non-error values', () => {
		expect(describeNetworkError('kaputt').description).toBe('kaputt');
		expect(describeNetworkError(undefined).description).toBe('');
	});
});
