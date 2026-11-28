import { Resend } from 'resend';
import { FROM, shell, button, codeBlock } from '$lib/server/emails/abandonedCart';
import { signUnsubscribeToken, unsubscribeUrl } from '$lib/server/unsubscribe';

/** Minor units to a display price, in the currency's own decimals (JPY has none). */
export function formatMoney(minor: number, currency: string): string {
	const fmt = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() });
	const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
	return fmt.format(minor / 10 ** digits);
}

export type UpsellCopy = {
	code: string;
	/** What the pass cost, formatted. */
	paid: string;
	/** Seller monthly, full and first-month prices, formatted. */
	full: string;
	discounted: string;
	/** True when the discount was capped and is less than the full pass price. */
	capped: boolean;
	validDays: number;
};

// Copy notes, as for the abandoned cart:
// - Lead with what they did, not the discount; "X% OFF" subjects get filtered.
// - State the renewal price plainly.
// - No em dashes anywhere, per house style.
function body(c: UpsellCopy, checkoutUrl: string): string {
	const offer = c.capped
		? `Here is half off your first month of Seller instead: <strong>${c.discounted}</strong> rather than ${c.full}.`
		: `The ${c.paid} you paid for it comes off your first month of Seller: <strong>${c.discounted}</strong> rather than ${c.full}.`;
	return `
	    <h1 style="font-size:21px;color:#4A2C2C;margin:0 0 16px">Thanks for trying the Day Pass</h1>
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      Your pass has run out. If you will need Mochify again, Seller gives you 300
	      images a month, the same file sizes and batches as the pass, with no
	      24-hour clock.
	    </p>
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      ${offer} It renews at ${c.full} a month afterwards, and you can cancel any time.
	    </p>
	    ${codeBlock(c.code)}
	    ${button(checkoutUrl, 'Start Seller')}
	    <p style="font-size:13px;color:#875F42;line-height:1.6;margin:0">
	      The code is applied when you use that button, works once, and expires in
	      ${c.validDays} days. This is the only email about it.
	    </p>`;
}

/**
 * Schedule the upsell for `sendAt`. Returns the Resend email id, or null if the
 * send could not be scheduled. Never throws.
 */
export async function scheduleDayPassUpsellEmail(
	resendKey: string | undefined,
	to: string,
	userId: string,
	appUrl: string,
	copy: UpsellCopy,
	sendAt: Date
): Promise<string | null> {
	if (!resendKey) {
		console.warn('[day-pass-upsell] RESEND_API_KEY is not set, skipping send');
		return null;
	}
	try {
		const token = await signUnsubscribeToken(userId);
		const unsubscribe = unsubscribeUrl(appUrl, token);
		const params = new URLSearchParams({ plan: 'seller', billing: 'monthly', code: copy.code });
		const checkoutUrl = `${appUrl}/api/checkout?${params.toString()}`;
		const res = await new Resend(resendKey).emails.send({
			from: FROM,
			to,
			subject: copy.capped
				? 'Half off your first month of Seller'
				: `The ${copy.paid} you spent, off Mochify Seller`,
			html: shell(body(copy, checkoutUrl), unsubscribe),
			// RFC 8058, as on the abandoned cart stream.
			headers: {
				'List-Unsubscribe': `<${appUrl}/unsubscribe/one-click?token=${encodeURIComponent(token)}>, <${unsubscribe}>`,
				'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
			},
			scheduledAt: sendAt.toISOString()
		});
		if (res.error) console.error('[day-pass-upsell] schedule failed:', res.error);
		return res.data?.id ?? null;
	} catch (e) {
		console.error('[day-pass-upsell] schedule failed:', e);
		return null;
	}
}
