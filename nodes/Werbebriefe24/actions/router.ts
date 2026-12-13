// Maps every combination of resource and operation to its handler.
import type { IExecuteFunctions } from 'n8n-workflow';
import { buildPriceBody } from '../shared/letter';
import { apiRequest } from '../shared/transport';
import { listLetters, readPrintOptions, sendPdf, sendTemplate } from './letter';

export type OperationHandler = (this: IExecuteFunctions, itemIndex: number) => Promise<unknown>;

async function calculatePrice(this: IExecuteFunctions, i: number): Promise<unknown> {
	const body = buildPriceBody({
		pages: Number(this.getNodeParameter('pages', i)),
		print: readPrintOptions(this, i, this.getNodeParameter('registered', i, '')),
	});
	return apiRequest.call(this, 'POST', '/price', { body }, i);
}

const get = (path: string): OperationHandler =>
	async function (this: IExecuteFunctions, i: number): Promise<unknown> {
		return apiRequest.call(this, 'GET', path, {}, i);
	};

const HANDLERS: Readonly<Record<string, OperationHandler>> = {
	'letter.sendPdf': sendPdf,
	'letter.sendTemplate': sendTemplate,
	'letter.getAll': listLetters,
	'price.calculate': calculatePrice,
	'balance.get': get('/balance'),
	'template.getAll': get('/templates'),
	'stationery.getAll': get('/stationery'),
};

export function findHandler(resource: string, operation: string): OperationHandler | undefined {
	const key = `${resource}.${operation}`;
	return Object.prototype.hasOwnProperty.call(HANDLERS, key) ? HANDLERS[key] : undefined;
}
