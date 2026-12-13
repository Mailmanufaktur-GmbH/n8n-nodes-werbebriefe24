import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class Werbebriefe24Api implements ICredentialType {
	name = 'werbebriefe24Api';

	displayName = 'Werbebriefe24 API';

	icon: Icon = { light: 'file:../icons/werbebriefe24.svg', dark: 'file:../icons/werbebriefe24.dark.svg' };

	documentationUrl = 'https://app.werbebriefe24.de/docs/api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Create the key in your Werbebriefe24 account under "API-Zugang" (API access)',
		},
		{
			displayName: 'API Secret',
			name: 'apiSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'The secret is shown only once, when you create the key',
		},
		{
			displayName: 'Mode',
			name: 'mode',
			type: 'options',
			options: [
				{
					name: 'Test',
					value: 'test',
					description: 'Letters are created and checked, but not printed and not charged',
				},
				{
					name: 'Live',
					value: 'live',
					description: 'Real mailing: letters are printed, mailed and charged',
				},
			],
			default: 'test',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.werbebriefe24.de/api/v1',
			required: true,
			description: 'Address of the API. Change it only if you use a different environment.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-Api-Key': '={{$credentials.apiKey}}',
				'X-Api-Secret': '={{$credentials.apiSecret}}',
				'X-Api-Mode': '={{$credentials.mode}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/balance',
			method: 'GET',
		},
	};
}
