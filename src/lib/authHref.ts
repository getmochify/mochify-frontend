/**
 * A link between the sign-in and create-account pages that keeps `next`.
 *
 * Someone sent to one of them from a checkout link and clicking across to the
 * other used to lose the checkout, discount code included. The default is left
 * off so the ordinary link stays clean.
 */
export function authHref(path: '/auth/login' | '/auth/register', next: string): string {
	return next === '/dashboard' ? path : `${path}?next=${encodeURIComponent(next)}`;
}
