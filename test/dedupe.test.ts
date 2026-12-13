import { describe, expect, it } from 'vitest';
import { MAX_SEEN_IDS, selectNewJobs } from '../nodes/Werbebriefe24/shared/dedupe';

const job = (id: string) => ({ id, status: 'done' });

describe('selectNewJobs', () => {
	it('emits nothing on the first run and remembers the current ids', () => {
		const result = selectNewJobs([job('b'), job('a')], {}, 'done');

		expect(result.newJobs).toEqual([]);
		expect(result.nextState).toEqual({ event: 'done', seenIds: ['b', 'a'] });
	});

	it('emits only jobs that were not reported before, oldest first', () => {
		const state = { event: 'done', seenIds: ['a'] };

		const result = selectNewJobs([job('c'), job('b'), job('a')], state, 'done');

		expect(result.newJobs.map((j) => j.id)).toEqual(['b', 'c']);
		expect(result.nextState.seenIds).toEqual(['c', 'b', 'a']);
	});

	it('emits nothing when all jobs are known', () => {
		const state = { event: 'done', seenIds: ['a', 'b'] };

		const result = selectNewJobs([job('b'), job('a')], state, 'done');

		expect(result.newJobs).toEqual([]);
	});

	it('keeps ids that dropped out of the list so they are not reported again', () => {
		const state = { event: 'done', seenIds: ['old'] };

		const result = selectNewJobs([job('new')], state, 'done');

		expect(result.nextState.seenIds).toEqual(['new', 'old']);
	});

	it('starts over when the event changed', () => {
		const state = { event: 'hold', seenIds: ['a'] };

		const result = selectNewJobs([job('a'), job('b')], state, 'done');

		expect(result.newJobs).toEqual([]);
		expect(result.nextState).toEqual({ event: 'done', seenIds: ['a', 'b'] });
	});

	it('does not mutate the given state or job list', () => {
		const state = Object.freeze({ event: 'done', seenIds: Object.freeze(['a']) as unknown as string[] });
		const jobs = Object.freeze([job('b'), job('a')]);

		expect(() => selectNewJobs(jobs, state, 'done')).not.toThrow();
		expect(state.seenIds).toEqual(['a']);
	});

	it('reports a duplicate id in one response only once', () => {
		const result = selectNewJobs([job('b'), job('b')], { event: 'done', seenIds: [] }, 'done');

		expect(result.newJobs).toHaveLength(1);
		expect(result.nextState.seenIds).toEqual(['b']);
	});

	it('skips entries without a usable id', () => {
		const jobs = [{ id: '' }, { status: 'done' }, job('a')] as Array<{ id: string }>;

		const result = selectNewJobs(jobs, { event: 'done', seenIds: [] }, 'done');

		expect(result.newJobs.map((j) => j.id)).toEqual(['a']);
	});

	it('caps the remembered ids, dropping the oldest', () => {
		const seenIds = Array.from({ length: MAX_SEEN_IDS }, (_, i) => `old-${i}`);

		const result = selectNewJobs([job('new')], { event: 'done', seenIds }, 'done');

		expect(result.nextState.seenIds).toHaveLength(MAX_SEEN_IDS);
		expect(result.nextState.seenIds?.[0]).toBe('new');
		expect(result.nextState.seenIds).not.toContain(`old-${MAX_SEEN_IDS - 1}`);
	});

	it('treats a broken stored state as a first run', () => {
		const state = { event: 'done', seenIds: 'kaputt' as unknown as string[] };

		const result = selectNewJobs([job('a')], state, 'done');

		expect(result.newJobs).toEqual([]);
		expect(result.nextState.seenIds).toEqual(['a']);
	});
});
