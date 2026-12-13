import type {
	IDataObject,
	IExecuteFunctions,
	INode,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { findHandler } from './actions/router';
import { letterFields, letterOperations } from './descriptions/letter';
import { otherOperations, priceFields } from './descriptions/other';
import { getStationery, getTemplates } from './methods/loadOptions';
import { CREDENTIAL_NAME } from './shared/transport';

function toJsonItems(data: unknown): IDataObject[] {
	const isRecord = (value: unknown): value is IDataObject => typeof value === 'object' && value !== null && !Array.isArray(value);
	if (Array.isArray(data)) return data.filter(isRecord);
	return [isRecord(data) ? data : {}];
}

function errorItem(error: Error): IDataObject {
	const known = error instanceof NodeApiError || error instanceof NodeOperationError;
	return {
		error: error.message,
		...(known && error.description ? { description: error.description } : {}),
		...(error instanceof NodeApiError && error.httpCode ? { httpCode: error.httpCode } : {}),
	};
}

/** Node errors stay as they are; anything else becomes a NodeOperationError that points to the item. */
function toNodeError(node: INode, error: unknown, itemIndex: number): NodeApiError | NodeOperationError {
	if (error instanceof NodeApiError || error instanceof NodeOperationError) return error;
	return new NodeOperationError(node, error as Error, { itemIndex });
}

export class Werbebriefe24 implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Werbebriefe24',
		name: 'werbebriefe24',
		icon: { light: 'file:../../icons/werbebriefe24.svg', dark: 'file:../../icons/werbebriefe24.dark.svg' },
		group: ['output'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Print and mail letters with Werbebriefe24',
		defaults: { name: 'Werbebriefe24' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: CREDENTIAL_NAME, required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Balance', value: 'balance' },
					{ name: 'Letter', value: 'letter' },
					{ name: 'Price', value: 'price' },
					{ name: 'Stationery', value: 'stationery' },
					{ name: 'Template', value: 'template' },
				],
				default: 'letter',
			},
			...letterOperations,
			...otherOperations,
			...letterFields,
			...priceFields,
		],
	};

	methods = { loadOptions: { getTemplates, getStationery } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const handler = findHandler(resource, operation);
				if (!handler) {
					throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported for the resource "${resource}".`, {
						itemIndex: i,
					});
				}
				const data = await handler.call(this, i);
				returnData.push(...toJsonItems(data).map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: errorItem(error as Error), pairedItem: { item: i } });
					continue;
				}
				throw toNodeError(this.getNode(), error, i);
			}
		}

		return [returnData];
	}
}
