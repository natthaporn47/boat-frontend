import React, { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useDeviceLocation } from './useDeviceLocation';

const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'geolocation', original);
  else delete navigator.geolocation;
});
const setGeolocation = value => Object.defineProperty(navigator, 'geolocation', { configurable: true, value });

test('requests permission and ignores an older request callback under StrictMode', () => {
  const getCurrentPosition = jest.fn(); setGeolocation({ getCurrentPosition });
  const { result, unmount } = renderHook(useDeviceLocation, { wrapper: ({ children }) => <StrictMode>{children}</StrictMode> });
  expect(result.current.loading).toBe(true);
  act(() => result.current.requestLocation());
  const calls = getCurrentPosition.mock.calls;
  expect(calls[calls.length - 1][2]).toEqual({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  act(() => calls[0][0]({ coords: { latitude: 1, longitude: 2, accuracy: 100 } }));
  expect(result.current.position).toBeNull();
  act(() => calls[calls.length - 1][0]({ coords: { latitude: 13.9, longitude: 100.6, accuracy: 7 } }));
  expect(result.current.position).toEqual({ lat: 13.9, lng: 100.6, accuracy: 7 });
  expect(result.current.loading).toBe(false);
  unmount();
});

test('permission denial is explained and retry can recover', () => {
  const getCurrentPosition = jest.fn(); setGeolocation({ getCurrentPosition });
  const { result } = renderHook(useDeviceLocation);
  act(() => getCurrentPosition.mock.calls[0][1]({ code: 1 }));
  expect(result.current.error).toContain('อนุญาต Location');
  act(() => result.current.requestLocation());
  act(() => getCurrentPosition.mock.calls[1][0]({ coords: { latitude: 13.9, longitude: 100.6, accuracy: 7 } }));
  expect(result.current.error).toBe('');
  expect(result.current.position.lat).toBe(13.9);
});

test('unsupported browsers keep a clear fallback message', () => {
  setGeolocation(undefined);
  const { result } = renderHook(useDeviceLocation);
  expect(result.current.position).toBeNull();
  expect(result.current.loading).toBe(false);
  expect(result.current.error).toContain('ไม่รองรับ');
});
