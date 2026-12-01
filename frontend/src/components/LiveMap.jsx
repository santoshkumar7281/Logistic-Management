import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

function createPinIcon(bgColor, glyph) {
  return L.divIcon({
    className: 'custom-logitrack-pin',
    html: `<div style="
      display:flex;align-items:center;justify-content:center;
      width:32px;height:32px;border-radius:9999px;
      background:${bgColor};color:#fff;font-weight:800;font-size:13px;
      border:3px solid #fff;box-shadow:0 4px 10px rgba(15,23,42,0.35);
    ">${glyph}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -14],
  });
}

const ICONS = {
  PICKUP: createPinIcon('#10B981', 'P'),
  CURRENT_GPS: createPinIcon('#059669', '📍'),
  DELIVERY: createPinIcon('#EF4444', 'D'),
  DRIVER: createPinIcon('#2563EB', '🚚'),
  STOP: createPinIcon('#0B192C', '•'),
};

function MapBoundsFitter({ boundsPoints, fitKey }) {
  const map = useMap();
  useEffect(() => {
    if (!boundsPoints || boundsPoints.length === 0) return;
    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
      return;
    }
    const bounds = L.latLngBounds(boundsPoints);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }, [map, fitKey]);
  return null;
}

function MapClickListener({ onMapClick }) {
  useMapEvents({
    click(e) {
      if (onMapClick && e?.latlng) {
        onMapClick({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    },
  });
  return null;
}

/**
 * Reusable interactive OpenStreetMap + Leaflet visualization supporting:
 * - Customer current GPS pickup & draggable destination confirmation
 * - Customer live driver tracking (Pickup + Driver + Destination + Route Polyline)
 * - Manager fleet monitoring & Driver route guidance
 */
export default function LiveMap({
  markers = [],
  polylines = [],
  heightClass = 'h-80',
  defaultCenter = [20.5937, 78.9629],
  defaultZoom = 5,
  onMapClick = null,
}) {
  const validMarkers = useMemo(
    () =>
      markers.filter(
        (m) =>
          m &&
          m.lat !== null &&
          m.lat !== undefined &&
          m.lat !== '' &&
          m.lng !== null &&
          m.lng !== undefined &&
          m.lng !== '' &&
          !Number.isNaN(Number(m.lat)) &&
          !Number.isNaN(Number(m.lng))
      ),
    [markers]
  );

  const boundsPoints = useMemo(() => {
    const pts = validMarkers.map((m) => [Number(m.lat), Number(m.lng)]);
    polylines.forEach((pl) => {
      (pl.positions || []).forEach((coord) => {
        if (Array.isArray(coord) && coord.length >= 2) {
          pts.push([Number(coord[0]), Number(coord[1])]);
        }
      });
    });
    return pts;
  }, [validMarkers, polylines]);

  const fitKey = useMemo(
    () =>
      validMarkers
        .map((m) => `${m.id}:${Number(m.lat).toFixed(4)},${Number(m.lng).toFixed(4)}`)
        .join('|'),
    [validMarkers]
  );

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
      <MapContainer center={defaultCenter} zoom={defaultZoom} className="h-full w-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapBoundsFitter boundsPoints={boundsPoints} fitKey={fitKey} />
        {onMapClick && <MapClickListener onMapClick={onMapClick} />}

        {polylines.map((line, i) => (
          <Polyline
            key={line.id || i}
            positions={line.positions}
            pathOptions={{
              color: line.color || '#2563EB',
              weight: line.weight || 4,
              dashArray: line.dashed ? '6 8' : undefined,
              opacity: 0.88,
            }}
          />
        ))}

        {validMarkers.map((m, idx) => (
          <Marker
            key={m.id || idx}
            position={[Number(m.lat), Number(m.lng)]}
            icon={ICONS[m.type] || ICONS.STOP}
            draggable={Boolean(m.draggable)}
            eventHandlers={
              m.draggable && typeof m.onDragEnd === 'function'
                ? {
                    dragend: (event) => {
                      const pos = event.target.getLatLng();
                      m.onDragEnd({
                        lat: Number(pos.lat.toFixed(6)),
                        lng: Number(pos.lng.toFixed(6)),
                      });
                    },
                  }
                : undefined
            }
          >
            <Popup>
              <div className="min-w-[170px] space-y-1 text-xs">
                <p className="font-bold text-slate-900">{m.title}</p>
                {m.subtitle && <p className="text-slate-600">{m.subtitle}</p>}
                {m.meta && <p className="font-semibold text-blue-700">{m.meta}</p>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
