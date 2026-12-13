import { describe, expect, it } from 'vitest';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { IExecuteFunctions } from 'n8n-workflow';
import { apiRequest, normalizeBaseUrl } from '../nodes/Werbebriefe24/shared/transport';
import { BASE_URL, createContext, errorResponse, okResponse } from './helpers/context';

const call = (ctx: unknown, ...args: Parameters<typeof apiRequest> extends [...infer R] ? R : never) =>
	apiRequest.call(ctx as IExecuteFunctions, ...args);

describe('normalizeBaseUrl', () => {
	it('removes trailing slashes and surrounding spaces', () => {
		expect(normalizeBaseUrl(' https://app.werbebriefe24.de/api/v1// ')).toBe(BASE_URL);
	});

	it('allows http for local development hosts only', () => {
		expect(normalizeBaseUrl('http://localhost:3000/api/v1')).toBe('http://localhost:3000/api/v1');
		expect(normalizeBaseUrl('http://127.0.0.1:3000/api/v1')).toBe('http://127.0.0.1:3000/api/v1');
		expect(() => normalizeBaseUrl('http://example.org/api/v1')).toThrow('https');
	});

	it.each([[''], [undefined], [42], ['ftp://x'], ['app.werbebriefe24.de'], ['https://'], ['https://x.example/api/v1?a=1'], ['https://x.example/api/v1#teil']])('rejects %s', (value) => {
		expect(() => normalizeBaseUrl(value)).toThrow("'Base URL'");
	});
});

describe('apiRequest', () => {
	it('sends an authenticated GET and returns the data of the envelope', async () => {
		const { context, httpRequestWithAuthentication } = createContext({ responses: [okResponse({ balance: 54.89, currency: 'EUR' })] });

		const data = await call(context, 'GET', '/balance');

		expect(data).toEqual({ balance: 54.89, currency: 'EUR' });
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
		const [credentialType, request] = httpRequestWithAuthentication.mock.calls[0] as unknown as [string, Record<string, unknown>];
		expect(credentialType).toBe('werbebriefe24Api');
		expect(request).toMatchObject({
			method: 'GET',
			url: `${BASE_URL}/balance`,
			json: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		});
		expect(request).not.toHaveProperty('body');
	});

	it('passes query and body without putting credentials into them', async () => {
		const { context, httpRequestWithAuthentication } = createContext({ responses: [okResponse([]), okResponse({}, 201)] });
		const body = Object.freeze({ letter: Object.freeze({ base64_file: 'AAAA' }) });

		await call(context, 'GET', '/printjobs', { qs: { filter: 'done' } });
		await call(context, 'POST', '/printjobs', { body });

		const requests = httpRequestWithAuthentication.mock.calls.map((c) => (c as unknown as [string, Record<string, unknown>])[1]);
		expect(requests[0].qs).toEqual({ filter: 'done' });
		expect(requests[1].body).toEqual(body);
		expect(JSON.stringify(requests)).not.toContain('apiSecret');
	});

	it('uses the base URL from the credentials', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			responses: [okResponse([])],
			credentials: { baseUrl: 'http://localhost:3000/api/v1/' },
		});

		await call(context, 'GET', '/templates');

		const [, request] = httpRequestWithAuthentication.mock.calls[0] as unknown as [string, Record<string, unknown>];
		expect(request.url).toBe('http://localhost:3000/api/v1/templates');
	});

	it('rejects an invalid base URL before any request is sent', async () => {
		const { context, httpRequestWithAuthentication } = createContext({ credentials: { baseUrl: 'nix' } });

		await expect(call(context, 'GET', '/balance')).rejects.toBeInstanceOf(NodeOperationError);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it.each([
		[401, 'Zugangsdaten fehlen oder sind ungültig.', 'Authentication was rejected'],
		[402, 'Dein Guthaben reicht für diesen Brief nicht aus. Bitte lade dein Guthaben auf.', 'balance is too low'],
		[403, 'Der Livebetrieb ist für dein Konto nicht aktiviert. Schalte unter Einstellungen auf Live.', 'Not allowed'],
		[429, 'Zu viele Anfragen. Bitte kurz warten.', 'Too many requests'],
	])('turns HTTP %i into an English NodeApiError with the API message as description', async (status, apiMessage, expected) => {
		const { context } = createContext({ responses: [errorResponse(status, apiMessage)] });

		const error = await call(context, 'GET', '/balance', {}, 3).catch((e: unknown) => e);

		expect(error).toBeInstanceOf(NodeApiError);
		const apiError = error as NodeApiError;
		expect(apiError.message).toContain(expected);
		expect(apiError.description).toContain(apiMessage);
		expect(apiError.httpCode).toBe(String(status));
		expect(apiError.context.itemIndex).toBe(3);
	});

	it('includes missing template values of a 422 in the description', async () => {
		const { context } = createContext({ responses: [errorResponse(422, 'Es fehlen Werte für: betrag.', { missing: ['betrag'] })] });

		const error = (await call(context, 'POST', '/printjobs', { body: {} }).catch((e: unknown) => e)) as NodeApiError;

		expect(error.description).toContain('Missing values: betrag');
	});

	it('reports a network failure in English', async () => {
		const { context } = createContext({ responses: [new Error('getaddrinfo ENOTFOUND')] });

		const error = (await call(context, 'GET', '/balance').catch((e: unknown) => e)) as NodeApiError;

		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toContain('could not be reached');
		expect(error.description).toContain('ENOTFOUND');
	});

	it.each([
		['a string body', { statusCode: 200, body: '<html>' }],
		['a missing body', { statusCode: 200, body: undefined }],
		['an HTML error page', { statusCode: 502, body: '<html>Bad Gateway</html>' }],
	])('handles %s without crashing', async (_name, response) => {
		const { context } = createContext({ responses: [response] });

		await expect(call(context, 'GET', '/balance')).rejects.toBeInstanceOf(NodeApiError);
	});

	it('returns undefined data for a success without data', async () => {
		const { context } = createContext({ responses: [{ statusCode: 200, body: { status: 200, message: 'OK' } }] });

		await expect(call(context, 'GET', '/balance')).resolves.toBeUndefined();
	});
});
