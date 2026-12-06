import { getBoatPosition } from './boatPosition';

test('accepts valid backend coordinates, including zero', () => {
  expect(getBoatPosition({ position: { latitude: 0, longitude: 100 } })).toEqual({ lat: 0, lng: 100 });
});

test('does not turn missing, invalid or explicitly unfixed coordinates into a boat position', () => {
  for (const position of [undefined, {}, { latitude: null, longitude: null },
    { latitude: '13', longitude: '100' }, { latitude: 91, longitude: 100 },
    { latitude: 13, longitude: Infinity }]) expect(getBoatPosition({ position })).toBeNull();
  expect(getBoatPosition({ position: { latitude: 13, longitude: 100 }, sensors: { gps: { fix: false } } })).toBeNull();
});
