import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ZwiftAuthService } from './zwift-auth.service';
import { LoginResponse, SyncResponse, ZwiftBackendService } from './zwift-backend.service';

describe('ZwiftAuthService', () => {
  const loginResult: LoginResponse = {
    success: true, athleteId: 'rider-123',
    profile: { firstName: 'Test', lastName: 'Rider' },
    xp: 1000, level: 37, totalClimbed: 18000,
  };
  let pendingSync: Subject<SyncResponse>;
  let backend: {
    login: ReturnType<typeof vi.fn>;
    syncXP: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };

  const storedSession = () => {
    for (const [key, value] of Object.entries({
      email: 'rider@example.test', password: 'test-password', athleteId: 'rider-123',
      xp: '1000', level: '37', totalClimbed: '18000',
      lastSynced: '2026-01-01T10:00:00.000Z',
    })) localStorage.setItem('zwift-session.' + key, value);
  };
  const create = () => TestBed.inject(ZwiftAuthService);

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
    pendingSync = new Subject<SyncResponse>();
    backend = {
      login: vi.fn().mockReturnValue(of(loginResult)),
      syncXP: vi.fn().mockReturnValue(pendingSync),
      logout: vi.fn().mockReturnValue(of({ success: true })),
    };
    TestBed.configureTestingModule({
      providers: [ZwiftAuthService, { provide: ZwiftBackendService, useValue: backend }],
    });
  });

  afterEach(() => {
    pendingSync.complete();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('does not sync a logged-out session, even on an explicit refresh', () => {
    const auth = create();
    auth.sync();
    expect(auth.state.isAuthenticated).toBe(false);
    expect(backend.syncXP).not.toHaveBeenCalled();
  });

  it('refreshes a restored session once while keeping cached stats visible', () => {
    storedSession();
    const auth = create();
    expect(backend.syncXP).toHaveBeenCalledExactlyOnceWith('rider@example.test', 'test-password');
    expect(auth.state).toMatchObject({ isLoading: true, currentXP: 1000, level: 37, totalClimbed: 18000 });
    auth.sync();
    auth.sync();
    expect(backend.syncXP).toHaveBeenCalledTimes(1);
  });

  it('uses the login response without making a redundant startup sync', () => {
    const auth = create();
    auth.login('rider@example.test', 'test-password');
    expect(auth.state).toMatchObject({ isAuthenticated: true, level: 37, totalClimbed: 18000 });
    expect(backend.syncXP).not.toHaveBeenCalled();
  });

  it('decodes the raw achievement level in a profile-only login response', () => {
    backend.login.mockReturnValue(of({
      success: true, athleteId: 'rider-123',
      profile: { firstName: 'Test', lastName: 'Rider', achievementLevel: 3751, totalExperiencePoints: 12345 },
    }));
    const auth = create();
    auth.login('rider@example.test', 'test-password');
    expect(auth.state.level).toBe(37);
    expect(auth.state.currentXP).toBe(12345);
  });

  it('migrates the previously cached raw level 3751 to level 37', () => {
    storedSession();
    localStorage.setItem('zwift-session.level', '3751');
    expect(create().state.level).toBe(37);
    expect(localStorage.getItem('zwift-session.level')).toBe('37');
  });

  it('updates and saves climbing before invoking the TRON calibration callback', () => {
    const auth = create();
    auth.login('rider@example.test', 'test-password');
    const calibrated = vi.fn(() => {
      expect(auth.state.totalClimbed).toBe(18500);
      expect(localStorage.getItem('zwift-session.totalClimbed')).toBe('18500');
    });
    auth.sync(calibrated);
    pendingSync.next({ success: true, xp: 1500, level: 38, totalClimbed: 18500 });
    expect(calibrated).toHaveBeenCalledOnce();
    expect(auth.state).toMatchObject({ currentXP: 1500, level: 38, isLoading: false, error: null });
    expect(auth.state.lastSynced).toBe('2026-01-01T12:00:00.000Z');
  });

  it('keeps unavailable climbing distinct from zero', () => {
    storedSession();
    const auth = create();
    pendingSync.next({ success: true, totalClimbed: 0 });
    expect(auth.state.totalClimbed).toBe(0);
    auth.sync();
    pendingSync.next({ success: true, totalClimbed: null });
    expect(auth.state.totalClimbed).toBeNull();
    expect(localStorage.getItem('zwift-session.totalClimbed')).toBeNull();
  });

  it('retains cached progress and sync time on an unsuccessful response, then permits retry', () => {
    storedSession();
    const auth = create();
    pendingSync.next({ success: false, error: 'Zwift unavailable' });
    expect(auth.state).toMatchObject({
      currentXP: 1000, level: 37, totalClimbed: 18000,
      lastSynced: '2026-01-01T10:00:00.000Z', isLoading: false, error: 'Zwift unavailable',
    });
    auth.sync();
    expect(backend.syncXP).toHaveBeenCalledTimes(2);
    expect(auth.state.error).toBeNull();
  });

  it('handles network errors without losing cached data or invoking calibration', () => {
    const auth = create();
    auth.login('rider@example.test', 'test-password');
    backend.syncXP.mockReturnValue(throwError(() => ({ error: { error: 'Network offline' } })));
    const calibrated = vi.fn();
    auth.sync(calibrated);
    expect(auth.state).toMatchObject({ currentXP: 1000, totalClimbed: 18000, isLoading: false, error: 'Network offline' });
    expect(calibrated).not.toHaveBeenCalled();
  });

  it('cancels a pending sync on sign-out so a late response cannot restore session data', () => {
    storedSession();
    const auth = create();
    expect(pendingSync.observed).toBe(true);
    auth.logout();
    expect(pendingSync.observed).toBe(false);
    pendingSync.next({ success: true, xp: 9999, totalClimbed: 99999 });
    expect(auth.state).toMatchObject({ isAuthenticated: false, currentXP: 0, totalClimbed: null, isLoading: false });
    expect(localStorage.getItem('zwift-session.password')).toBeNull();
    expect(localStorage.getItem('zwift-session.athleteId')).toBeNull();
  });

  it('starts logged out if browser storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    expect(create().state.isAuthenticated).toBe(false);
    expect(backend.syncXP).not.toHaveBeenCalled();
  });
});
