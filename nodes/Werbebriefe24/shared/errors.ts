// Turns error responses of the Werbebriefe24 API into short English messages.
// The API itself answers in German; its message is passed through untranslated as the description.

export interface TranslatedError {
	/** Short explanation of what happened and what to do. */
	readonly message: string;
	/** The message of the API plus details (missing values, rejected rows). */
	readonly description: string;
	readonly httpCode: string;
}

const STATUS_MESSAGES: Readonly<Record<number, string>> = {
	400: 'The request is invalid. Check the values entered in the node.',
	401: "Authentication was rejected. Check 'API Key' and 'API Secret' in the credentials.",
	402: 'Your balance is too low. Top up your balance at Werbebriefe24.',
	403: 'Not allowed. Check that your account is enabled for this mode and that the data processing agreement is confirmed.',
	404: "Not found. Check the ID and the 'Base URL' in the credentials.",
	409: "This letter already exists (duplicate). To send it anyway, turn on 'Allow Duplicate'.",
	413: 'The request is too large. A file can be at most 20 MB.',
	422: 'The letter could not be processed. Check the file, the address and the values.',
	429: 'Too many requests (at most 120 per minute). Wait a moment and try again.',
};

const SERVER_ERROR_MIN = 500;
const SERVER_ERROR = 'Werbebriefe24 could not handle the request. Try again later.';
const NETWORK_ERROR = "Werbebriefe24 could not be reached. Check the 'Base URL' in the credentials and your connection.";

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function missingLine(data: Readonly<Record<string, unknown>>): string[] {
	const missing = data.missing;
	if (!Array.isArray(missing)) return [];
	const names = missing.filter((name): name is string => typeof name === 'string');
	return names.length > 0 ? [`Missing values: ${names.join(', ')}`] : [];
}

function rowLines(data: Readonly<Record<string, unknown>>): string[] {
	const errors = data.errors;
	if (!Array.isArray(errors)) return [];
	return errors.flatMap((entry) => {
		if (!isRecord(entry) || typeof entry.message !== 'string') return [];
		return [typeof entry.row === 'number' ? `Row ${entry.row}: ${entry.message}` : entry.message];
	});
}

export function translateApiError(status: number, apiMessage?: string, data?: unknown): TranslatedError {
	const message =
		STATUS_MESSAGES[status] ??
		(status >= SERVER_ERROR_MIN ? SERVER_ERROR : `Unexpected response from Werbebriefe24 (HTTP ${status}).`);
	const details = isRecord(data) ? [...missingLine(data), ...rowLines(data)] : [];
	const description = [apiMessage ?? '', ...details].filter((line) => line !== '').join('\n');
	return { message, description, httpCode: String(status) };
}

export function describeNetworkError(error: unknown): { readonly message: string; readonly description: string } {
	const description = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
	return { message: NETWORK_ERROR, description };
}
