import { describe, expect, it } from 'vitest';
import { NodeApiError } from 'n8n-workflow';
import type { IDataObject, IPollFunctions } from 'n8n-workflow';
import { Werbebriefe24Trigger } from '../nodes/Werbebriefe24/Werbebriefe24Trigger.node';
import { BASE_URL, createContext, errorResponse, okResponse } from './helpers/context';

const trigger = new Werbebriefe24Trigger();
const poll = (context: unknown) => trigger.poll.call(context as IPollFunctions);
const job = (id: string, status = 'done') => ({ id, status, filename_original: `${id}.pdf` });

describe('Werbebriefe24 Trigger', () => {
	it('is a polling trigger without inputs', () => {
		expect(trigger.description.polling).toBe(true);
		expect(trigger.description.inputs).toEqual([]);
		expect(trigger.description.group).toEqual(['trigger']);
	});

	it('offers the events with English labels', () => {
		const event = trigger.description.properties.find((p) => p.name === 'event');

		expect(event?.displayName).toBe('Event');
		expect(event?.options).toMatchObject([
			{ name: 'Letter Held', value: 'letterHeld' },
			{ name: 'Letter Sent', value: 'letterSent' },
		]);
	});

	it('asks for sent letters and stays silent on the first poll', async () => {
		const { context, httpRequestWithAuthentication, staticData } = createContext({
			parameters: [{ event: 'letterSent' }],
			responses: [okResponse([job('b'), job('a')])],
		});

		const result = await poll(context);

		expect(result).toBeNull();
		expect(staticData).toEqual({ event: 'letterSent', seenIds: ['b', 'a'] });
		expect((httpRequestWithAuthentication.mock.calls[0] as unknown[])[1]).toMatchObject({
			method: 'GET',
			url: `${BASE_URL}/printjobs`,
			qs: { filter: 'done' },
		});
		expect(context.getWorkflowStaticData).toHaveBeenCalledWith('node');
	});

	it('emits only letters that were not reported before', async () => {
		const staticData: IDataObject = { event: 'letterSent', seenIds: ['a'] };
		const { context } = createContext({
			parameters: [{ event: 'letterSent' }],
			responses: [okResponse([job('c'), job('b'), job('a')])],
			staticData,
		});

		const result = await poll(context);

		expect(result?.[0].map((item) => item.json.id)).toEqual(['b', 'c']);
		expect(staticData.seenIds).toEqual(['c', 'b', 'a']);
	});

	it('does not report a letter twice across polls', async () => {
		const staticData: IDataObject = { event: 'letterSent', seenIds: [] };
		const first = createContext({ parameters: [{ event: 'letterSent' }], responses: [okResponse([job('a')])], staticData });
		const second = createContext({ parameters: [{ event: 'letterSent' }], responses: [okResponse([job('a')])], staticData });

		const firstResult = await poll(first.context);
		const secondResult = await poll(second.context);

		expect(firstResult?.[0]).toHaveLength(1);
		expect(secondResult).toBeNull();
	});

	it('uses the hold filter for held letters', async () => {
		const { context, httpRequestWithAuthentication } = createContext({
			parameters: [{ event: 'letterHeld' }],
			responses: [okResponse([job('h', 'hold')])],
			staticData: { event: 'letterHeld', seenIds: [] },
		});

		const result = await poll(context);

		expect(result?.[0][0].json).toMatchObject({ id: 'h', status: 'hold' });
		expect((httpRequestWithAuthentication.mock.calls[0] as unknown[])[1]).toMatchObject({ qs: { filter: 'hold' } });
	});

	it('returns the newest letter as a sample in manual mode without touching the state', async () => {
		const staticData: IDataObject = {};
		const { context } = createContext({
			parameters: [{ event: 'letterSent' }],
			responses: [okResponse([job('new'), job('old')])],
			staticData,
			mode: 'manual',
		});

		const result = await poll(context);

		expect(result?.[0].map((item) => item.json.id)).toEqual(['new']);
		expect(staticData).toEqual({});
	});

	it('returns null in manual mode when there is no letter', async () => {
		const { context } = createContext({ parameters: [{ event: 'letterSent' }], responses: [okResponse([])], mode: 'manual' });

		await expect(poll(context)).resolves.toBeNull();
	});

	it('keeps the state unchanged when the API fails', async () => {
		const staticData: IDataObject = { event: 'letterSent', seenIds: ['a'] };
		const { context } = createContext({
			parameters: [{ event: 'letterSent' }],
			responses: [errorResponse(401, 'Zugangsdaten fehlen oder sind ungültig.')],
			staticData,
		});

		await expect(poll(context)).rejects.toBeInstanceOf(NodeApiError);
		expect(staticData).toEqual({ event: 'letterSent', seenIds: ['a'] });
	});

	it('rejects an unknown event', async () => {
		const { context } = createContext({ parameters: [{ event: 'kaputt' }] });

		await expect(poll(context)).rejects.toThrow('Unknown event');
	});

	it('treats an answer without a list as empty', async () => {
		const { context } = createContext({ parameters: [{ event: 'letterSent' }], responses: [okResponse({})] });

		await expect(poll(context)).resolves.toBeNull();
	});
});
