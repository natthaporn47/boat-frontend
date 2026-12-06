import React, { useEffect, useRef, useState } from "react";
import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import "./MapView.css";

const apiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY?.trim();
const emptyPath = [];

function createLabel(OverlayView, position, text, label, variant) {
  class MapLabel extends OverlayView {
    onAdd() {
      this.element = document.createElement('div');
      this.element.className = `boat-position-marker ${variant}`;
      this.element.setAttribute('role', 'img');
      this.element.setAttribute('aria-label', label);
      this.element.textContent = text;
      this.getPanes().markerLayer.appendChild(this.element);
    }
    draw() {
      if (!this.element) return;
      const point = this.getProjection()?.fromLatLngToDivPixel(this.position);
      if (!point) return;
      this.element.style.left = `${point.x}px`;
      this.element.style.top = `${point.y}px`;
    }
    onRemove() { this.element?.remove(); }
  }
  const marker = new MapLabel();
  marker.position = position;
  return marker;
}

// Configure the shared loader once, including when React StrictMode remounts.
if (apiKey) {
  setOptions({ key: apiKey, v: "weekly", language: "th", region: "TH" });
}

function MapView({ position = null, followPosition = false, referencePath = emptyPath, actualPath = emptyPath, initialZoom = 15, userPosition = null, viewCenter = null }) {
  const mapRef = useRef(null);
  const zoomRef = useRef(initialZoom);
  const [mapInstance, setMapInstance] = useState(null);
  const overlayType = useRef(null);
  const boatMarker = useRef(null);
  const userMarker = useRef(null);
  const polylineType = useRef(null);
  const routeLines = useRef({});
  const routeMarkers = useRef({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const container = mapRef.current;
    let cancelled = false;
    let map;

    async function initMap() {
      try {
        if (!apiKey) throw new Error("Missing map configuration");
        const { Map, OverlayView, Polyline } = await importLibrary("maps");
        if (cancelled) return;

        map = new Map(container, {
          // Default viewing location until real GPS data is connected.
          center: { lat: 13.736421, lng: 100.537812 },
          zoom: zoomRef.current,
          mapTypeControl: true,
          streetViewControl: false,
          fullscreenControl: true,
        });
        overlayType.current = OverlayView;
        polylineType.current = Polyline;
        setMapInstance(map);
        setLoading(false);
      } catch {
        if (cancelled) return;
        setError("ไม่สามารถโหลดแผนที่ได้ กรุณาตรวจสอบการเชื่อมต่อหรือการตั้งค่า Google Maps");
        setLoading(false);
      }
    }

    initMap();

    return () => {
      cancelled = true;
      boatMarker.current?.setMap(null);
      boatMarker.current = null;
      userMarker.current?.setMap(null);
      userMarker.current = null;
      Object.values(routeLines.current).forEach(line => line.setMap(null));
      Object.values(routeMarkers.current).forEach(marker => marker.setMap(null));
      routeLines.current = {};
      routeMarkers.current = {};
      map?.unbindAll();
      container.replaceChildren();
    };
  }, []);

  useEffect(() => {
    if (mapInstance && Number.isFinite(viewCenter?.lat) && Number.isFinite(viewCenter?.lng)) {
      mapInstance.panTo({ lat: viewCenter.lat, lng: viewCenter.lng });
    }
  }, [mapInstance, viewCenter]);

  useEffect(() => {
    if (!mapInstance || !overlayType.current) return;
    if (!Number.isFinite(userPosition?.lat) || !Number.isFinite(userPosition?.lng)) {
      userMarker.current?.setMap(null); userMarker.current = null; return;
    }
    if (!userMarker.current) {
      userMarker.current = createLabel(overlayType.current, userPosition, 'คุณ', 'ตำแหน่งปัจจุบันของคุณ', 'user-position-marker');
      userMarker.current.setMap(mapInstance);
    }
    userMarker.current.position = { lat: userPosition.lat, lng: userPosition.lng };
    userMarker.current.draw();
  }, [mapInstance, userPosition]);

  const lat = position?.lat;
  const lng = position?.lng;
  useEffect(() => {
    if (!mapInstance) return;
    const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    if (!valid) {
      boatMarker.current?.setMap(null);
      boatMarker.current = null;
      return;
    }
    if (!boatMarker.current && overlayType.current) {
      class BoatMarker extends overlayType.current {
        onAdd() {
          this.element = document.createElement("div");
          this.element.className = "boat-position-marker";
          this.element.setAttribute("role", "img");
          this.element.setAttribute("aria-label", "ตำแหน่งเรือปัจจุบัน");
          this.element.textContent = "เรือ";
          this.getPanes().markerLayer.appendChild(this.element);
        }
        draw() {
          if (!this.element || !this.position) return;
          const point = this.getProjection()?.fromLatLngToDivPixel(this.position);
          if (!point) return;
          this.element.style.left = `${point.x}px`;
          this.element.style.top = `${point.y}px`;
        }
        onRemove() { this.element?.remove(); }
      }
      boatMarker.current = new BoatMarker();
      boatMarker.current.position = { lat, lng };
      boatMarker.current.setMap(mapInstance);
    }
    if (boatMarker.current) {
      boatMarker.current.position = { lat, lng };
      boatMarker.current.draw();
    }
    if (followPosition) mapInstance.panTo({ lat, lng });
  }, [mapInstance, lat, lng, followPosition]);

  useEffect(() => {
    if (!mapInstance || !polylineType.current || !overlayType.current) return;
    for (const [key, points, color, width] of [
      ['reference', referencePath, '#2563eb', 6], ['actual', actualPath, '#14945a', 3],
    ]) {
      if (!routeLines.current[key]) routeLines.current[key] = new polylineType.current({ map: mapInstance, strokeColor: color, strokeWeight: width, strokeOpacity: .9, clickable: false });
      routeLines.current[key].setPath(points.map(({ lat, lng }) => ({ lat, lng })));
    }
    const path = referencePath.length ? referencePath : actualPath;
    for (const [key, point, text, label] of [
      ['start', path[0], 'เริ่ม', 'จุดเริ่มต้น'], ['end', path.length > 1 ? path[path.length - 1] : null, 'จบ', 'จุดสิ้นสุด'],
    ]) {
      if (!point) { routeMarkers.current[key]?.setMap(null); delete routeMarkers.current[key]; continue; }
      if (!routeMarkers.current[key]) {
        routeMarkers.current[key] = createLabel(overlayType.current, point, text, label, `route-marker-${key}`);
        routeMarkers.current[key].setMap(mapInstance);
      }
      routeMarkers.current[key].position = { lat: point.lat, lng: point.lng };
      routeMarkers.current[key].draw();
    }
  }, [mapInstance, referencePath, actualPath]);

  return (
    <div className="map-view">
      <div className="map-view-canvas" ref={mapRef} aria-label="แผนที่การทำงาน" aria-busy={loading} />
      {(loading || error) && <p className="map-view-message" role={error ? "alert" : "status"}>{error || "กำลังโหลดแผนที่…"}</p>}
    </div>
  );
}

export default MapView;
