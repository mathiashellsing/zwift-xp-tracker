import { describe, expect, it } from 'vitest';
import { calculateTronProgress, isTronCheckpoint, TRON_TARGET } from './tron-progress';

describe('TRON progress', () => {
  const checkpoint = { meters: 12000, lifetimeClimbed: 18000 };

  it('counts only climbing since the checkpoint, without double counting repeated syncs', () => {
    expect(calculateTronProgress(checkpoint, 18000).meters).toBe(12000);
    const firstSync = calculateTronProgress(checkpoint, 18500);
    expect(firstSync).toEqual({ meters: 12500, remaining: 37500, percent: 25, current: true });
    expect(calculateTronProgress(checkpoint, 18500)).toEqual(firstSync);
    expect(calculateTronProgress(checkpoint, 19000).meters).toBe(13000);
    expect(checkpoint).toEqual({ meters: 12000, lifetimeClimbed: 18000 });
  });

  it.each([null, NaN, Infinity, -1, 17999])(
    'keeps the checkpoint and marks progress stale when lifetime climbing is %s',
    total => {
      expect(calculateTronProgress(checkpoint, total)).toEqual({
        meters: 12000, remaining: 38000, percent: 24, current: false,
      });
    },
  );

  it.each([50000, 50001, 100000])('caps progress at the TRON target for %s metres', total => {
    expect(calculateTronProgress({ meters: 0, lifetimeClimbed: 0 }, total)).toEqual({
      meters: TRON_TARGET, remaining: 0, percent: 100, current: true,
    });
  });

  it('does not announce completion early when ascent contains a fraction of a metre', () => {
    expect(calculateTronProgress({ meters: 0, lifetimeClimbed: 0 }, 49999.8)).toEqual({
      meters: 49999, remaining: 1, percent: 99.9, current: true,
    });
  });

  it('accepts a zero checkpoint and a completed checkpoint', () => {
    expect(isTronCheckpoint({ meters: 0, lifetimeClimbed: 0 })).toBe(true);
    expect(isTronCheckpoint({ meters: TRON_TARGET, lifetimeClimbed: 70000 })).toBe(true);
  });

  it.each([
    null, undefined, {}, '12000',
    { meters: 12.5, lifetimeClimbed: 0 },
    { meters: -1, lifetimeClimbed: 0 },
    { meters: 50001, lifetimeClimbed: 0 },
    { meters: NaN, lifetimeClimbed: 0 },
    { meters: 100, lifetimeClimbed: -1 },
    { meters: 100, lifetimeClimbed: Infinity },
    { meters: 100, lifetimeClimbed: '18000' },
  ])('rejects an invalid stored checkpoint: %j', checkpoint => {
    expect(isTronCheckpoint(checkpoint)).toBe(false);
  });
});
