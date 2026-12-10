import { describe, expect, it } from 'vitest';
import { decodeBikeProgress } from '../../netlify/functions/utils/bikeProgress.js';
import { bikePayload, bikeRecord, concat, float, message, storage, text, uint, varint } from '../fixtures/bike-progress.js';

describe('decodeBikeProgress', () => {
  it('decodes bike identity, level, progress, totals and upgrade history', () => {
    expect(decodeBikeProgress(bikePayload)).toEqual([{
      signature: 'frame-test-123', level: 2,
      levelDistance: 12345, totalDistance: 200000,
      levelElevation: 345, totalElevation: 1234,
      levelMovingTime: 900, totalMovingTime: 5400,
      lastUpgrade: 1700000000000, time: 1700000001000, percentage: 0.5,
      upgrades: [{ time: 1700000000000, level: 2, price: 50000 }],
    }]);
  });

  it('decodes multiple bikes and preserves zeros without inventing absent fields', () => {
    const bikes = decodeBikeProgress(storage(bikeRecord, concat(text(1, 'new-frame'), uint(2, 0), float(15, 0))));
    expect(bikes).toHaveLength(2);
    expect(bikes[1]).toEqual({ signature: 'new-frame', level: 0, percentage: 0, upgrades: [] });
    expect(bikes[1]).not.toHaveProperty('levelDistance');
  });

  it('supports UTF-8 signatures and sliced buffers with a nonzero offset', () => {
    const payload = storage(text(1, 'cykel-åäö'));
    const wrapped = concat([255, 255], payload, [255]);
    expect(decodeBikeProgress(wrapped.subarray(2, wrapped.length - 1))[0].signature).toBe('cykel-åäö');
    expect(decodeBikeProgress(payload.buffer)[0].signature).toBe('cykel-åäö');
  });

  it('preserves uint64 values larger than JavaScript safe integers as strings', () => {
    const bikes = decodeBikeProgress(storage(concat(text(1, 'frame'), uint(11, 18446744073709551615n))));
    expect(bikes[0].time).toBe('18446744073709551615');
    expect(() => JSON.stringify(bikes)).not.toThrow();
  });

  it('skips unknown fields of supported wire types and unrelated attributes', () => {
    const unknown = concat(
      uint(99, 123), message(100, Uint8Array.of(1, 2, 3)),
      varint(101 * 8 + 1), new Uint8Array(8),
      float(102, 3.5),
    );
    const payload = concat(storage(concat(bikeRecord, unknown)), message(2, message(22, uint(3, 0))), unknown);
    expect(decodeBikeProgress(payload)).toEqual(decodeBikeProgress(bikePayload));
    expect(decodeBikeProgress(message(2, message(22, uint(3, 0))))).toEqual([]);
    expect(decodeBikeProgress(new Uint8Array())).toEqual([]);
  });

  it.each([
    ['truncated length', Uint8Array.of(18, 9, 1)],
    ['zero field tag', Uint8Array.of(0)],
    ['unsupported group', Uint8Array.of(19)],
    ['unterminated varint', new Uint8Array(11).fill(128)],
    ['wrong attribute type', uint(2, 1)],
    ['wrong bike type', message(2, uint(24, 1))],
    ['missing bike identity', storage(uint(2, 1))],
    ['wrong level type', storage(concat(text(1, 'frame'), float(2, 1)))],
    ['truncated float', concat(varint(7 * 8 + 5), [1])],
    ['invalid UTF-8', storage(message(1, Uint8Array.of(255)))],
    ['nonfinite progress', storage(concat(text(1, 'frame'), float(15, Infinity)))],
    ['oversized response', new Uint8Array(1024 * 1024 + 1)],
  ])('rejects %s instead of returning misleading progress', (_name, bytes) => {
    expect(() => decodeBikeProgress(bytes)).toThrow();
  });
});
