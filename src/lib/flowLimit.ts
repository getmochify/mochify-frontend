// Who is offered a Day Pass when Flow runs out of images, kept out of the
// component so it can be tested with `npm test` (no $lib imports here: plain
// `node --test` cannot resolve them).

export type FlowPlan = 'free' | 'seller' | 'pro' | 'day' | 'growth';
export type FlowTier = 'guest' | 'free' | 'day' | 'paid';

/**
 * getPlan() answers 'free' for signed-out callers and null while loading, so
 * the session is what separates a guest from a free account.
 */
export function flowTier(plan: FlowPlan | null, signedIn: boolean): FlowTier {
	if (plan === 'day') return 'day';
	if (plan && plan !== 'free') return 'paid';
	return signedIn ? 'free' : 'guest';
}

/**
 * A free account with nothing left. Guests are offered an account first, and a
 * pass holder or subscriber is never sold a pass. `left` is null until a count
 * is known, and Infinity for an allowance nobody has started.
 */
export function offersDayPass(o: {
	plan: FlowPlan | null;
	signedIn: boolean;
	left: number | null;
	enabled: boolean;
}): boolean {
	return (
		o.enabled &&
		o.plan === 'free' &&
		flowTier(o.plan, o.signedIn) === 'free' &&
		o.left !== null &&
		o.left <= 0
	);
}

/** Whole days since signup, or undefined when the date is missing or unusable. */
export function accountAgeDays(createdAt: unknown, now = Date.now()): number | undefined {
	if (
		!(createdAt instanceof Date) &&
		typeof createdAt !== 'string' &&
		typeof createdAt !== 'number'
	)
		return undefined;
	const at = new Date(createdAt).getTime();
	if (!Number.isFinite(at) || at > now) return undefined;
	return Math.floor((now - at) / 86_400_000);
}
