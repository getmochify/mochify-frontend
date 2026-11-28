/**
 * The mascot's poses. One character, six moods, each for a fixed kind of moment:
 * - idle: resting, the default face
 * - squish: working (a conversion is running); squash-and-stretch loop
 * - done: a run finished; bounces back with a closed-eye smile
 * - sheepish: a limit or paywall; side glance and a sweat drop, still friendly
 * - celebrate: a payment or Day Pass went through; sparkles
 * - dizzy: errors and offline
 *
 * Decorative everywhere it appears: never the only carrier of a message.
 */
export type MochiPose = 'idle' | 'squish' | 'done' | 'sheepish' | 'celebrate' | 'dizzy';

/**
 * Height over width of the box. The art is cropped to the body (viewBox
 * 0 40 200 140): the 404 canvas leaves a quarter of empty space above the head,
 * which at 24px would leave a 16px mochi. Sparkles above the head overflow.
 */
export const MOCHI_RATIO = 0.7;

/** Named sizes, in CSS px of width. */
export const MOCHI_SIZES = { xs: 24, sm: 40, md: 72, lg: 160 } as const;
export type MochiSize = keyof typeof MOCHI_SIZES | number;

export function mochiWidth(size: MochiSize): number {
	return typeof size === 'number' ? size : MOCHI_SIZES[size];
}
