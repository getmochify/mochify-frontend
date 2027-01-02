import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountAgeDays, flowTier, offersDayPass, type FlowPlan } from '../src/lib/flowLimit.ts';

const offer = (plan: FlowPlan | null, signedIn: boolean, left: number | null, enabled = true) =>
	offersDayPass({ plan, signedIn, left, enabled });

test('a free account with nothing left is offered the Day Pass', () => {
	assert.equal(offer('free', true, 0), true);
});

test('a free account with images left is not', () => {
	assert.equal(offer('free', true, 1), false);
	assert.equal(offer('free', true, 25), false);
	assert.equal(offer('free', true, Infinity), false);
});

test('a guest is never offered it, whatever is left', () => {
	for (const left of [0, 1, 3, null]) assert.equal(offer('free', false, left), false);
});

test('paid plans and an active Day Pass are never offered it, even at zero', () => {
	for (const plan of ['seller', 'pro', 'growth', 'day'] as const)
		assert.equal(offer(plan, true, 0), false, plan);
});

test('nothing is offered before the plan or the count is known', () => {
	assert.equal(offer(null, true, 0), false);
	assert.equal(offer('free', true, null), false);
});

test('nothing is offered while the Day Pass is switched off', () => {
	assert.equal(offer('free', true, 0, false), false);
});

test('the tier reported to analytics', () => {
	assert.equal(flowTier('free', false), 'guest');
	assert.equal(flowTier('free', true), 'free');
	assert.equal(flowTier('day', true), 'day');
	assert.equal(flowTier('seller', true), 'paid');
});

test('account age in whole days, and nothing for a date we cannot trust', () => {
	const now = Date.UTC(2027, 0, 10);
	assert.equal(accountAgeDays(new Date(Date.UTC(2027, 0, 10) - 3_600_000), now), 0);
	assert.equal(accountAgeDays('2027-01-01T00:00:00.000Z', now), 9);
	for (const bad of [undefined, null, 'nope', now + 1])
		assert.equal(accountAgeDays(bad, now), undefined);
});
