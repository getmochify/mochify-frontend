import { Polar } from '@polar-sh/sdk';
import { HTTPClient } from '@polar-sh/sdk/lib/http.js';
import { env } from '$env/dynamic/private';

const POLAR_TIMEOUT_MS = 8000;

/** Percentage off, in basis points. 5000 = 50%. */
export const NEW50_BASIS_POINTS = 5000;

/** How long a minted code stays redeemable. Also the deadline the email quotes. */
export const CODE_TTL_DAYS = 7;

// Crockford-style alphabet: I, L, O and U removed so a code read off a phone
// screen cannot be mistyped as 1/0. Alphanumeric throughout, which Polar
// requires: "Must be between 3 and 256 characters long and contain only
// alphanumeric characters." A hyphenated NEW50-XXXXXX is rejected by the API.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function mintCode(prefix = 'NEW50'): string {
	const bytes = crypto.getRandomValues(new Uint8Array(6));
	let suffix = '';
	for (const b of bytes) suffix += ALPHABET[b % ALPHABET.length];
	return `${prefix}${suffix}`;
}

/**
 * The Polar API version every server call is pinned to. Polar moves
 * unversioned requests to the newest version on its own schedule (2026-10 to
 * 2027-01 on 2027-01-11), and the SDK sends no `Polar-Version` header itself.
 * Bump this deliberately, after testing the new version in sandbox.
 */
export const POLAR_API_VERSION = '2026-10';

/** The one way to make a Polar SDK client: token, sandbox switch and version pin. */
export function createPolarClient(): Polar {
	const httpClient = new HTTPClient().addHook('beforeRequest', (req) => {
		req.headers.set('Polar-Version', POLAR_API_VERSION);
	});
	return new Polar({
		accessToken: env.POLAR_ACCESS_TOKEN,
		httpClient,
		...(env.POLAR_SANDBOX === 'true' ? { server: 'sandbox' } : {})
	});
}

/**
 * The monthly products the discount is allowed against.
 *
 * Scoping matters: "50% off the first month" applied to an annual plan would
 * take $125 off Pro annual. Leaving `products` unset would permit exactly that.
 *
 * Growth is left out on purpose, not by oversight: half off its first month is
 * the largest discount we could give, on the plan whose buyers use the most.
 * To include it, add its monthly id here AND both its ids to `planForProduct`,
 * and give it a name in emails/abandonedCart.ts. One without the others mints a
 * code Polar will refuse, or emails about the wrong plan.
 */
export function discountableProductIds(): string[] {
	return [env.POLAR_PRODUCT_ID_SELLER_MONTHLY, env.POLAR_PRODUCT_ID_PRO_MONTHLY].filter(Boolean);
}

/**
 * Reverse map of product id to the /api/checkout params that rebuild it. Only
 * plans we make a recovery offer for: null is what keeps Growth and the Day
 * Passes out of the abandoned cart flow. See discountableProductIds on Growth.
 */
export function planForProduct(productId: string | null): { plan: string; billing: string } | null {
	if (!productId) return null;
	const map: Record<string, { plan: string; billing: string }> = {
		[env.POLAR_PRODUCT_ID_SELLER_MONTHLY]: { plan: 'seller', billing: 'monthly' },
		[env.POLAR_PRODUCT_ID_SELLER_YEARLY]: { plan: 'seller', billing: 'yearly' },
		[env.POLAR_PRODUCT_ID_PRO_MONTHLY]: { plan: 'pro', billing: 'monthly' },
		[env.POLAR_PRODUCT_ID_PRO_YEARLY]: { plan: 'pro', billing: 'yearly' }
	};
	return map[productId] ?? null;
}

export type MintedDiscount = { id: string; code: string; expiresAt: Date };

/**
 * Mint a single-use 50% discount for one user.
 *
 * `maxRedemptions: 1` is a GLOBAL cap in Polar, not a per-customer one — there is
 * no per-customer or new-customer rule in the API at all. That is precisely why
 * this mints a fresh code per person instead of sharing one: the recipient is the
 * only human who ever sees their code, so a global cap of 1 behaves as
 * "single use by this person". A shared code at maxRedemptions 1 would be burned
 * by whoever redeemed first and silently dead for everyone after.
 */
export async function mintAbandonedCartDiscount(userId: string): Promise<MintedDiscount | null> {
	return mintSingleUseDiscount({
		name: `NEW50 abandoned cart (${userId})`,
		prefix: 'NEW50',
		basisPoints: NEW50_BASIS_POINTS,
		products: discountableProductIds(),
		expiresAt: new Date(Date.now() + CODE_TTL_DAYS * 24 * 60 * 60 * 1000),
		metadata: { user_id: userId, campaign: 'abandoned_cart' }
	});
}

/**
 * Mint one single-use, first-payment-only percentage discount, scoped to
 * `products`. Shared by the abandoned cart and the Day Pass upsell; see
 * mintAbandonedCartDiscount for why every code is minted per person.
 */
export async function mintSingleUseDiscount(opts: {
	name: string;
	prefix: string;
	basisPoints: number;
	products: string[];
	expiresAt: Date;
	metadata: Record<string, string>;
}): Promise<MintedDiscount | null> {
	const { products, expiresAt } = opts;
	if (products.length === 0) {
		console.error(
			'[discounts] No monthly product ids configured — refusing to mint an unscoped discount'
		);
		return null;
	}

	const polar = createPolarClient();
	const code = mintCode(opts.prefix);

	try {
		const timeout = new Promise<never>((_, reject) =>
			setTimeout(() => reject(new Error('Polar API timeout')), POLAR_TIMEOUT_MS)
		);
		const discount = await Promise.race([
			polar.discounts.create({
				name: opts.name,
				code,
				type: 'percentage',
				basisPoints: opts.basisPoints,
				duration: 'once',
				maxRedemptions: 1,
				products,
				endsAt: expiresAt,
				metadata: opts.metadata
			}),
			timeout
		]);
		return { id: discount.id, code, expiresAt };
	} catch (e) {
		// Swallow. The caller is a webhook that must still return 200: a non-2xx
		// makes Polar retry, and a retry that succeeds after a transient failure
		// would mint a second live code for the same person.
		console.error('[discounts] mint failed:', e);
		return null;
	}
}
