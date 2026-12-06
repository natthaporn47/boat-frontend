import React, { StrictMode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { importLibrary } from "@googlemaps/js-api-loader";

jest.mock("@googlemaps/js-api-loader", () => ({
  setOptions: jest.fn(),
  importLibrary: jest.fn(),
}));

process.env.REACT_APP_GOOGLE_MAPS_API_KEY = "test-google-maps-key";
const MapView = require("./MapView").default;
const createMap = jest.fn();
const unbindAll = jest.fn();
const panTo = jest.fn();
const markerPositions = [];
const lines = [];
class TestPolyline {
  constructor(options) { this.options = options; this.setPath = jest.fn(); this.setMap = jest.fn(); lines.push(this); }
}
class TestOverlay {
  setMap(map) {
    if (map) { this.onAdd(); this.draw(); } else this.onRemove();
  }
  getPanes() { return { markerLayer: document.body }; }
  getProjection() { return { fromLatLngToDivPixel: position => {
    markerPositions.push(position);
    return { x: 10, y: 20 };
  } }; }
}

beforeEach(() => {
  jest.clearAllMocks();
  markerPositions.length = 0;
  lines.length = 0;
  createMap.mockImplementation(function (container) {
    container.textContent = "Google Maps";
    return { unbindAll, panTo };
  });
  importLibrary.mockResolvedValue({ Map: createMap, OverlayView: TestOverlay, Polyline: TestPolyline });
});

test("loads one map in StrictMode and supports navigating back", async () => {
  const { unmount } = render(
    <StrictMode>
      <MapView />
    </StrictMode>
  );

  expect(screen.getByRole("status")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  expect(createMap).toHaveBeenCalledTimes(1);
  unmount();
  expect(unbindAll).toHaveBeenCalledTimes(1);
  render(<MapView />);
  await waitFor(() => expect(createMap).toHaveBeenCalledTimes(2));
});

test("shows a useful error when the map service cannot load", async () => {
  importLibrary.mockRejectedValueOnce(new Error("Network unavailable"));
  render(<MapView />);
  expect(await screen.findByRole("alert")).toHaveTextContent("ไม่สามารถโหลดแผนที่ได้");
  expect(screen.getByLabelText("แผนที่การทำงาน")).toHaveAttribute("aria-busy", "false");
});

test("does not create a map after navigating away while it is loading", async () => {
  let resolveLibrary;
  importLibrary.mockReturnValueOnce(new Promise(resolve => { resolveLibrary = resolve; }));
  const { unmount } = render(<MapView />);
  unmount();
  await act(async () => {
    resolveLibrary({ Map: createMap });
  });
  expect(createMap).not.toHaveBeenCalled();
});

test('updates and removes the boat position without recreating the map', async () => {
  const { rerender, unmount } = render(<MapView position={{ lat: 13, lng: 100 }} followPosition />);
  expect(await screen.findByRole('img', { name: 'ตำแหน่งเรือปัจจุบัน' })).toBeInTheDocument();
  expect(panTo).toHaveBeenLastCalledWith({ lat: 13, lng: 100 });
  rerender(<MapView position={{ lat: 14, lng: 101 }} followPosition />);
  expect(panTo).toHaveBeenLastCalledWith({ lat: 14, lng: 101 });
  expect(markerPositions.at(-1)).toEqual({ lat: 14, lng: 101 });
  expect(createMap).toHaveBeenCalledTimes(1);
  rerender(<MapView position={null} followPosition />);
  expect(screen.queryByRole('img', { name: 'ตำแหน่งเรือปัจจุบัน' })).not.toBeInTheDocument();
  unmount();
});

test('updates separate route lines and endpoints, then cleans all overlays on unmount', async () => {
  const route = [{ lat: 13, lng: 100 }, { lat: 14, lng: 101 }];
  const { rerender, unmount } = render(<StrictMode><MapView referencePath={route} actualPath={route.slice(0, 1)} /></StrictMode>);
  expect(await screen.findByRole('img', { name: 'จุดสิ้นสุด' })).toBeInTheDocument();
  expect(lines).toHaveLength(2);
  expect(lines[0].options.strokeColor).not.toBe(lines[1].options.strokeColor);
  rerender(<StrictMode><MapView referencePath={route} actualPath={route} /></StrictMode>);
  expect(lines[1].setPath).toHaveBeenLastCalledWith(route);
  expect(createMap).toHaveBeenCalledTimes(1);
  expect(lines).toHaveLength(2);
  unmount();
  expect(lines.every(line => line.setMap.mock.calls.some(([map]) => map === null))).toBe(true);
  expect(screen.queryByRole('img', { name: 'จุดเริ่มต้น' })).not.toBeInTheDocument();
});

test('centres on the user without treating device coordinates as boat GPS', async () => {
  const center = { lat: 18.8, lng: 98.98 };
  const { unmount } = render(<MapView userPosition={center} viewCenter={center} />);
  expect(await screen.findByRole('img', { name: 'ตำแหน่งปัจจุบันของคุณ' })).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: 'ตำแหน่งเรือปัจจุบัน' })).not.toBeInTheDocument();
  expect(panTo).toHaveBeenLastCalledWith(center);
  expect(createMap).toHaveBeenCalledTimes(1);
  unmount();
  expect(screen.queryByRole('img', { name: 'ตำแหน่งปัจจุบันของคุณ' })).not.toBeInTheDocument();
});
