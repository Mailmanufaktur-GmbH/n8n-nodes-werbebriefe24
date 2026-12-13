// Fields shared by several operations (print options, additional options).
import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

type Show = NonNullable<INodeProperties['displayOptions']>['show'];

export const REGISTERED_OPTIONS: INodePropertyOptions[] = [
	{ name: 'None', value: '' },
	{
		name: 'Registered Mail',
		value: 'r2',
		description: 'German "Einschreiben": handed over against a signature',
	},
	{
		name: 'Registered Mail to Mailbox',
		value: 'r1',
		description: 'German "Einschreiben Einwurf": delivery to the mailbox is recorded',
	},
];

export function printFields(show: Show): INodeProperties[] {
	return [
		{
			displayName: 'Color',
			name: 'color',
			type: 'options',
			options: [
				{ name: 'Black and White', value: '1' },
				{ name: 'Color', value: '4' },
			],
			default: '1',
			displayOptions: { show },
			description: 'Whether the letter is printed in black and white or in color',
		},
		{
			displayName: 'Print Mode',
			name: 'printMode',
			type: 'options',
			options: [
				{ name: 'Single-Sided', value: 'simplex' },
				{
					name: 'Double-Sided',
					value: 'duplex',
					description: 'Only possible if the letter has more than one page',
				},
			],
			default: 'simplex',
			displayOptions: { show },
			description: 'Whether the paper is printed on one side or on both sides',
		},
	];
}

export const registeredField: INodeProperties = {
	displayName: 'Registered Mail',
	name: 'registered',
	type: 'options',
	options: REGISTERED_OPTIONS,
	default: '',
	description: 'Send the letter as registered mail. Only available with single-sided printing.',
};

/** Additional options that are the same for PDF letters and letters from a template. */
export const letterOptionFields: INodeProperties[] = [
	{
		displayName: 'Allow Duplicate',
		name: 'allowDuplicate',
		type: 'boolean',
		default: false,
		description: 'Whether to send the letter even if the same letter was already sent in the last 24 hours',
	},
	{
		displayName: 'Cost Center',
		name: 'costCenter',
		type: 'string',
		default: '',
		placeholder: 'e.g. Project A',
		description: 'For example a customer number or a project (at most 60 characters)',
	},
	{
		displayName: 'File Name',
		name: 'fileName',
		type: 'string',
		default: '',
		placeholder: 'e.g. invoice-123456.pdf',
		description: 'Name under which you find the letter again in Werbebriefe24',
	},
	registeredField,
	{
		displayName: 'Release Immediately',
		name: 'releaseNow',
		type: 'boolean',
		default: false,
		description:
			'Whether to hand the letter to production without the waiting period, if this is currently offered. It cannot be deleted afterwards.',
	},
	{
		displayName: 'Send At',
		name: 'sendAt',
		type: 'string',
		default: '',
		placeholder: 'e.g. 2026-12-01T09:00:00+01:00',
		description:
			'Date and time with time zone from which the letter is handed to production. Not before the waiting period ends and at most 90 days ahead.',
	},
	{
		displayName: 'Stationery Name or ID',
		name: 'stationeryId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getStationery' },
		default: '',
		description:
			'Stationery stored in your account. Leave empty to use none. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
];
