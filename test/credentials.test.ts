import { describe, expect, it } from 'vitest';
import { Werbebriefe24Api } from '../credentials/Werbebriefe24Api.credentials';

describe('Werbebriefe24Api credentials', () => {
	const credentials = new Werbebriefe24Api();
	const property = (name: string) => credentials.properties.find((p) => p.name === name);

	it('has key, secret, mode and base URL with safe defaults', () => {
		expect(credentials.name).toBe('werbebriefe24Api');
		expect(property('apiKey')?.typeOptions?.password).toBe(true);
		expect(property('apiSecret')?.typeOptions?.password).toBe(true);
		expect(property('apiKey')?.default).toBe('');
		expect(property('apiSecret')?.default).toBe('');
		expect(property('mode')?.default).toBe('test');
		expect((property('mode')?.options as Array<{ value: string }>).map((o) => o.value)).toEqual(['test', 'live']);
		expect(property('baseUrl')?.default).toBe('https://app.werbebriefe24.de/api/v1');
	});

	it('labels the fields in English', () => {
		expect(credentials.properties.map((p) => p.displayName)).toEqual(['API Key', 'API Secret', 'Mode', 'Base URL']);
	});

	it('sends key, secret and mode as headers', () => {
		expect(credentials.authenticate).toEqual({
			type: 'generic',
			properties: {
				headers: {
					'X-Api-Key': '={{$credentials.apiKey}}',
					'X-Api-Secret': '={{$credentials.apiSecret}}',
					'X-Api-Mode': '={{$credentials.mode}}',
				},
			},
		});
	});

	it('tests the connection with GET /balance', () => {
		expect(credentials.test.request).toMatchObject({ url: '/balance', method: 'GET' });
		expect(credentials.test.request.baseURL).toContain('$credentials.baseUrl');
	});
});
