import { dev } from '$app/environment';
import { error } from '@sveltejs/kit';

// Internal preview of the mascot kit. Exists in `npm run dev` only: a 404 in
// every build, so it can never be crawled, prerendered or linked to.
// `?error=500` renders the error page for that status, to preview its pose.
export const prerender = false;

export function load({ url }) {
	if (!dev) error(404, 'Not found');
	const status = Number(url.searchParams.get('error'));
	if (status >= 400 && status < 600) error(status, 'Preview');
}
