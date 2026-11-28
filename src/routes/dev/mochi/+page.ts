import { dev } from '$app/environment';
import { error } from '@sveltejs/kit';

// Internal preview of the mascot kit. Exists in `npm run dev` only: a 404 in
// every build, so it can never be crawled, prerendered or linked to.
export const prerender = false;

export function load() {
	if (!dev) error(404, 'Not found');
}
