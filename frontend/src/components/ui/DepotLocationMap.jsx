import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const createDepotIcon = () =>
  L.divIcon({
    className: 'custom-depot-marker',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="width:32px;height:32px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#0284c7;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(2,132,199,0.45);display:flex;align-items:center;justify-content:center;">
        <div style="width:10px;height:10px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div>
      </div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const createUserIcon = () =>
  L.divIcon({
    className: 'custom-user-marker',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#10b981;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(16,185,129,0.25);transform:translate(-50%,-50%);"></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

export function DepotLocationMap({
  latitude,
  longitude,
  radiusMeters = 150,
  showRadius = true,
  editable = true,
  onChange,
  userLocation = null,
  height = '300px',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const userMarkerRef = useRef(null);
  const onChangeRef = useRef(onChange);

  onChangeRef.current = onChange;

  const lat = Number(latitude) || -6.2;
  const lng = Number(longitude) || 106.8166667;
  const radius = Math.max(10, Number(radiusMeters) || 150);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 17,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      icon: createDepotIcon(),
      draggable: editable,
    }).addTo(map);

    marker.bindPopup('<b>Titik Lokasi</b><br/>Geser marker jika kurang akurat');

    let circle = null;
    if (showRadius) {
      circle = L.circle([lat, lng], {
        radius,
        color: '#0284c7',
        weight: 2,
        fillColor: '#0ea5e9',
        fillOpacity: 0.16,
      }).addTo(map);
    }

    if (editable) {
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        if (onChangeRef.current) {
          onChangeRef.current({
            latitude: Number(pos.lat.toFixed(7)),
            longitude: Number(pos.lng.toFixed(7)),
          });
        }
      });

      map.on('click', (e) => {
        const { lat: clickLat, lng: clickLng } = e.latlng;
        if (onChangeRef.current) {
          onChangeRef.current({
            latitude: Number(clickLat.toFixed(7)),
            longitude: Number(clickLng.toFixed(7)),
          });
        }
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    // Ensure proper tile sizing when mounted inside tabs
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      userMarkerRef.current = null;
    };
  }, [editable]);

  // Sync depot coordinates & radius
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker) return;

    const targetLatLng = L.latLng(lat, lng);
    marker.setLatLng(targetLatLng);
    if (circle) {
      circle.setLatLng(targetLatLng);
      circle.setRadius(radius);
    }
    map.panTo(targetLatLng, { animate: true });
  }, [lat, lng, radius]);

  // Sync optional user GPS marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userLocation?.lat && userLocation?.lng) {
      const uLatLng = L.latLng(userLocation.lat, userLocation.lng);
      if (!userMarkerRef.current) {
        userMarkerRef.current = L.marker(uLatLng, { icon: createUserIcon() })
          .addTo(map)
          .bindPopup('Lokasi GPS Anda Saat Ini');
      } else {
        userMarkerRef.current.setLatLng(uLatLng);
      }
    } else if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
  }, [userLocation]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100">
      <div ref={containerRef} style={{ height, width: '100%', zIndex: 1 }} />
    </div>
  );
}
