"use client";

import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [0, -34],
});

export type MapLocation = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  imageUrl?: string;
};

function isValidLocation(loc: MapLocation) {
  return (
    typeof loc.lat === "number" &&
    typeof loc.lng === "number" &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng)
  );
}

function FitBounds({ locations }: { locations: MapLocation[] }) {
  const map = useMap();

  useEffect(() => {
    if (locations.length === 0) return;
    if (locations.length === 1) {
      map.setView([locations[0].lat, locations[0].lng], 8);
      return;
    }
    const bounds = L.latLngBounds(
      locations.map((loc) => [loc.lat, loc.lng] as [number, number]),
    );
    map.fitBounds(bounds, { padding: [30, 30] });
  }, [locations, map]);

  return null;
}

export function TripMap({ locations }: { locations: MapLocation[] }) {
  const valid = (locations ?? []).filter(isValidLocation);

  if (valid.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg bg-zinc-100 text-sm text-zinc-500 sm:h-56">
        No locations yet — ask the AI to explore destinations.
      </div>
    );
  }

  const center = valid[0];

  return (
    <div className="space-y-2">
      <div className="h-48 overflow-hidden rounded-lg border sm:h-56">
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={6}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds locations={valid} />
          {valid.map((loc) => (
            <Marker key={loc.id} position={[loc.lat, loc.lng]} icon={icon}>
              <Popup>{loc.name}</Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {valid.map((loc) => (
          <span
            key={loc.id}
            className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-700"
          >
            📍 {loc.name}
          </span>
        ))}
      </div>
    </div>
  );
}
