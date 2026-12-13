// Resources "Price", "Balance", "Template" and "Stationery".
import type { INodeProperties } from 'n8n-workflow';
import { printFields, registeredField } from './common';

const showPrice = { resource: ['price'], operation: ['calculate'] };

interface SingleOperationInput {
	readonly resource: string;
	readonly name: string;
	readonly value: string;
	readonly description: string;
	readonly action: string;
}

const singleOperation = ({ resource, name, value, description, action }: SingleOperationInput): INodeProperties => ({
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [{ name, value, description, action }],
	default: value,
});

export const otherOperations: INodeProperties[] = [
	singleOperation({
		resource: 'price',
		name: 'Calculate',
		value: 'calculate',
		description: 'Calculate the price of a letter without sending anything',
		action: 'Calculate price',
	}),
	singleOperation({
		resource: 'balance',
		name: 'Get',
		value: 'get',
		description: 'Get the available balance of your account in euros',
		action: 'Get balance',
	}),
	singleOperation({
		resource: 'template',
		name: 'Get Many',
		value: 'getAll',
		description: 'Get many templates of your account with their placeholders',
		action: 'Get many templates',
	}),
	singleOperation({
		resource: 'stationery',
		name: 'Get Many',
		value: 'getAll',
		description: 'Get many stationery designs stored in your account',
		action: 'Get many stationery',
	}),
];

export const priceFields: INodeProperties[] = [
	{
		displayName: 'Pages',
		name: 'pages',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 1,
		required: true,
		displayOptions: { show: showPrice },
		description: 'Number of pages of the letter',
	},
	...printFields(showPrice),
	{ ...registeredField, displayOptions: { show: showPrice } },
];
