// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authReturnPath, clearGuestReportClaim, consumeAuthReturnPath, hasGuestReportClaim,
  rememberEmailReturnPath, rememberGoogleReturnPath, rememberGuestReportClaim,
} from '../../lib/authReturnPath';

afterEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Google sign-in report return path', () => {
  it('keeps the original report through a callback retry and consumes it after success', () => {
    const report = '/report-lost?myPetId=50000000-0000-4000-8000-000000000021';
    window.history.replaceState(null, '', report);
    rememberGoogleReturnPath();
    window.history.replaceState(null, '', '/auth/complete');
    rememberGoogleReturnPath();
    expect(consumeAuthReturnPath()).toBe(report);
    expect(consumeAuthReturnPath()).toBe('/');
  });

  it('keeps the found-report route and ignores other paths and parameters', () => {
    expect(authReturnPath('/report-found', '?next=//example.invalid')).toBe('/report-found');
    expect(authReturnPath('/report-lost', '?myPetId=/unrelated')).toBe('/report-lost');
    expect(authReturnPath('//example.invalid/report-found')).toBe('/');
  });
});

describe('sign-in from filtered listings', () => {
  const filters = new URLSearchParams({ status: 'found', type: 'Муур', district: 'Сонгинохайрхан', q: 'цагаан' });
  const listing = '/listings?' + filters;

  it('preserves the supported filters and drops unrelated redirect parameters after Google sign-in', () => {
    window.history.replaceState(null, '', listing + '&next=https://example.invalid');
    rememberGoogleReturnPath();
    window.history.replaceState(null, '', '/auth/complete');
    expect(consumeAuthReturnPath()).toBe(listing);
  });

  it('keeps the enabled filters for an email callback opened in a new tab', () => {
    window.history.replaceState(null, '', listing);
    expect(rememberEmailReturnPath()).toBe(true);
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/auth/complete');
    expect(consumeAuthReturnPath()).toBe(listing);
    expect(consumeAuthReturnPath()).toBe('/');
  });

  it('ignores an expired email return path', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    window.history.replaceState(null, '', listing);
    rememberEmailReturnPath();
    now.mockReturnValue(61 * 60 * 1000);
    expect(consumeAuthReturnPath()).toBe('/');
  });
});

describe('sign-in from a report filled while signed out', () => {
  it('returns an email link to the report in a new tab', () => {
    window.history.replaceState(null, '', '/report-found?next=//example.invalid');
    expect(rememberEmailReturnPath()).toBe(true);
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/auth/complete');
    expect(consumeAuthReturnPath()).toBe('/report-found');
    window.history.replaceState(null, '', '/');
    expect(rememberEmailReturnPath()).toBe(false);
  });

  it('lets only the same report type receive the draft, for one hour', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    window.history.replaceState(null, '', '/report-lost');
    rememberGuestReportClaim();
    expect(hasGuestReportClaim('lost')).toBe(true);
    expect(hasGuestReportClaim('found')).toBe(false);
    now.mockReturnValue(61 * 60 * 1000);
    expect(hasGuestReportClaim('lost')).toBe(false);
  });

  it('keeps the claim through a callback retry but drops it when sign-in starts on another page', () => {
    window.history.replaceState(null, '', '/report-lost');
    rememberGuestReportClaim();
    window.history.replaceState(null, '', '/auth/complete');
    rememberGuestReportClaim();
    expect(hasGuestReportClaim('lost')).toBe(true);
    window.history.replaceState(null, '', '/listings');
    rememberGuestReportClaim();
    expect(hasGuestReportClaim('lost')).toBe(false);
    clearGuestReportClaim();
  });
});
