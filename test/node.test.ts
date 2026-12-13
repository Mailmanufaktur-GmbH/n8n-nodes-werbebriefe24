import { describe, expect, it } from 'vitest';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { IDataObject, IExecuteFunctions, ILoadOptionsFunctions } from 'n8n-workflow';
import { Werbebriefe24 } from '../nodes/Werbebriefe24/Werbebriefe24.node';
import { BASE_URL, createContext, errorResponse, okResponse } from './helpers/context';

const node = new Werbebriefe24();
const run = (context: unknown) => node.execute.call(context as IExecuteFunctions);
const requestOf = (mock: { mock: { calls: unknown[][] } }, index = 0) => mock.mock.calls[index][1] as IDataObject;

const TEMPLATE_ID = '3f2b8c1e-6a4d-4e0b-9f1a-2c7d5e8b9a10';
const PRINTJOB = { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', filename_original: 'Rechnung.pdf', pages: 1, price: 1.01, status: 'draft', test: true };

describe('Werbebriefe24 node description', () => {
	it('offers the agreed resources and requires the credentials', () => {
		const { description } = node;
		const resource = description.properties.find((p) => p.name === 'resource');

		expect(description.name).toBe('werbebriefe24');
		expect(description.credentials).toEqual([{ name: 'werbebriefe24Api', required: true }]);
		expect((resource?.options as Array<{ value: string }>).map((o) => o.value).sort()).toEqual(
			['balance', 'letter', 'price', 'stationery', 'template'].sort(),
		);
	});

	it('labels resources and operations in English, following the n8n naming conventions', () => {
		const { properties } = node.description;
		const resource = properties.find((p) => p.name === 'resource');
		const operations = properties
			.filter((p) => p.name === 'operation')
			.flatMap((p) => (p.options ?? []) as Array<{ name: string; value: string; action: string }>);

		expect((resource?.options as Array<{ name: string }>).map((o) => o.name)).toEqual([
			'Balance',
			'Letter',
			'Price',
			'Stationery',
			'Template',
		]);
		expect(operations.map((o) => `${o.name}|${o.value}|${o.action}`)).toEqual([
			'Get Many|getAll|Get many letters',
			'Send From Template|sendTemplate|Send letter from template',
			'Send PDF|sendPdf|Send PDF as letter',
			'Calculate|calculate|Calculate price',
			'Get|get|Get balance',
			'Get Many|getAll|Get many templates',
			'Get Many|getAll|Get many stationery',
		]);
	});

	it('contains no German text in any label, description, placeholder or option', () => {
		const texts: string[] = [];
		const collect = (value: unknown): void => {
			if (typeof value === 'string') texts.push(value);
			else if (Array.isArray(value)) value.forEach(collect);
			else if (typeof value === 'object' && value !== null) Object.values(value).forEach(collect);
		};
		collect(node.description);

		expect(texts.filter((text) => /[äöüßÄÖÜ„“]/.test(text))).toEqual([]);
	});
});

describe('Werbebriefe24 execute', () => {
	it('reads the balance', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource: 'balance', operation: 'get' }],
			responses: [okResponse({ balance: 54.89, currency: 'EUR' })],
		});

		const [items] = await run(context);

		expect(items).toEqual([{ json: { balance: 54.89, currency: 'EUR' }, pairedItem: { item: 0 } }]);
		expect(requestOf(httpRequestWithAuthentication)).toMatchObject({ method: 'GET', url: `${BASE_URL}/balance` });
	});

	it('sends a PDF from the binary input as Base64', async () => {
		const pdf = Buffer.from('%PDF-1.7 Rechnung');
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [
				{
					resource: 'letter',
					operation: 'sendPdf',
					binaryPropertyName: 'data',
					color: '4',
					printMode: 'simplex',
					options: { registered: 'r1', costCenter: 'K-1', stationeryId: 'default' },
				},
			],
			binary: pdf,
			binaryFileName: 'Rechnung.pdf',
			responses: [okResponse(PRINTJOB, 201)],
		});

		const [items] = await run(context);

		expect(items[0].json).toEqual(PRINTJOB);
		const request = requestOf(httpRequestWithAuthentication);
		expect(request).toMatchObject({ method: 'POST', url: `${BASE_URL}/printjobs` });
		expect(request.body).toEqual({
			letter: {
				base64_file: pdf.toString('base64'),
				filename_original: 'Rechnung.pdf',
				stationery_id: 'default',
				cost_center: 'K-1',
				specification: { color: '4', mode: 'simplex', shipping: 'national' },
				registered: 'r1',
			},
		});
		expect(context.helpers.getBinaryDataBuffer).toHaveBeenCalledWith(0, 'data');
	});

	it('rejects a non-PDF file without calling the API', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource: 'letter', operation: 'sendPdf', binaryPropertyName: 'data', color: '1', printMode: 'simplex', options: {} }],
			binary: Buffer.from('nur Text'),
		});

		const error = await run(context).catch((e: unknown) => e);

		expect(error).toBeInstanceOf(NodeOperationError);
		expect((error as NodeOperationError).message).toContain('not a PDF');
		expect((error as NodeOperationError).context.itemIndex).toBe(0);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('sends a letter from a template', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [
				{
					resource: 'letter',
					operation: 'sendTemplate',
					templateId: TEMPLATE_ID,
					salutation: 'Frau',
					firstName: 'Erika',
					lastName: 'Mustermann',
					company: '',
					street: 'Musterstraße 1',
					zip: '10115',
					city: 'Berlin',
					variables: { variable: [{ name: 'betrag', value: '12,50 €' }] },
					color: '1',
					printMode: 'simplex',
					options: { validateOnly: true },
				},
			],
			responses: [okResponse({ validated: true, pages: 1, priceNet: 0.85, priceGross: 1.01, currency: 'EUR', warnings: [] })],
		});

		const [items] = await run(context);

		expect(items[0].json).toMatchObject({ validated: true, priceGross: 1.01 });
		expect(requestOf(httpRequestWithAuthentication).body).toEqual({
			letter: {
				template_id: TEMPLATE_ID,
				specification: { color: '1', mode: 'simplex', shipping: 'national' },
				recipient: { salutation: 'Frau', first_name: 'Erika', last_name: 'Mustermann', street: 'Musterstraße 1', zip: '10115', city: 'Berlin', country: 'DE' },
				variables: { betrag: '12,50 €' },
				validate_only: true,
			},
		});
	});

	it('sends a template letter without variables', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [
				{ resource: 'letter', operation: 'sendTemplate', templateId: TEMPLATE_ID, lastName: 'Mustermann', street: 'Weg 1', zip: '10115', city: 'Berlin', variables: {}, color: '1', printMode: 'simplex', options: {} },
			],
			responses: [okResponse(PRINTJOB, 201)],
		});

		await run(context);

		expect((requestOf(httpRequestWithAuthentication).body as { letter: IDataObject }).letter).not.toHaveProperty('variables');
	});

	it('lists letters with a filter and returns one item per letter', async () => {
		const jobs = [{ ...PRINTJOB, id: 'a' }, { ...PRINTJOB, id: 'b' }, { ...PRINTJOB, id: 'c' }];
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource: 'letter', operation: 'getAll', filter: 'done', returnAll: false, limit: 2 }],
			responses: [okResponse(jobs)],
		});

		const [items] = await run(context);

		expect(items.map((item) => item.json.id)).toEqual(['a', 'b']);
		expect(requestOf(httpRequestWithAuthentication)).toMatchObject({ method: 'GET', url: `${BASE_URL}/printjobs`, qs: { filter: 'done' } });
	});

	it('lists all letters without a filter when "all" is chosen', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource: 'letter', operation: 'getAll', filter: 'all', returnAll: true }],
			responses: [okResponse([PRINTJOB])],
		});

		const [items] = await run(context);

		expect(items).toHaveLength(1);
		expect(requestOf(httpRequestWithAuthentication)).not.toHaveProperty('qs');
	});

	it('rejects an unknown list filter', async () => {
		const { context } = createContext({ parameters: [{ resource: 'letter', operation: 'getAll', filter: 'kaputt', returnAll: true }] });

		await expect(run(context)).rejects.toThrow("'Status'");
	});

	it('calculates a price', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource: 'price', operation: 'calculate', pages: 2, color: '1', printMode: 'duplex', registered: '' }],
			responses: [okResponse({ pages: 2, priceNet: 1.69, priceGross: 2.01, currency: 'EUR' })],
		});

		const [items] = await run(context);

		expect(items[0].json).toEqual({ pages: 2, priceNet: 1.69, priceGross: 2.01, currency: 'EUR' });
		const request = requestOf(httpRequestWithAuthentication);
		expect(request).toMatchObject({ method: 'POST', url: `${BASE_URL}/price` });
		expect(request.body).toEqual({ letter: { specification: { pages: 2, color: '1', mode: 'duplex', shipping: 'national' } } });
	});

	it.each([
		['template', '/templates', [{ id: TEMPLATE_ID, name: 'Mahnung', placeholders: ['betrag'] }]],
		['stationery', '/stationery', [{ id: 's1', name: 'Standard', default: true, followup: 'none' }]],
	])('lists %s', async (resource, path, data) => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ resource, operation: 'getAll' }],
			responses: [okResponse(data)],
		});

		const [items] = await run(context);

		expect(items.map((item) => item.json)).toEqual(data);
		expect(requestOf(httpRequestWithAuthentication)).toMatchObject({ method: 'GET', url: `${BASE_URL}${path}` });
	});

	it('throws an English NodeApiError when the balance is too low', async () => {
		const { context } = createContext({
			parameters: [{ resource: 'letter', operation: 'sendPdf', binaryPropertyName: 'data', color: '1', printMode: 'simplex', options: {} }],
			responses: [errorResponse(402, 'Dein Guthaben reicht für diesen Brief nicht aus. Bitte lade dein Guthaben auf.')],
		});

		const error = await run(context).catch((e: unknown) => e);

		expect(error).toBeInstanceOf(NodeApiError);
		expect((error as NodeApiError).message).toContain('balance is too low');
		expect((error as NodeApiError).context.itemIndex).toBe(0);
	});

	it('continues with the next item when continueOnFail is on', async () => {
		const { context } = createContext({
			parameters: [
				{ resource: 'balance', operation: 'get' },
				{ resource: 'balance', operation: 'get' },
				{ resource: 'price', operation: 'calculate', pages: 0, color: '1', printMode: 'simplex', registered: '' },
			],
			responses: [errorResponse(429, 'Zu viele Anfragen. Bitte kurz warten.'), okResponse({ balance: 1, currency: 'EUR' })],
			continueOnFail: true,
		});

		const [items] = await run(context);

		expect(items).toHaveLength(3);
		expect(items[0].json).toMatchObject({ httpCode: '429', description: 'Zu viele Anfragen. Bitte kurz warten.' });
		expect(String(items[0].json.error)).toContain('Too many requests');
		expect(items[0].pairedItem).toEqual({ item: 0 });
		expect(items[1].json).toEqual({ balance: 1, currency: 'EUR' });
		expect(String(items[2].json.error)).toContain("'Pages'");
		expect(items[2].pairedItem).toEqual({ item: 2 });
	});

	it('rejects an unknown operation', async () => {
		const { context } = createContext({ parameters: [{ resource: 'letter', operation: 'loeschen' }] });

		await expect(run(context)).rejects.toThrow('not supported');
	});

	it('reports missing binary data as an operation error', async () => {
		const { context } = createContext({
			parameters: [{ resource: 'letter', operation: 'sendPdf', binaryPropertyName: 'data', color: '1', printMode: 'simplex', options: {} }],
			binary: new Error('No binary data'),
		});

		await expect(run(context)).rejects.toBeInstanceOf(NodeOperationError);
	});

	it('wraps a non-object answer into an item', async () => {
		const { context } = createContext({
			parameters: [{ resource: 'balance', operation: 'get' }],
			responses: [{ statusCode: 200, body: { status: 200, message: 'OK' } }],
		});

		const [items] = await run(context);

		expect(items).toEqual([{ json: {}, pairedItem: { item: 0 } }]);
	});
});

describe('Werbebriefe24 loadOptions', () => {
	const load = (name: 'getTemplates' | 'getStationery', context: unknown) =>
		node.methods.loadOptions[name].call(context as ILoadOptionsFunctions);

	it('offers the templates by name', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			responses: [okResponse([{ id: TEMPLATE_ID, name: 'Mahnung', placeholders: ['betrag', 'nachname'] }, { id: 'x', name: 'Leer', placeholders: [] }, { kaputt: true }])],
		});

		const options = await load('getTemplates', context);

		expect(options).toEqual([
			{ name: 'Mahnung', value: TEMPLATE_ID, description: 'Placeholders: betrag, nachname' },
			{ name: 'Leer', value: 'x', description: 'No placeholders' },
		]);
		expect(requestOf(httpRequestWithAuthentication).url).toBe(`${BASE_URL}/templates`);
	});

	it('offers the stationery with the account default first', async () => {
		const { context } = createContext({
			responses: [okResponse([{ id: 's1', name: 'Kopfbogen', default: true, followup: 'none' }, { id: 's2', name: 'Neutral', default: false, followup: 'none' }])],
		});

		const options = await load('getStationery', context);

		expect(options).toEqual([
			{ name: 'Default Stationery', value: 'default', description: 'The default stationery of your account' },
			{ name: 'Kopfbogen (Default)', value: 's1' },
			{ name: 'Neutral', value: 's2' },
		]);
	});

	it('returns no template options when the API answers without a list', async () => {
		const { context } = createContext({ responses: [okResponse({})] });

		await expect(load('getTemplates', context)).resolves.toEqual([]);
	});
});
