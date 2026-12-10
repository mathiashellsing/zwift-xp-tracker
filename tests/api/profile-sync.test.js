import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authenticate, fetchJSON } = vi.hoisted(() => ({ authenticate: vi.fn(), fetchJSON: vi.fn() }));
vi.mock('@codingwithspike/zwift-api-wrapper', () => ({
  ZwiftAPI: class { authenticate = authenticate; fetchJSON = fetchJSON; },
}));
import { handler as login } from '../../netlify/functions/login.js';
import { handler as sync } from '../../netlify/functions/sync.js';

describe.each([{ name: 'login', handler: login }, { name: 'sync', handler: sync }])('$name profile response', ({ handler }) => {
  const event = { httpMethod: 'POST', body: '{"email":"rider@example.test","password":"test-password"}' };
  let profile;

  beforeEach(() => {
    profile = { id: 123, firstName: 'Test', lastName: 'Rider', achievementLevel: 3751, totalExperiencePoints: 12345, totalDistanceClimbed: 18000 };
    authenticate.mockResolvedValue({ access_token: 'test-token' });
    fetchJSON.mockImplementation(async () => ({ statusCode: 200, body: profile }));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('turns the raw Zwift achievement level 3751 into level 37', async () => {
    const response = await handler(event);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ success: true, level: 37, xp: 12345, totalClimbed: 18000 });
    expect(fetchJSON).toHaveBeenCalledExactlyOnceWith('/api/profiles/me');
  });

  it.each([[0, 0], [100, 1], [3799, 37], [3800, 38], [10000, 100]])('decodes raw level %s as %s', async (raw, expected) => {
    profile.achievementLevel = raw;
    expect(JSON.parse((await handler(event)).body).level).toBe(expected);
  });

  it('preserves zero XP, level and climbing', async () => {
    Object.assign(profile, { achievementLevel: 0, totalExperiencePoints: 0, totalDistanceClimbed: 0 });
    expect(JSON.parse((await handler(event)).body)).toMatchObject({ xp: 0, level: 0, totalClimbed: 0 });
  });

  it.each([undefined, null, -1, Infinity, '18000'])('does not fabricate climbing from %s', async value => {
    profile.totalDistanceClimbed = value;
    expect(JSON.parse((await handler(event)).body).totalClimbed).toBeNull();
  });

  it('does not report success when the profile cannot be fetched', async () => {
    fetchJSON.mockResolvedValue({ statusCode: 503 });
    const response = await handler(event);
    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body).success).toBe(false);
  });
});
