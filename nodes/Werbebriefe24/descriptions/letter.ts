// Resource "Letter": send a PDF, send from a template, get many.
import type { INodeProperties } from 'n8n-workflow';
import { letterOptionFields, printFields } from './common';

const RESOURCE = ['letter'];
const showPdf = { resource: RESOURCE, operation: ['sendPdf'] };
const showTemplate = { resource: RESOURCE, operation: ['sendTemplate'] };
const showGetAll = { resource: RESOURCE, operation: ['getAll'] };

export const LIST_FILTERS = ['queue', 'hold', 'done', 'canceled', 'draft'];
export const FILTER_ALL = 'all';

interface RecipientFieldInput {
	readonly displayName: string;
	readonly name: string;
	readonly description: string;
	readonly placeholder: string;
	readonly required?: boolean;
}

const recipientField = (input: RecipientFieldInput): INodeProperties => ({
	displayName: input.displayName,
	name: input.name,
	type: 'string',
	default: '',
	required: input.required ?? false,
	displayOptions: { show: showTemplate },
	placeholder: input.placeholder,
	description: input.description,
});

export const letterOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: RESOURCE } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get many letters with their current status',
				action: 'Get many letters',
			},
			{
				name: 'Send From Template',
				value: 'sendTemplate',
				description: 'Send a letter built from a template, a recipient address and placeholder values',
				action: 'Send letter from template',
			},
			{
				name: 'Send PDF',
				value: 'sendPdf',
				description: 'Send a finished PDF file as a letter',
				action: 'Send PDF as letter',
			},
		],
		default: 'sendPdf',
	},
];

export const letterFields: INodeProperties[] = [
	// ----- Send PDF -----
	{
		displayName:
			'Werbebriefe24 reads the recipient address from the address window on the first page of the PDF (DIN 5008, A4 portrait).',
		name: 'pdfNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: showPdf },
	},
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		displayOptions: { show: showPdf },
		placeholder: 'e.g. data',
		hint: 'The name of the input binary field containing the PDF file to be sent',
	},
	...printFields(showPdf),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: showPdf },
		options: letterOptionFields,
	},

	// ----- Send From Template -----
	{
		displayName: 'Template Name or ID',
		name: 'templateId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTemplates' },
		default: '',
		required: true,
		displayOptions: { show: showTemplate },
		description:
			'Template from your account. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	recipientField({
		displayName: 'Salutation',
		name: 'salutation',
		placeholder: 'e.g. Frau',
		description: 'Form of address as it should appear in the letter, for example "Frau" or "Herr"',
	}),
	recipientField({
		displayName: 'First Name',
		name: 'firstName',
		placeholder: 'e.g. Nathan',
		description: 'First name of the recipient',
	}),
	recipientField({
		displayName: 'Last Name',
		name: 'lastName',
		placeholder: 'e.g. Smith',
		description: "Last name of the recipient. Either 'Last Name' or 'Company' is required.",
	}),
	recipientField({
		displayName: 'Company',
		name: 'company',
		placeholder: 'e.g. Example GmbH',
		description: 'Company of the recipient. It is printed in the first line of the address.',
	}),
	recipientField({
		displayName: 'Street',
		name: 'street',
		placeholder: 'e.g. Hauptweg 1',
		description: 'Street and house number',
		required: true,
	}),
	recipientField({
		displayName: 'Postal Code',
		name: 'zip',
		placeholder: 'e.g. 10115',
		description: 'German postal code with exactly 5 digits (letters can only be sent within Germany)',
		required: true,
	}),
	recipientField({
		displayName: 'City',
		name: 'city',
		placeholder: 'e.g. Berlin',
		description: 'City of the recipient',
		required: true,
	}),
	{
		displayName: 'Placeholders',
		name: 'variables',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add placeholder',
		default: {},
		displayOptions: { show: showTemplate },
		description: 'Values for the placeholders of the template that are not part of the address',
		options: [
			{
				displayName: 'Placeholder',
				name: 'variable',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						placeholder: 'e.g. amount',
						description: 'Name of the placeholder without curly braces',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'Text that is inserted into the letter',
					},
				],
			},
		],
	},
	...printFields(showTemplate),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: showTemplate },
		options: [
			...letterOptionFields,
			{
				displayName: 'Validate Only',
				name: 'validateOnly',
				type: 'boolean',
				default: false,
				description: 'Whether to only check the letter and return its price without sending anything',
			},
		],
	},

	// ----- Get Many -----
	{
		displayName: 'Status',
		name: 'filter',
		type: 'options',
		options: [
			{ name: 'All', value: FILTER_ALL },
			{ name: 'Canceled', value: 'canceled', description: 'Deleted or canceled' },
			{ name: 'Held', value: 'hold', description: 'Put on hold or not processed' },
			{ name: 'In Progress', value: 'queue', description: 'Waiting for printing or being processed' },
			{ name: 'Sent', value: 'done', description: 'Handed over to the postal service' },
			{ name: 'Test Letter', value: 'draft', description: 'Created in test mode, not processed' },
		],
		default: FILTER_ALL,
		displayOptions: { show: showGetAll },
		description: 'Return only letters with this status',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: { show: showGetAll },
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: { show: { ...showGetAll, returnAll: [false] } },
		description: 'Max number of results to return',
	},
];
