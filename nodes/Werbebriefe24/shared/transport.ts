// API client: one place for all requests to Werbebriefe24 (authentication, response envelope, error messages).
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describeNetworkError, translateApiError } from './errors';

export const CREDENTIAL_NAME = 'werbebriefe24Api';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 299;

export type ApiContext = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

export interface ApiRequestOptions {
	readonly qs?: IDataObject;
	readonly body?: object;
}

/** Checks the base URL from the credentials: https is required, http only for local development. */
export function normalizeBaseUrl(value: unknown): string {
	const trimmed = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
	const match = /^(https?):\/\/([^/?#]+)[^?#]*$/i.exec(trimmed);
	if (!match) throw new Error("The 'Base URL' in the credentials is invalid. Example: https://app.werbebriefe24.de/api/v1");
	const protocol = match[1].toLowerCase();
	const host = match[2].replace(/:\d+$/, '').toLowerCase();
	if (protocol === 'http' && !LOCAL_HOSTS.includes(host)) {
		throw new Error("The 'Base URL' in the credentials must start with https:// so that your credentials are sent encrypted.");
	}
	return trimmed;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Sends a request and returns the content of `data` from the response `{ status, message, data }`.
 * Error responses become a NodeApiError with an English message and the API's own message as description.
 */
export async function apiRequest(
	this: ApiContext,
	method: IHttpRequestMethods,
	path: string,
	options: ApiRequestOptions = {},
	itemIndex?: number,
): Promise<unknown> {
	const node = this.getNode();
	const credentials = await this.getCredentials(CREDENTIAL_NAME);

	let baseUrl: string;
	try {
		baseUrl = normalizeBaseUrl(credentials.baseUrl);
	} catch (error) {
		throw new NodeOperationError(node, (error as Error).message, { itemIndex });
	}

	const request: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		...(options.qs ? { qs: options.qs } : {}),
		...(options.body ? { body: options.body as IDataObject } : {}),
	};

	let response: { readonly statusCode?: unknown; readonly body?: unknown };
	try {
		response = await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_NAME, request);
	} catch (error) {
		const network = describeNetworkError(error);
		throw new NodeApiError(node, { message: network.description } as JsonObject, { ...network, itemIndex });
	}

	const status = typeof response?.statusCode === 'number' ? response.statusCode : 0;
	const envelope = isRecord(response?.body) ? response.body : null;
	if (status >= HTTP_OK_MIN && status <= HTTP_OK_MAX && envelope) return envelope.data;

	const apiMessage = typeof envelope?.message === 'string' ? envelope.message : undefined;
	const translated = translateApiError(status, apiMessage, envelope?.data);
	throw new NodeApiError(node, { message: apiMessage ?? '', status } as JsonObject, { ...translated, itemIndex });
}
