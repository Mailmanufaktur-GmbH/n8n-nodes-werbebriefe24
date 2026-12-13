import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { selectNewJobs } from './shared/dedupe';
import type { TriggerState } from './shared/dedupe';
import { apiRequest, CREDENTIAL_NAME } from './shared/transport';

/** Trigger event → status filter of the letter list. */
const EVENT_FILTERS: Readonly<Record<string, string>> = { letterSent: 'done', letterHeld: 'hold' };

type Printjob = IDataObject & { readonly id: string };

const isPrintjob = (value: unknown): value is Printjob =>
	typeof value === 'object' && value !== null && typeof (value as IDataObject).id === 'string';

export class Werbebriefe24Trigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Werbebriefe24 Trigger',
		name: 'werbebriefe24Trigger',
		icon: { light: 'file:../../icons/werbebriefe24.svg', dark: 'file:../../icons/werbebriefe24.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when a letter is sent or put on hold',
		defaults: { name: 'Werbebriefe24 Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: CREDENTIAL_NAME, required: true }],
		properties: [
			{
				displayName:
					'This trigger only reports letters sent in live mode. Test letters stay in the status "draft" and do not start the workflow. Letters that already existed when the workflow was activated are not reported.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Letter Held',
						value: 'letterHeld',
						description: 'A letter was put on hold or could not be processed',
					},
					{
						name: 'Letter Sent',
						value: 'letterSent',
						description: 'A letter was handed over to the postal service',
					},
				],
				default: 'letterSent',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as string;
		const filter = Object.prototype.hasOwnProperty.call(EVENT_FILTERS, event) ? EVENT_FILTERS[event] : undefined;
		if (!filter) throw new NodeOperationError(this.getNode(), `Unknown event "${event}". Choose one of the listed events in 'Event'.`);

		const data = await apiRequest.call(this, 'GET', '/printjobs', { qs: { filter } });
		const jobs = Array.isArray(data) ? data.filter(isPrintjob) : [];

		// Manual test: show the newest letter as a sample without changing the remembered state.
		if (this.getMode() === 'manual') {
			return jobs.length > 0 ? [[{ json: jobs[0] }]] : null;
		}

		const staticData = this.getWorkflowStaticData('node');
		const { newJobs, nextState } = selectNewJobs(jobs, staticData as TriggerState, event);
		// n8n persists exactly this object, so the new state has to be written into it.
		staticData.event = nextState.event;
		staticData.seenIds = nextState.seenIds;

		return newJobs.length > 0 ? [newJobs.map((json) => ({ json }))] : null;
	}
}
