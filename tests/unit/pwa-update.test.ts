import { describe, expect, it } from 'vitest';
import {
  initialUpdateState,
  isPromptVisible,
  updateReducer,
  type UpdateEvent,
  type UpdateState,
} from '@/lib/pwa/update-state';

const run = (state: UpdateState, ...events: ReadonlyArray<UpdateEvent>): UpdateState => events.reduce(updateReducer, state);
const controlled = initialUpdateState(true);

describe('update prompt', () => {
  it('stays quiet on the very first install', () => {
    const first = initialUpdateState(false);
    expect(run(first, { type: 'waiting' }).phase).toBe('idle');
    // clients.claim() on first install changes the controller; that must not reload.
    expect(run(first, { type: 'controllerchange' }).phase).toBe('idle');
  });

  it('offers later versions to a tab the first install claimed', () => {
    const claimed = run(initialUpdateState(false), { type: 'controllerchange' });
    expect(claimed).toEqual({ phase: 'idle', wasControlled: true });
    expect(run(claimed, { type: 'waiting' }).phase).toBe('available');
    expect(run(claimed, { type: 'waiting' }, { type: 'accept' }, { type: 'controllerchange' }).phase).toBe('reloading');
  });

  it('offers a newer worker again if one replaces the worker being applied', () => {
    const applying = run(controlled, { type: 'waiting' }, { type: 'accept' });
    expect(run(applying, { type: 'waiting' }).phase).toBe('available');
  });

  it('offers a waiting version and applies it only when accepted', () => {
    const offered = run(controlled, { type: 'waiting' });
    expect(offered.phase).toBe('available');
    expect(isPromptVisible(offered.phase)).toBe(true);

    const applying = run(offered, { type: 'accept' });
    expect(applying.phase).toBe('applying');
    expect(isPromptVisible(applying.phase)).toBe(true);

    expect(run(applying, { type: 'controllerchange' }).phase).toBe('reloading');
  });

  it('reloads once, however many controller changes arrive', () => {
    const reloading = run(controlled, { type: 'waiting' }, { type: 'accept' }, { type: 'controllerchange' });
    expect(run(reloading, { type: 'controllerchange' }, { type: 'waiting' })).toBe(reloading);
  });

  it('can be dismissed, and offers a newer version again', () => {
    const dismissed = run(controlled, { type: 'waiting' }, { type: 'dismiss' });
    expect(dismissed.phase).toBe('dismissed');
    expect(isPromptVisible(dismissed.phase)).toBe(false);
    expect(run(dismissed, { type: 'accept' }).phase).toBe('dismissed');
    expect(run(dismissed, { type: 'waiting' }).phase).toBe('available');
  });

  it('follows an update accepted in another tab', () => {
    expect(run(controlled, { type: 'waiting' }, { type: 'controllerchange' }).phase).toBe('reloading');
  });

  it('ignores accept and dismiss with nothing waiting', () => {
    expect(run(controlled, { type: 'accept' })).toBe(controlled);
    expect(run(controlled, { type: 'dismiss' })).toBe(controlled);
  });

  it('never mutates the previous state', () => {
    const before = Object.freeze(initialUpdateState(true));
    const after = updateReducer(before, { type: 'waiting' });
    expect(before.phase).toBe('idle');
    expect(after).not.toBe(before);
  });
});
