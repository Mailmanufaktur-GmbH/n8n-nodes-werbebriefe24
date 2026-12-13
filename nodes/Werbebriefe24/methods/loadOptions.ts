// Dropdown lists in the node: templates and stationery of the account.
import type { ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { apiRequest } from '../shared/transport';

interface Named {
	readonly id: string;
	readonly name: string;
}

function namedEntries(data: unknown): Array<Named & Readonly<Record<string, unknown>>> {
	if (!Array.isArray(data)) return [];
	return data.filter(
		(entry): entry is Named & Readonly<Record<string, unknown>> =>
			typeof entry === 'object' && entry !== null && typeof entry.id === 'string' && typeof entry.name === 'string',
	);
}

export async function getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const templates = namedEntries(await apiRequest.call(this, 'GET', '/templates'));
	return templates.map((template) => {
		const placeholders = Array.isArray(template.placeholders) ? template.placeholders.filter((p) => typeof p === 'string') : [];
		return {
			name: template.name,
			value: template.id,
			description: placeholders.length > 0 ? `Placeholders: ${placeholders.join(', ')}` : 'No placeholders',
		};
	});
}

export async function getStationery(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const stationery = namedEntries(await apiRequest.call(this, 'GET', '/stationery'));
	return [
		{ name: 'Default Stationery', value: 'default', description: 'The default stationery of your account' },
		...stationery.map((entry) => ({ name: entry.default === true ? `${entry.name} (Default)` : entry.name, value: entry.id })),
	];
}
