import { vi } from 'vitest';
import type { IDataObject, INode } from 'n8n-workflow';

export const NODE: INode = {
	id: 'node-1',
	name: 'Werbebriefe24',
	type: 'n8n-nodes-werbebriefe24.werbebriefe24',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

export const BASE_URL = 'https://app.werbebriefe24.de/api/v1';

export interface FakeResponse {
	readonly statusCode: number;
	readonly body: unknown;
}

export const okResponse = (data: unknown, status = 200): FakeResponse => ({
	statusCode: status,
	body: { status, message: 'OK', data },
});

export const errorResponse = (status: number, message: string, data?: unknown): FakeResponse => ({
	statusCode: status,
	body: data === undefined ? { status, message } : { status, message, data },
});

/** Smallest shared context for transport, node and trigger; HTTP is always mocked. */
export function createContext(options: {
	readonly responses?: ReadonlyArray<FakeResponse | Error>;
	readonly credentials?: IDataObject;
	readonly parameters?: ReadonlyArray<IDataObject>;
	readonly continueOnFail?: boolean;
	readonly staticData?: IDataObject;
	readonly mode?: string;
	readonly binary?: Buffer | Error;
	readonly binaryFileName?: string;
	readonly items?: number;
}) {
	const queue = [...(options.responses ?? [])];
	const httpRequestWithAuthentication = vi.fn(async () => {
		const next = queue.shift();
		if (next === undefined) throw new Error('No mock response queued for this request');
		if (next instanceof Error) throw next;
		return next;
	});
	const parameters = options.parameters ?? [{}];
	const staticData = options.staticData ?? {};
	const itemCount = options.items ?? parameters.length;

	const context = {
		getNode: () => NODE,
		getCredentials: vi.fn(async () => options.credentials ?? { apiKey: 'k', apiSecret: 's', mode: 'test', baseUrl: BASE_URL }),
		getInputData: () => Array.from({ length: itemCount }, () => ({ json: {} })),
		getNodeParameter: vi.fn((name: string, index?: number, fallback?: unknown) => {
			const set = parameters[index ?? 0] ?? {};
			return name in set ? set[name] : fallback;
		}),
		continueOnFail: () => options.continueOnFail ?? false,
		getWorkflowStaticData: vi.fn(() => staticData),
		getMode: () => options.mode ?? 'trigger',
		helpers: {
			httpRequestWithAuthentication,
			getBinaryDataBuffer: vi.fn(async () => {
				if (options.binary instanceof Error) throw options.binary;
				return options.binary ?? Buffer.from('%PDF-1.7 test');
			}),
			assertBinaryData: vi.fn(() => ({ fileName: options.binaryFileName, mimeType: 'application/pdf', data: '' })),
			returnJsonArray: (data: IDataObject | IDataObject[]) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (items: Array<{ json: IDataObject }>, meta: { itemData: { item: number } }) =>
				items.map((item) => ({ ...item, pairedItem: meta.itemData })),
		},
	};
	return { context, httpRequestWithAuthentication, staticData };
}
