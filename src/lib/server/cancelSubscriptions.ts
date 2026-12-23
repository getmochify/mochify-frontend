import type { Polar } from '@polar-sh/sdk';

const ENDED = new Set(['canceled', 'incomplete_expired']);

/**
 * End every subscription an account still has, now rather than at period end.
 * Throws if Polar cannot be asked or refuses, so the caller can stop instead of
 * deleting an account that goes on being charged.
 *
 * Our user id is Polar's *external* customer id, set at checkout. A customer
 * Polar matched by email has none (see resolveUserId in the Polar webhook), so
 * the customer id saved on the profile is searched as well.
 */
export async function cancelSubscriptions(
	polar: Pick<Polar, 'subscriptions'>,
	userId: string,
	polarCustomerId: string | null
): Promise<number> {
	const lists = await Promise.all([
		polar.subscriptions.list({ externalCustomerId: userId, limit: 100 }),
		...(polarCustomerId
			? [polar.subscriptions.list({ customerId: polarCustomerId, limit: 100 })]
			: [])
	]);
	const live = new Set(
		lists.flatMap((l) => l.result.items.filter((s) => !ENDED.has(s.status)).map((s) => s.id))
	);
	for (const id of live) await polar.subscriptions.revoke({ id });
	return live.size;
}
