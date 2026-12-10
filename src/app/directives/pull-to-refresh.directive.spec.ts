import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PullToRefreshDirective, PULL_REFRESH_THRESHOLD } from './pull-to-refresh.directive';

@Component({
  standalone: true,
  imports: [PullToRefreshDirective],
  template: `
    <div appPullToRefresh [refreshDisabled]="disabled"
      (refreshRequested)="refreshes = refreshes + 1" (pullDistanceChange)="distance = $event">
      <p>Pull here</p>
      <button><span>Action</span></button>
      <input>
      <div class="nested" style="overflow-y: auto"><span>Scrollable content</span></div>
    </div>
  `,
})
class TestHost {
  disabled = false;
  refreshes = 0;
  distance = 0;
}

describe('pull to refresh', () => {
  let fixture: ComponentFixture<TestHost>;
  let root: HTMLElement;
  let originalScrollingElement: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalScrollingElement = Object.getOwnPropertyDescriptor(document, 'scrollingElement');
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: document.documentElement });
    document.documentElement.scrollTop = 0;
    TestBed.configureTestingModule({ imports: [TestHost] });
    fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    root = fixture.nativeElement.querySelector('[appPullToRefresh]');
  });

  afterEach(() => {
    document.documentElement.scrollTop = 0;
    if (originalScrollingElement) Object.defineProperty(document, 'scrollingElement', originalScrollingElement);
    else Reflect.deleteProperty(document, 'scrollingElement');
    vi.restoreAllMocks();
  });

  function touch(type: string, y: number, x = 0, target: Element = root, count = 1, cancelable = true) {
    const event = new Event(type, { bubbles: true, cancelable });
    Object.defineProperty(event, 'touches', {
      value: Array.from({ length: count }, () => ({ clientX: x, clientY: y })),
    });
    target.dispatchEvent(event);
    return event;
  }

  it('refreshes once on release past the threshold and resets the indicator', () => {
    touch('touchstart', 0);
    const move = touch('touchmove', PULL_REFRESH_THRESHOLD * 2);
    expect(move.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.distance).toBe(PULL_REFRESH_THRESHOLD);
    expect(fixture.componentInstance.refreshes).toBe(0);
    touch('touchend', 128, 0, root, 0);
    touch('touchend', 128, 0, root, 0);
    expect(fixture.componentInstance.refreshes).toBe(1);
    expect(fixture.componentInstance.distance).toBe(0);
  });

  it('does not refresh a short pull or a pull retracted before release', () => {
    touch('touchstart', 0);
    touch('touchmove', 60);
    touch('touchend', 60);
    expect(fixture.componentInstance.refreshes).toBe(0);
    touch('touchstart', 0);
    touch('touchmove', 180);
    touch('touchmove', 4);
    touch('touchend', 4);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it('leaves normal scrolling alone when the document is not at the top', () => {
    document.documentElement.scrollTop = 80;
    touch('touchstart', 0);
    expect(touch('touchmove', 180).defaultPrevented).toBe(false);
    touch('touchend', 180);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it.each([{ x: 0, y: -100 }, { x: 200, y: 80 }])('ignores upward/horizontal movement %j', ({ x, y }) => {
    touch('touchstart', 0);
    expect(touch('touchmove', y, x).defaultPrevented).toBe(false);
    touch('touchend', y, x);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it.each(['button span', 'input'])('leaves interactive target %s alone', selector => {
    const target = root.querySelector(selector)!;
    touch('touchstart', 0, 0, target);
    touch('touchmove', 180, 0, target);
    touch('touchend', 180, 0, target);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it('does not steal gestures from independently scrollable content', () => {
    const nested = root.querySelector<HTMLElement>('.nested')!;
    Object.defineProperty(nested, 'scrollHeight', { value: 500 });
    Object.defineProperty(nested, 'clientHeight', { value: 100 });
    const target = nested.querySelector('span')!;
    touch('touchstart', 0, 0, target);
    expect(touch('touchmove', 180, 0, target).defaultPrevented).toBe(false);
    touch('touchend', 180, 0, target);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it('cancels an active gesture when refresh becomes disabled, as during sync or a modal', () => {
    touch('touchstart', 0);
    touch('touchmove', 180);
    fixture.componentInstance.disabled = true;
    fixture.detectChanges();
    touch('touchend', 180);
    expect(fixture.componentInstance.refreshes).toBe(0);
    expect(fixture.componentInstance.distance).toBe(0);
  });

  it.each(['touchcancel', 'multitouch', 'uncancelable'])('cancels on %s', reason => {
    touch('touchstart', 0);
    touch('touchmove', 180);
    if (reason === 'touchcancel') touch('touchcancel', 180);
    if (reason === 'multitouch') touch('touchmove', 180, 0, root, 2);
    if (reason === 'uncancelable') touch('touchmove', 180, 0, root, 1, false);
    touch('touchend', 180);
    expect(fixture.componentInstance.refreshes).toBe(0);
  });

  it('removes native listeners when the host is destroyed', () => {
    const stopNativeRefresh = vi.fn();
    fixture.destroy();
    touch('touchstart', 0);
    const move = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: [{ clientX: 0, clientY: 180 }] });
    move.preventDefault = stopNativeRefresh;
    root.dispatchEvent(move);
    expect(stopNativeRefresh).not.toHaveBeenCalled();
  });
});
