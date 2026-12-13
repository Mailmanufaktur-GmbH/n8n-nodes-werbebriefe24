// Remembers the letters the trigger node has already reported. Pure logic without access to n8n.

export const MAX_SEEN_IDS = 1000;

export interface TriggerState {
	readonly event?: string;
	readonly seenIds?: readonly string[];
}

export interface DedupeResult<T> {
	/** Letters not reported yet, oldest first. */
	readonly newJobs: readonly T[];
	readonly nextState: { readonly event: string; readonly seenIds: string[] };
}

const hasId = (job: { readonly id?: unknown }): boolean => typeof job.id === 'string' && job.id !== '';

/**
 * Picks from the API list (newest first) the letters that were not reported for this event yet.
 * On the first run (or after the event changed) nothing is reported; only the state is remembered.
 */
export function selectNewJobs<T extends { readonly id: string }>(
	jobs: readonly T[],
	state: TriggerState,
	event: string,
): DedupeResult<T> {
	const valid = jobs.filter(hasId);
	const currentIds = [...new Set(valid.map((job) => job.id))];
	const isFirstRun = state.event !== event || !Array.isArray(state.seenIds);
	if (isFirstRun) {
		return { newJobs: [], nextState: { event, seenIds: currentIds.slice(0, MAX_SEEN_IDS) } };
	}

	const seen = new Set(state.seenIds);
	const newIds = new Set(currentIds.filter((id) => !seen.has(id)));
	const newestFirst = valid.filter((job, index) => newIds.has(job.id) && valid.findIndex((j) => j.id === job.id) === index);
	const current = new Set(currentIds);
	const remembered = (state.seenIds ?? []).filter((id) => !current.has(id));

	return {
		newJobs: [...newestFirst].reverse(),
		nextState: { event, seenIds: [...currentIds, ...remembered].slice(0, MAX_SEEN_IDS) },
	};
}
