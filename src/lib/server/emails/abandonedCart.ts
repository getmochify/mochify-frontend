import { Resend } from 'resend';
import { CODE_TTL_DAYS } from '$lib/server/discounts';
import { FOLLOWUP_DELAY_HOURS } from '$lib/server/emails/scheduled';
import { signUnsubscribeToken, unsubscribeUrl } from '$lib/server/unsubscribe';

export const FROM = 'Mochify <hello@mochify.app>';

// PECR (UK) and CAN-SPAM (US) both expect marketing email to identify the sender
// with a physical postal address. Mochify's ICO registration is public but is not
// a substitute for one.
//
// This is the only marketing stream on the domain, so it is also the only send
// that needs it. Transactional mail (magic links, receipts) is exempt.
const POSTAL_ADDRESS = 'Suite RA01, 195-197 Wood Street, London, E17 3NU';

const PLAN_NAMES: Record<string, string> = { seller: 'Seller', pro: 'Pro' };
const planName = (plan: string) => PLAN_NAMES[plan] ?? 'Seller';

type CartContext = {
	plan: string;
	billing: string;
	code: string;
	appUrl: string;
	unsubscribe: string;
	/** Billing country of the abandoned checkout, ISO 3166-1 alpha-2, or null. */
	country: string | null;
	/** First month and renewal, formatted in the buyer's currency (recoveryPrices). */
	prices: { full: string; discounted: string };
};

export function shell(inner: string, unsubscribe: string): string {
	return `
	<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#FDFBF7;padding:32px 16px">
	  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;padding:32px">
	    ${inner}
	  </div>
	  <div style="max-width:520px;margin:16px auto 0;text-align:center">
	    <p style="font-size:11px;color:#875F42;line-height:1.6;margin:0">
	      Mochify, privacy-first image processing.
	      ${POSTAL_ADDRESS ? `<br>${POSTAL_ADDRESS}` : ''}
	      <br>ICO registration ZC088248.
	      <br><a href="${unsubscribe}" style="color:#875F42;text-decoration:underline">Unsubscribe from offers</a>
	      &middot; <a href="mailto:hello@mochify.app" style="color:#875F42;text-decoration:underline">hello@mochify.app</a>
	    </p>
	  </div>
	</div>`;
}

export function button(href: string, label: string): string {
	return `<p style="margin:28px 0"><a href="${href}" style="display:inline-block;padding:14px 30px;background:#F06292;color:#ffffff;border-radius:12px;text-decoration:none;font-weight:bold;font-size:15px">${label}</a></p>`;
}

export function codeBlock(code: string): string {
	return `<p style="margin:20px 0;padding:14px;background:#FFF0F3;border-radius:12px;text-align:center;font-size:19px;font-weight:bold;letter-spacing:1px;color:#BE185D">${code}</p>`;
}

/**
 * India-only payment-method escape hatch.
 *
 * Indian recurring card payments fail often: the RBI e-mandate rules mean the
 * decline is usually the mandate rather than the card, and no discount code
 * fixes that. UPI does, but UPI is a one-time push payment, so the offer that
 * can actually take it is the Day Pass, not a subscription.
 *
 * Three deliberate choices:
 *
 * 1. Country-gated. "You can pay by UPI" shown to a UK abandoner is noise, and
 *    the line is only true for the market that has UPI.
 * 2. Links to `/pricing#day-pass`, not to a checkout. The Day Pass checkout is
 *    POST-only now (see api/checkout), so there is no URL to link to, and that
 *    is a feature here: an email link scanner cannot mint a Polar session.
 * 3. Quotes no price. The pricing page localizes it, and Polar may hold an INR
 *    price, so a hardcoded dollar amount could be simply wrong on arrival.
 *
 * Not asserted: that the Seller/Pro checkout itself offers UPI. If Polar
 * confirms UPI on the subscription products, the stronger line ("choose UPI at
 * checkout") belongs here and this fallback can become secondary.
 */
function indiaPaymentNote(ctx: CartContext, short = false): string {
	if (ctx.country !== 'IN') return '';
	const link = `${ctx.appUrl}/pricing#day-pass`;
	const anchor = `<a href="${link}" style="color:#F06292;font-weight:bold;text-decoration:underline">`;
	if (short) {
		return `
	    <p style="font-size:14px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      Paying from India? If the card was the problem rather than the price, the
	      Day Pass takes UPI as a one-time payment.
	      ${anchor}See the Day Pass</a>.
	    </p>`;
	}
	return `
	    <p style="font-size:14px;color:#4A2C2C;line-height:1.6;margin:0 0 14px;padding:14px;background:#FFF8F0;border-radius:12px">
	      <strong>Paying from India?</strong> A declined card is usually the recurring
	      mandate rather than the card itself. The Day Pass takes UPI and is a
	      one-time payment: 100 uploads in 24 hours, no subscription and no mandate
	      to set up. ${anchor}Get a Day Pass instead</a>.
	    </p>`;
}

/** The plain-text twin of indiaPaymentNote, as lines for the text part. */
function indiaPaymentText(ctx: CartContext, short = false): string[] {
	if (ctx.country !== 'IN') return [];
	const link = `${ctx.appUrl}/pricing#day-pass`;
	return [
		short
			? `Paying from India? If the card was the problem rather than the price, the Day Pass takes UPI as a one-time payment: ${link}`
			: `Paying from India? A declined card is usually the recurring mandate rather than the card itself. The Day Pass takes UPI and is a one-time payment: 100 uploads in 24 hours, no subscription and no mandate to set up. ${link}`,
		''
	];
}

/** The plain-text footer: everything `shell` puts under the HTML card. */
function textFooter(unsubscribe: string): string[] {
	return [
		'',
		'Mochify, privacy-first image processing.',
		...(POSTAL_ADDRESS ? [POSTAL_ADDRESS] : []),
		'ICO registration ZC088248.',
		`Unsubscribe from offers: ${unsubscribe}`,
		'hello@mochify.app'
	];
}

function checkoutLink(ctx: CartContext): string {
	const params = new URLSearchParams({
		plan: ctx.plan,
		billing: ctx.billing,
		code: ctx.code
	});
	return `${ctx.appUrl}/api/checkout?${params.toString()}`;
}

// Copy notes, per docs/abandoned-cart-new50.md:
// - Lead with the value, not the discount. "50% OFF!!" subject lines get filtered.
// - State the renewal price plainly. Burying it is what generates chargebacks.
// - No em dashes anywhere, per house style.
// - Each email has an HTML and a plain-text part, because HTML-only mail scores
//   worse with spam filters. Change the wording in both.

function firstEmail(ctx: CartContext): string {
	const name = planName(ctx.plan);
	return shell(
		`
	    <h1 style="font-size:21px;color:#4A2C2C;margin:0 0 16px">You were partway to ${name}</h1>
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      You started setting up Mochify ${name} and did not finish.
	    </p>
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      If it was the price that gave you pause, here is a code for 50% off your first month.
	      It works once, and only for you.
	    </p>
	    ${codeBlock(ctx.code)}
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      That is <strong>${ctx.prices.discounted} for your first month</strong> instead of ${ctx.prices.full}.
	      It renews at ${ctx.prices.full} a month afterwards, and you can cancel any time before then.
	    </p>
	    ${indiaPaymentNote(ctx)}
	    ${button(checkoutLink(ctx), `Finish setting up ${name}`)}
	    <p style="font-size:13px;color:#875F42;line-height:1.6;margin:0">
	      The code is applied automatically when you use that button. It expires in
	      ${CODE_TTL_DAYS} days.
	    </p>`,
		ctx.unsubscribe
	);
}

function firstEmailText(ctx: CartContext): string {
	const name = planName(ctx.plan);
	return [
		`You started setting up Mochify ${name} and did not finish.`,
		'',
		'If it was the price that gave you pause, here is a code for 50% off your first month. It works once, and only for you.',
		'',
		ctx.code,
		'',
		`That is ${ctx.prices.discounted} for your first month instead of ${ctx.prices.full}. It renews at ${ctx.prices.full} a month afterwards, and you can cancel any time before then.`,
		'',
		...indiaPaymentText(ctx),
		`Finish setting up ${name}: ${checkoutLink(ctx)}`,
		'',
		`The code is applied automatically when you use that link. It expires in ${CODE_TTL_DAYS} days.`,
		...textFooter(ctx.unsubscribe)
	].join('\n');
}

function followupEmail(ctx: CartContext): string {
	const name = planName(ctx.plan);
	return shell(
		`
	    <h1 style="font-size:21px;color:#4A2C2C;margin:0 0 16px">Your code expires in 5 days</h1>
	    <p style="font-size:15px;color:#4A2C2C;line-height:1.6;margin:0 0 14px">
	      Just a quick reminder that this is sitting unused. It takes ${name} to
	      ${ctx.prices.discounted} for the first month, then ${ctx.prices.full} a month.
	    </p>
	    ${codeBlock(ctx.code)}
	    ${indiaPaymentNote(ctx, true)}
	    ${button(checkoutLink(ctx), 'Use the code')}
	    <p style="font-size:13px;color:#875F42;line-height:1.6;margin:0">
	      If you have decided Mochify is not for you, that is genuinely fine. This is the last
	      email you will get about it.
	    </p>`,
		ctx.unsubscribe
	);
}

function followupEmailText(ctx: CartContext): string {
	return [
		'Your code expires in 5 days.',
		'',
		`Just a quick reminder that this is sitting unused. It takes ${planName(ctx.plan)} to ${ctx.prices.discounted} for the first month, then ${ctx.prices.full} a month.`,
		'',
		ctx.code,
		'',
		...indiaPaymentText(ctx, true),
		`Use the code: ${checkoutLink(ctx)}`,
		'',
		'If you have decided Mochify is not for you, that is genuinely fine. This is the last email you will get about it.',
		...textFooter(ctx.unsubscribe)
	].join('\n');
}

export type SentEmails = { firstId: string | null; followupId: string | null };

/**
 * Send the recovery email now and schedule the follow-up.
 *
 * Never throws. The caller is a webhook that must return 200 regardless, and a
 * failed send should not cost us the D1 row that records the minted code.
 */
export async function sendAbandonedCartEmails(
	resendKey: string | undefined,
	to: string,
	userId: string,
	opts: {
		plan: string;
		billing: string;
		code: string;
		appUrl: string;
		country: string | null;
		prices: { full: string; discounted: string };
	}
): Promise<SentEmails> {
	if (!resendKey) {
		console.warn('[abandoned-cart] RESEND_API_KEY is not set — skipping send');
		return { firstId: null, followupId: null };
	}

	const resend = new Resend(resendKey);
	const token = await signUnsubscribeToken(userId);
	const unsubscribe = unsubscribeUrl(opts.appUrl, token);
	const ctx: CartContext = { ...opts, unsubscribe };

	// RFC 8058. Renders the mail client's own unsubscribe button, which providers
	// weight in reputation scoring — worth having on the marketing stream so it
	// does not drag down deliverability of the magic links on the same domain.
	const headers = {
		'List-Unsubscribe': `<${opts.appUrl}/unsubscribe/one-click?token=${encodeURIComponent(token)}>, <${unsubscribe}>`,
		'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
	};

	let firstId: string | null = null;
	let followupId: string | null = null;

	try {
		const res = await resend.emails.send({
			from: FROM,
			to,
			subject: `Your Mochify ${planName(opts.plan)} setup is still waiting`,
			html: firstEmail(ctx),
			text: firstEmailText(ctx),
			headers
		});
		// The SDK reports a refused send in `error` rather than throwing.
		if (res.error) console.error('[abandoned-cart] first email failed:', res.error);
		firstId = res.data?.id ?? null;
	} catch (e) {
		console.error('[abandoned-cart] first email failed:', e);
	}

	try {
		const res = await resend.emails.send({
			from: FROM,
			to,
			subject: `${opts.code} expires in 5 days`,
			html: followupEmail(ctx),
			text: followupEmailText(ctx),
			headers,
			scheduledAt: new Date(Date.now() + FOLLOWUP_DELAY_HOURS * 60 * 60 * 1000).toISOString()
		});
		if (res.error) console.error('[abandoned-cart] follow-up scheduling failed:', res.error);
		followupId = res.data?.id ?? null;
	} catch (e) {
		console.error('[abandoned-cart] follow-up scheduling failed:', e);
	}

	return { firstId, followupId };
}
