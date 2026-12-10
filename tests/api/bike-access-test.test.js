import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bikePayload, message, uint } from '../fixtures/bike-progress.js';

const { authenticate } = vi.hoisted(() => ({ authenticate: vi.fn() }));
vi.mock('@codingwithspike/zwift-api-wrapper', () => ({
  ZwiftAPI: class { authenticate = authenticate; },
}));
import { handler } from '../../netlify/functions/bike-access-test.js';

describe('bike access function', () => {
  const event = { httpMethod: 'POST', body: JSON.stringify({ email: 'rider@example.test', password: 'private-test-password' }) };
  let fetchMock;

  beforeEach(() => {
    authenticate.mockResolvedValue({ access_token: 'private-test-token' });
    fetchMock = vi.fn().mockResolvedValue(new Response(bikePayload, {
      status: 200, headers: { 'Content-Type': 'application/x-protobuf-lite' },
    }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('issues one authenticated GET and returns only decoded bike fields and metadata', async () => {
    const response = await handler(event);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      'https://us-or-rly101.zwift.com/api/player-profile/user-game-storage/attributes?n=24',
      expect.objectContaining({
        method: 'GET', redirect: 'error', signal: expect.any(AbortSignal),
        headers: expect.objectContaining({ Authorization: 'Bearer private-test-token', Accept: 'application/x-protobuf-lite' }),
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(response.body)).toMatchObject({ outcome: 'decoded', bikeCount: 1, bikes: [{ level: 2, percentage: 0.5 }] });
    expect(response.body).not.toContain('private-test');
    expect(response.body).not.toContain('rider@example.test');
  });

  it.each([
    ['GET', '{}', 405], ['POST', '{', 400], ['POST', 'null', 400],
    ['POST', '{}', 400], ['POST', '{"email":42,"password":"x"}', 400],
  ])('rejects %s %s before authenticating', async (httpMethod, body, status) => {
    expect((await handler({ httpMethod, body })).statusCode).toBe(status);
    expect(authenticate).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports authentication failure without leaking the original error', async () => {
    authenticate.mockRejectedValue(new Error('private-test-password'));
    const response = await handler(event);
    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body)).toEqual({ outcome: 'login_failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not attempt a request without an access token', async () => {
    authenticate.mockResolvedValue(undefined);
    expect(JSON.parse((await handler(event)).body).outcome).toBe('missing_token');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([[401, 'unauthorized'], [403, 'forbidden'], [500, 'upstream_error']])(
    'reports HTTP %s separately from authentication or decoding errors', async (status, outcome) => {
      fetchMock.mockResolvedValue(new Response('private-test-upstream-body', { status }));
      const response = await handler(event);
      expect(JSON.parse(response.body)).toMatchObject({ upstreamStatus: status, outcome });
      expect(JSON.parse(response.body)).not.toHaveProperty('bikes');
      expect(response.body).not.toContain('private-test');
    },
  );

  it.each([
    [new Uint8Array(), 'empty'],
    [message(2, message(22, uint(3, 0))), 'no_bike_records'],
    [Uint8Array.of(18, 9), 'decode_failed'],
  ])('distinguishes empty, unrelated and malformed payloads (%s)', async (bytes, outcome) => {
    fetchMock.mockResolvedValue(new Response(bytes, { status: 200 }));
    expect(JSON.parse((await handler(event)).body).outcome).toBe(outcome);
  });

  it('reports a timeout/network failure without leaking request details', async () => {
    fetchMock.mockRejectedValue(new Error('private-test-token'));
    const response = await handler(event);
    expect(response.statusCode).toBe(502);
    expect(JSON.parse(response.body)).toEqual({ outcome: 'network_error' });
  });
});
