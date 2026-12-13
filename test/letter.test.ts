import { describe, expect, it } from 'vitest';
import {
	MAX_PDF_BYTES,
	ValidationError,
	buildPdfLetterBody,
	buildPriceBody,
	buildTemplateLetterBody,
} from '../nodes/Werbebriefe24/shared/letter';

const PDF = Buffer.from('%PDF-1.7\nInhalt');
const PRINT = { color: '1', mode: 'simplex' };
const TEMPLATE_ID = '3f2b8c1e-6a4d-4e0b-9f1a-2c7d5e8b9a10';
const STATIONERY_ID = '0b6f6f0e-5f0e-4a3a-9a0e-3d4f8a6a1c11';
const RECIPIENT = { lastName: 'Mustermann', street: 'Musterstraße 1', zip: '01067', city: 'Dresden' };

describe('buildPdfLetterBody', () => {
	it('builds the smallest request with the PDF as Base64', () => {
		const body = buildPdfLetterBody({ pdf: PDF, print: PRINT, options: {} });

		expect(body).toEqual({
			letter: {
				base64_file: PDF.toString('base64'),
				specification: { color: '1', mode: 'simplex', shipping: 'national' },
			},
		});
	});

	it('adds all optional fields under their API names', () => {
		const body = buildPdfLetterBody({
			pdf: PDF,
			fileName: 'Rechnung-1.pdf',
			print: { color: '4', mode: 'simplex', registered: 'r1' },
			options: {
				stationeryId: 'default',
				sendAt: '2026-12-24T09:00:00+01:00',
				costCenter: '  Projekt   A ',
				allowDuplicate: true,
			},
		});

		expect(body.letter).toMatchObject({
			filename_original: 'Rechnung-1.pdf',
			specification: { color: '4', mode: 'simplex', shipping: 'national' },
			registered: 'r1',
			stationery_id: 'default',
			send_at: '2026-12-24T09:00:00+01:00',
			cost_center: 'Projekt A',
			allow_duplicate: true,
		});
		expect(body.letter).not.toHaveProperty('release_now');
	});

	it('sends release_now only when requested', () => {
		const body = buildPdfLetterBody({ pdf: PDF, print: PRINT, options: { releaseNow: true } });

		expect(body.letter.release_now).toBe(true);
	});

	it('prefers the explicit file name over the binary file name', () => {
		const body = buildPdfLetterBody({ pdf: PDF, fileName: 'a.pdf', print: PRINT, options: { fileName: 'b.pdf' } });

		expect(body.letter.filename_original).toBe('b.pdf');
	});

	it('accepts a stationery id in UUID form', () => {
		const body = buildPdfLetterBody({ pdf: PDF, print: PRINT, options: { stationeryId: STATIONERY_ID } });

		expect(body.letter.stationery_id).toBe(STATIONERY_ID);
	});

	it('does not mutate its input', () => {
		const input = Object.freeze({ pdf: PDF, print: Object.freeze({ ...PRINT }), options: Object.freeze({ costCenter: 'A' }) });

		expect(() => buildPdfLetterBody(input)).not.toThrow();
	});

	it.each([
		['an empty file', { pdf: Buffer.alloc(0), print: PRINT, options: {} }, 'empty'],
		['a file that is not a PDF', { pdf: Buffer.from('PK\u0003\u0004 zip'), print: PRINT, options: {} }, 'not a PDF'],
		['an unknown color', { pdf: PDF, print: { color: '2', mode: 'simplex' }, options: {} }, "'Color'"],
		['an unknown mode', { pdf: PDF, print: { color: '1', mode: 'triplex' }, options: {} }, "'Print Mode'"],
		['an unknown registered type', { pdf: PDF, print: { ...PRINT, registered: 'r9' }, options: {} }, "'Registered Mail'"],
		['registered mail with duplex', { pdf: PDF, print: { color: '1', mode: 'duplex', registered: 'r2' }, options: {} }, 'single-sided'],
		['a stationery id that is no UUID', { pdf: PDF, print: PRINT, options: { stationeryId: 'abc' } }, "'Stationery'"],
		['send_at without time zone', { pdf: PDF, print: PRINT, options: { sendAt: '2026-12-24T09:00:00' } }, 'time zone'],
		['send_at that is no date', { pdf: PDF, print: PRINT, options: { sendAt: 'morgen+01:00' } }, "'Send At'"],
		['send_at together with release_now', { pdf: PDF, print: PRINT, options: { sendAt: '2026-12-24T09:00:00Z', releaseNow: true } }, 'cannot be used together'],
		['a cost center that is too long', { pdf: PDF, print: PRINT, options: { costCenter: 'x'.repeat(61) } }, '60'],
	])('rejects %s', (_name, input, expected) => {
		expect(() => buildPdfLetterBody(input)).toThrow(ValidationError);
		expect(() => buildPdfLetterBody(input)).toThrow(expected);
	});

	it('rejects a file above 20 MB', () => {
		const pdf = Buffer.concat([PDF, Buffer.alloc(MAX_PDF_BYTES)]);

		expect(() => buildPdfLetterBody({ pdf, print: PRINT, options: {} })).toThrow('20 MB');
	});
});

describe('buildTemplateLetterBody', () => {
	const base = { templateId: TEMPLATE_ID, recipient: RECIPIENT, variables: [], print: PRINT, options: {} };

	it('builds a template request with recipient and variables', () => {
		const body = buildTemplateLetterBody({
			...base,
			recipient: { salutation: 'Frau', firstName: ' Erika ', lastName: 'Mustermann', company: '', street: 'Musterstraße 1', zip: '01067', city: 'Dresden' },
			variables: [{ name: 'betrag', value: '12,50 €' }],
		});

		expect(body).toEqual({
			letter: {
				template_id: TEMPLATE_ID,
				specification: { color: '1', mode: 'simplex', shipping: 'national' },
				recipient: { salutation: 'Frau', first_name: 'Erika', last_name: 'Mustermann', street: 'Musterstraße 1', zip: '01067', city: 'Dresden', country: 'DE' },
				variables: { betrag: '12,50 €' },
			},
		});
	});

	it('omits variables when none are given and adds validate_only on request', () => {
		const body = buildTemplateLetterBody({ ...base, options: { validateOnly: true } });

		expect(body.letter).not.toHaveProperty('variables');
		expect(body.letter.validate_only).toBe(true);
	});

	it('accepts placeholder names that exist on every object', () => {
		const body = buildTemplateLetterBody({ ...base, variables: [{ name: 'constructor', value: 'a' }, { name: 'toString', value: 'b' }] });

		expect(body.letter.variables).toEqual({ constructor: 'a', tostring: 'b' });
	});

	it('accepts a company instead of a last name', () => {
		const body = buildTemplateLetterBody({ ...base, recipient: { ...RECIPIENT, lastName: '', company: 'Muster GmbH' } });

		expect(body.letter.recipient).toMatchObject({ company: 'Muster GmbH' });
		expect(body.letter.recipient).not.toHaveProperty('last_name');
	});

	it.each([
		['a template id that is no UUID', { ...base, templateId: 'vorlage-1' }, 'template'],
		['a missing street', { ...base, recipient: { ...RECIPIENT, street: ' ' } }, 'street'],
		['a missing city', { ...base, recipient: { ...RECIPIENT, city: '' } }, 'city'],
		['a zip with four digits', { ...base, recipient: { ...RECIPIENT, zip: '1067' } }, '5 digits'],
		['neither last name nor company', { ...base, recipient: { ...RECIPIENT, lastName: '' } }, 'last name or company'],
		['a recipient field above 100 characters', { ...base, recipient: { ...RECIPIENT, city: 'x'.repeat(101) } }, '100 characters'],
		['a line break in a recipient field', { ...base, recipient: { ...RECIPIENT, street: 'Weg 1\nHinterhaus' } }, 'line breaks'],
		['an invalid variable name', { ...base, variables: [{ name: 'mein-feld', value: 'x' }] }, 'mein-feld'],
		['an empty variable name', { ...base, variables: [{ name: ' ', value: 'x' }] }, 'needs a name'],
		['a duplicate variable name', { ...base, variables: [{ name: 'Betrag', value: '1' }, { name: 'betrag', value: '2' }] }, 'more than once'],
		['a variable value above 2000 characters', { ...base, variables: [{ name: 'text', value: 'x'.repeat(2001) }] }, '2000'],
		['more than 100 variables', { ...base, variables: Array.from({ length: 101 }, (_, i) => ({ name: `v${i}`, value: 'x' })) }, '100'],
		['registered mail with duplex', { ...base, print: { color: '1', mode: 'duplex', registered: 'r1' } }, 'single-sided'],
	])('rejects %s', (_name, input, expected) => {
		expect(() => buildTemplateLetterBody(input)).toThrow(ValidationError);
		expect(() => buildTemplateLetterBody(input)).toThrow(expected);
	});
});

describe('buildPriceBody', () => {
	it('builds the price request with the page count', () => {
		const body = buildPriceBody({ pages: 2, print: { color: '4', mode: 'duplex' } });

		expect(body).toEqual({ letter: { specification: { pages: 2, color: '4', mode: 'duplex', shipping: 'national' } } });
	});

	it('adds registered mail', () => {
		const body = buildPriceBody({ pages: 1, print: { color: '1', mode: 'simplex', registered: 'r2' } });

		expect(body.letter.registered).toBe('r2');
	});

	it.each([[0], [1.5], [Number.NaN], [-3]])('rejects %s pages', (pages) => {
		expect(() => buildPriceBody({ pages, print: PRINT })).toThrow("'Pages'");
	});

	it('rejects duplex for a single page', () => {
		expect(() => buildPriceBody({ pages: 1, print: { color: '1', mode: 'duplex' } })).toThrow('more than one page');
	});
});
