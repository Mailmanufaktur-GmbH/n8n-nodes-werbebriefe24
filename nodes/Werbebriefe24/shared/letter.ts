// Builds the requests to the Werbebriefe24 API (letter object) and validates the input up front.
// Pure logic: no access to n8n or the network; inputs are never modified.

export const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_COST_CENTER = 60;
const MAX_RECIPIENT_FIELD = 100;
const MAX_VARIABLES = 100;
const MAX_VARIABLE_LENGTH = 2000;
const PDF_HEADER = '%PDF-';
const PDF_HEADER_SEARCH_BYTES = 1024;
const SHIPPING_NATIONAL = 'national';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZIP_RE = /^\d{5}$/;
const VARIABLE_NAME_RE = /^[a-z_][a-z0-9_]*$/i;
const TIME_ZONE_RE = /(Z|[+-]\d{2}:?\d{2})$/i;
const CONTROL_RE = /[\u0000-\u001f\u007f]/; // eslint-disable-line no-control-regex
const CONTROL_GLOBAL_RE = /[\u0000-\u001f\u007f]/g; // eslint-disable-line no-control-regex

const COLORS = ['1', '4'];
const MODES = ['simplex', 'duplex'];
const REGISTERED = ['r1', 'r2'];

/** Invalid input that the node shows as a readable message (without calling the API). */
export class ValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ValidationError';
	}
}

export interface PrintOptions {
	readonly color: string;
	readonly mode: string;
	readonly registered?: string;
}

export interface LetterOptions {
	readonly fileName?: string;
	readonly stationeryId?: string;
	readonly releaseNow?: boolean;
	readonly sendAt?: string;
	readonly costCenter?: string;
	readonly allowDuplicate?: boolean;
	readonly validateOnly?: boolean;
}

export interface RecipientInput {
	readonly salutation?: string;
	readonly firstName?: string;
	readonly lastName?: string;
	readonly company?: string;
	readonly street?: string;
	readonly zip?: string;
	readonly city?: string;
}

export interface VariableInput {
	readonly name: string;
	readonly value: string;
}

export interface Specification {
	readonly color: string;
	readonly mode: string;
	readonly shipping: string;
	readonly pages?: number;
}

export interface LetterPayload {
	readonly specification: Specification;
	readonly base64_file?: string;
	readonly template_id?: string;
	readonly filename_original?: string;
	readonly registered?: string;
	readonly stationery_id?: string;
	readonly release_now?: true;
	readonly send_at?: string;
	readonly cost_center?: string;
	readonly allow_duplicate?: true;
	readonly validate_only?: true;
	readonly recipient?: Readonly<Record<string, string>>;
	readonly variables?: Readonly<Record<string, string>>;
}

export interface LetterBody {
	readonly letter: LetterPayload;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function printFields(print: PrintOptions): Pick<LetterPayload, 'specification' | 'registered'> {
	if (!COLORS.includes(print.color)) throw new ValidationError("Set 'Color' to Black and White or Color.");
	if (!MODES.includes(print.mode)) throw new ValidationError("Set 'Print Mode' to Single-Sided or Double-Sided.");
	const registered = text(print.registered);
	if (registered !== '' && !REGISTERED.includes(registered)) {
		throw new ValidationError("Set 'Registered Mail' to one of the listed options.");
	}
	if (registered !== '' && print.mode === 'duplex') throw new ValidationError("Registered mail is only available with single-sided printing. Set 'Print Mode' to Single-Sided.");
	return {
		specification: { color: print.color, mode: print.mode, shipping: SHIPPING_NATIONAL },
		...(registered !== '' ? { registered } : {}),
	};
}

function sendAtField(options: LetterOptions): Pick<LetterPayload, 'send_at'> {
	const sendAt = text(options.sendAt);
	if (sendAt === '') return {};
	if (!Number.isFinite(Date.parse(sendAt))) {
		throw new ValidationError("'Send At' must be a date and time such as 2026-12-01T09:00:00+01:00.");
	}
	if (!TIME_ZONE_RE.test(sendAt)) {
		throw new ValidationError("'Send At' needs a time zone, for example 2026-12-01T09:00:00+01:00.");
	}
	if (options.releaseNow) throw new ValidationError("'Send At' and 'Release Immediately' cannot be used together. Use only one of them.");
	return { send_at: sendAt };
}

function costCenterField(options: LetterOptions): Pick<LetterPayload, 'cost_center'> {
	const costCenter = text(options.costCenter).replace(CONTROL_GLOBAL_RE, ' ').replace(/\s+/g, ' ').trim();
	if (costCenter === '') return {};
	if ([...costCenter].length > MAX_COST_CENTER) {
		throw new ValidationError(`'Cost Center' is too long (at most ${MAX_COST_CENTER} characters).`);
	}
	return { cost_center: costCenter };
}

function stationeryField(options: LetterOptions): Pick<LetterPayload, 'stationery_id'> {
	const stationeryId = text(options.stationeryId);
	if (stationeryId === '') return {};
	if (stationeryId !== 'default' && !UUID_RE.test(stationeryId)) {
		throw new ValidationError("'Stationery' must be an ID from the list or \"default\".");
	}
	return { stationery_id: stationeryId };
}

function optionFields(options: LetterOptions, fallbackFileName?: string): Partial<LetterPayload> {
	const fileName = text(options.fileName) || text(fallbackFileName);
	return {
		...(fileName !== '' ? { filename_original: fileName } : {}),
		...stationeryField(options),
		...(options.releaseNow ? { release_now: true as const } : {}),
		...sendAtField(options),
		...costCenterField(options),
		...(options.allowDuplicate ? { allow_duplicate: true as const } : {}),
	};
}

function assertPdf(pdf: Buffer): void {
	if (pdf.length === 0) throw new ValidationError('The file is empty. Provide a PDF file (A4 portrait).');
	if (pdf.length > MAX_PDF_BYTES) throw new ValidationError('The file is too large (at most 20 MB).');
	if (!pdf.subarray(0, PDF_HEADER_SEARCH_BYTES).includes(PDF_HEADER)) {
		throw new ValidationError('The file is not a PDF. Provide a PDF file (A4 portrait).');
	}
}

export function buildPdfLetterBody(input: {
	readonly pdf: Buffer;
	/** File name from the binary data; used when the options do not set one. */
	readonly fileName?: string;
	readonly print: PrintOptions;
	readonly options: LetterOptions;
}): LetterBody {
	assertPdf(input.pdf);
	const print = printFields(input.print);
	const options = optionFields(input.options, input.fileName);
	return { letter: { base64_file: input.pdf.toString('base64'), ...options, ...print } };
}

const RECIPIENT_FIELDS: ReadonlyArray<readonly [keyof RecipientInput, string, string]> = [
	['salutation', 'salutation', 'Salutation'],
	['firstName', 'first_name', 'First Name'],
	['lastName', 'last_name', 'Last Name'],
	['company', 'company', 'Company'],
	['street', 'street', 'Street'],
	['zip', 'zip', 'Postal Code'],
	['city', 'city', 'City'],
];

function buildRecipient(input: RecipientInput): Readonly<Record<string, string>> {
	const entries = RECIPIENT_FIELDS.map(([key, apiName, label]) => {
		const raw = typeof input[key] === 'string' ? (input[key] as string) : '';
		if (CONTROL_RE.test(raw)) throw new ValidationError(`'${label}' must not contain line breaks or control characters.`);
		if (raw.length > MAX_RECIPIENT_FIELD) throw new ValidationError(`'${label}' is too long (at most ${MAX_RECIPIENT_FIELD} characters).`);
		return [apiName, raw.trim()] as const;
	});
	const recipient = Object.fromEntries(entries.filter(([, value]) => value !== ''));

	if (!recipient.street) throw new ValidationError("The recipient's street is missing. Fill in 'Street'.");
	if (!recipient.zip || !ZIP_RE.test(recipient.zip)) throw new ValidationError("'Postal Code' must be exactly 5 digits.");
	if (!recipient.city) throw new ValidationError("The recipient's city is missing. Fill in 'City'.");
	if (!recipient.last_name && !recipient.company) throw new ValidationError("Enter the recipient's last name or company.");
	return { ...recipient, country: 'DE' };
}

function buildVariables(variables: readonly VariableInput[]): Readonly<Record<string, string>> {
	if (variables.length > MAX_VARIABLES) throw new ValidationError(`At most ${MAX_VARIABLES} placeholders are allowed.`);
	return variables.reduce<Readonly<Record<string, string>>>((result, variable) => {
		const name = text(variable.name);
		const value = typeof variable.value === 'string' ? variable.value : String(variable.value ?? '');
		if (name === '') throw new ValidationError('Every placeholder needs a name.');
		if (!VARIABLE_NAME_RE.test(name)) {
			throw new ValidationError(`Invalid placeholder name "${name}" (allowed: letters, digits, underscore).`);
		}
		const key = name.toLowerCase();
		if (Object.prototype.hasOwnProperty.call(result, key)) throw new ValidationError(`The placeholder "${key}" is given more than once.`);
		if (value.length > MAX_VARIABLE_LENGTH) {
			throw new ValidationError(`The value for "${key}" is too long (at most ${MAX_VARIABLE_LENGTH} characters).`);
		}
		return { ...result, [key]: value };
	}, {});
}

export function buildTemplateLetterBody(input: {
	readonly templateId: string;
	readonly recipient: RecipientInput;
	readonly variables: readonly VariableInput[];
	readonly print: PrintOptions;
	readonly options: LetterOptions;
}): LetterBody {
	const templateId = text(input.templateId);
	if (!UUID_RE.test(templateId)) throw new ValidationError('Choose a template from the list (the template ID is invalid).');
	const print = printFields(input.print);
	const options = optionFields(input.options);
	const recipient = buildRecipient(input.recipient);
	const variables = buildVariables(input.variables);
	return {
		letter: {
			template_id: templateId,
			...options,
			...print,
			recipient,
			...(Object.keys(variables).length > 0 ? { variables } : {}),
			...(input.options.validateOnly ? { validate_only: true as const } : {}),
		},
	};
}

export function buildPriceBody(input: { readonly pages: number; readonly print: PrintOptions }): LetterBody {
	if (!Number.isInteger(input.pages) || input.pages < 1) {
		throw new ValidationError("'Pages' must be a whole number of 1 or more.");
	}
	const print = printFields(input.print);
	if (input.print.mode === 'duplex' && input.pages <= 1) {
		throw new ValidationError('Double-sided printing needs a letter with more than one page.');
	}
	return { letter: { ...print, specification: { ...print.specification, pages: input.pages } } };
}
