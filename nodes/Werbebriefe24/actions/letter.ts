// Operations of the resource "Letter".
import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { FILTER_ALL, LIST_FILTERS } from '../descriptions/letter';
import type { LetterOptions, PrintOptions, VariableInput } from '../shared/letter';
import { ValidationError, buildPdfLetterBody, buildTemplateLetterBody } from '../shared/letter';
import { apiRequest } from '../shared/transport';

const PRINTJOBS_PATH = '/printjobs';

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

export function readPrintOptions(ctx: IExecuteFunctions, i: number, registered: unknown): PrintOptions {
	return {
		color: String(ctx.getNodeParameter('color', i)),
		mode: asString(ctx.getNodeParameter('printMode', i)),
		registered: asString(registered),
	};
}

function readOptions(ctx: IExecuteFunctions, i: number): IDataObject {
	return ctx.getNodeParameter('options', i, {}) as IDataObject;
}

function toLetterOptions(options: IDataObject): LetterOptions {
	return {
		fileName: asString(options.fileName),
		stationeryId: asString(options.stationeryId),
		releaseNow: options.releaseNow === true,
		sendAt: asString(options.sendAt),
		costCenter: asString(options.costCenter),
		allowDuplicate: options.allowDuplicate === true,
		validateOnly: options.validateOnly === true,
	};
}

export async function sendPdf(this: IExecuteFunctions, i: number): Promise<unknown> {
	const propertyName = asString(this.getNodeParameter('binaryPropertyName', i)).trim();
	if (propertyName === '') throw new ValidationError("Enter the name of the binary field that contains the PDF file in 'Input Binary Field'.");

	const meta = this.helpers.assertBinaryData(i, propertyName);
	const pdf = await this.helpers.getBinaryDataBuffer(i, propertyName);
	const options = readOptions(this, i);

	const body = buildPdfLetterBody({
		pdf,
		fileName: meta.fileName,
		print: readPrintOptions(this, i, options.registered),
		options: toLetterOptions(options),
	});
	return apiRequest.call(this, 'POST', PRINTJOBS_PATH, { body }, i);
}

function readVariables(ctx: IExecuteFunctions, i: number): VariableInput[] {
	const collection = ctx.getNodeParameter('variables', i, {}) as { variable?: unknown };
	const rows = Array.isArray(collection.variable) ? (collection.variable as IDataObject[]) : [];
	return rows.map((row) => ({ name: asString(row.name), value: row.value === undefined || row.value === null ? '' : String(row.value) }));
}

export async function sendTemplate(this: IExecuteFunctions, i: number): Promise<unknown> {
	const param = (name: string): string => asString(this.getNodeParameter(name, i, ''));
	const options = readOptions(this, i);

	const body = buildTemplateLetterBody({
		templateId: param('templateId'),
		recipient: {
			salutation: param('salutation'),
			firstName: param('firstName'),
			lastName: param('lastName'),
			company: param('company'),
			street: param('street'),
			zip: param('zip'),
			city: param('city'),
		},
		variables: readVariables(this, i),
		print: readPrintOptions(this, i, options.registered),
		options: toLetterOptions(options),
	});
	return apiRequest.call(this, 'POST', PRINTJOBS_PATH, { body }, i);
}

export async function listLetters(this: IExecuteFunctions, i: number): Promise<unknown> {
	const filter = asString(this.getNodeParameter('filter', i, FILTER_ALL));
	if (filter !== FILTER_ALL && !LIST_FILTERS.includes(filter)) {
		throw new ValidationError(`'Status' must be one of these values: ${[FILTER_ALL, ...LIST_FILTERS].join(', ')}.`);
	}
	const data = await apiRequest.call(this, 'GET', PRINTJOBS_PATH, filter === FILTER_ALL ? {} : { qs: { filter } }, i);
	const jobs = Array.isArray(data) ? data : [];
	if (this.getNodeParameter('returnAll', i, false) === true) return jobs;
	const limit = Number(this.getNodeParameter('limit', i, jobs.length));
	return jobs.slice(0, Number.isInteger(limit) && limit > 0 ? limit : jobs.length);
}
