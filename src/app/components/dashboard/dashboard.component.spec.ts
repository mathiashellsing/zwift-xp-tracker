import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardComponent } from './dashboard.component';
import { ZwiftAuthService } from '../../services/zwift-auth.service';
import { AuthState } from '../../models/auth.model';

describe('dashboard foreground refresh', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let state: BehaviorSubject<AuthState>;
  let sync: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
    state = new BehaviorSubject<AuthState>({
      isAuthenticated: true, email: 'rider@example.test', password: 'test-password',
      athleteId: 'rider-123', profile: null, currentXP: 1000, level: 37,
      totalClimbed: 18000, lastSynced: '2026-01-01T11:00:00.000Z',
      isLoading: false, error: null,
    });
    sync = vi.fn();
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [{ provide: ZwiftAuthService, useValue: { state: state.value, state$: state, sync } }],
    });
    // Test the real component lifecycle and host listeners without unrelated card/image rendering.
    TestBed.overrideComponent(DashboardComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    state.complete();
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('does not refresh just because the page became hidden', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sync).not.toHaveBeenCalled();
  });

  it.each([
    ['2026-01-01T11:59:01.000Z', 0],
    ['2026-01-01T11:59:00.000Z', 1],
    ['2026-01-01T11:00:00.000Z', 1],
    ['invalid timestamp', 1],
  ])('refreshes only stale or unknown data when last synced at %s', (lastSynced, requests) => {
    state.next({ ...state.value, lastSynced });
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sync).toHaveBeenCalledTimes(requests);
  });

  it.each([false, true])('handles browser history restoration (persisted=%s)', persisted => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', { value: persisted });
    window.dispatchEvent(event);
    expect(sync).toHaveBeenCalledTimes(persisted ? 1 : 0);
  });
});
