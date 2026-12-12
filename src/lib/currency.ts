// Shared by the server (price lookup) and the pricing page (display). Keep it
// free of server-only imports.

// Currencies Stripe (and therefore Polar) quotes in whole units, so an amount
// of 1000 is ¥1,000 and not ¥10.00.
const ZERO_DECIMAL = new Set([
	'bif',
	'clp',
	'djf',
	'gnf',
	'jpy',
	'kmf',
	'krw',
	'mga',
	'pyg',
	'rwf',
	'ugx',
	'vnd',
	'vuv',
	'xaf',
	'xof',
	'xpf'
]);

// Number *grouping* is a property of the currency's home market, not of the
// page language: an Indian buyer expects lakh grouping (1,99,999), not
// 199,999. Everything else reads fine with English grouping, and the page copy
// around the price is English regardless.
// Per-currency grouping overrides, used when the caller does not name a locale.
// A page that knows its own locale passes it instead: EUR formatted as `en` is
// "€7.99", and a French visitor should be reading "7,99 €". The currency alone
// cannot decide that, because the euro is spelled differently in every euro
// market, which is why this stays a fallback rather than gaining a `eur` row.
const GROUPING_LOCALE: Record<string, string> = {
	inr: 'en-IN'
};

/**
 * What every visitor sees unless Polar holds a price in their own currency.
 * Amounts are minor units, matching Polar. Shared by every surface that quotes
 * a plan price so a repricing can't leave one of them stale, and the last line
 * of defence when Polar is unreachable: render real prices, never blanks.
 */
export const USD_PRICES: Record<string, number> = {
	sellerMonthly: 799,
	sellerYearly: 7999,
	proMonthly: 2499,
	proYearly: 24999,
	// Growth sits on the same curve the other steps do: Seller -> Pro is 4x the
	// volume for ~3.1x the price, and Pro -> Growth (1,200 -> 5,000 ops) applies
	// the same multiplier. 1.60c/op, ~23% under Pro's 2.08c, so "4x the images
	// for ~3x the price" stays true at every rung rather than only Pro's.
	growthMonthly: 7999,
	growthYearly: 79999,
	// $2.99 from 2026-11 (was $2): a quarter of western clickers paid at $2,
	// so price was not what held the pass back. Polar holds the other
	// currencies; this is the USD display and the fallback.
	dayPass: 299,
	dayPassPlus: 500,
	// Day Pass Max: 1,000 uploads, offered only for a drop past Day Pass+'s
	// 300. Kept well under Pro's $24.99 month so a one-off job never reads as
	// a reason to subscribe (and cancel). Added 2026-12-12.
	dayPassMax: 999
};

/**
 * The locale to FORMAT a price in: the page's language, in the visitor's region.
 *
 * The two are different questions and were being answered with one value. A page
 * is written in one language for everyone who reads it, but "$1,234.50" against
 * "1234,50 $" is a property of where the reader is, not of what they read: a
 * Mexican visitor on /es/pricing writes the symbol first and groups with commas,
 * and Spain does neither. Rendering all of Latin America with Spain's
 * conventions is what this fixes.
 *
 * It matters most in the case that looks least localised. Polar holds no Latin
 * American currency today, so those visitors are on the USD fallback, and a
 * fallback currency still has to be written the way the reader writes it.
 *
 * An unknown or malformed country (Cloudflare sends `XX` when it cannot place an
 * IP and `T1` for Tor exits) resolves to the bare language, which is what the
 * pages rendered before this existed. Intl is tolerant of a region it does not
 * know, falling back to the language's own defaults, so `es-XX` is safe.
 */
export function formatLocaleFor(language: string, country: string | null): string {
	if (!country || !/^[A-Za-z]{2}$/.test(country)) return language;
	// The page language may already carry a region: /pt-br/pricing is `pt-BR`, and
	// appending the visitor's country to that produced `pt-BR-BR`. Only the
	// primary subtag is the language; the region is the reader's, not the page's,
	// so a Portuguese visitor to the Brazilian page gets pt-PT formatting.
	const primary = language.split('-')[0];
	return `${primary}-${country.toUpperCase()}`;
}

/** Minor units (or whole units for zero-decimal currencies) to a real number. */
export function toMajorUnits(amount: number, currency: string): number {
	return ZERO_DECIMAL.has(currency.toLowerCase()) ? amount : amount / 100;
}

/**
 * "$7.99", "£6.99", "₹1,499", "¥1,000".
 *
 * Round amounts lose their decimals, so Day Pass+ reads "$5" rather than
 * "$5.00". Falls back to a plain code-prefixed number
 * if the runtime can't format the currency.
 */
export function formatPrice(amount: number, currency: string, locale?: string): string {
	const value = toMajorUnits(amount, currency);
	const fractionDigits = Number.isInteger(value) ? 0 : 2;
	try {
		return new Intl.NumberFormat(locale ?? GROUPING_LOCALE[currency.toLowerCase()] ?? 'en', {
			style: 'currency',
			currency: currency.toUpperCase(),
			currencyDisplay: 'narrowSymbol',
			minimumFractionDigits: fractionDigits,
			maximumFractionDigits: fractionDigits
		}).format(value);
	} catch {
		return `${currency.toUpperCase()} ${value.toFixed(fractionDigits)}`;
	}
}

/** The "$6.67 / mo, billed annually" line under an annual plan. */
export function formatMonthlyEquivalent(
	yearlyAmount: number,
	currency: string,
	locale?: string
): string {
	return formatPrice(Math.round(yearlyAmount / 12), currency, locale);
}

/** "Save 17%" — derived so a repriced plan can't leave a stale claim on the page. */
export function savingsPercent(monthlyAmount: number, yearlyAmount: number): number {
	const fullYear = monthlyAmount * 12;
	if (fullYear <= 0) return 0;
	return Math.round(((fullYear - yearlyAmount) / fullYear) * 100);
}
