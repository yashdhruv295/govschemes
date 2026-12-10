"use client";

// Free map using Leaflet + OpenStreetMap tiles (no API key needed).
// Loaded only in the browser (see dynamic import in help-centres page).

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";

export default function MapView({ centers, me }) {
  const start = me || (centers[0] ? { lat: centers[0].lat, lng: centers[0].lng } : { lat: 19.7515, lng: 75.7139 }); // Maharashtra
  return (
    <MapContainer center={[start.lat, start.lng]} zoom={me || centers.length ? 11 : 6} scrollWheelZoom={false} style={{ height: 340, width: "100%", borderRadius: 16 }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {me && (
        <CircleMarker center={[me.lat, me.lng]} radius={9} pathOptions={{ color: "#B42318", fillColor: "#B42318", fillOpacity: 0.9 }}>
          <Popup>You are here</Popup>
        </CircleMarker>
      )}
      {centers.map((c) => (
        <CircleMarker key={c.id} center={[c.lat, c.lng]} radius={8} pathOptions={{ color: "#1F3C88", fillColor: "#1F3C88", fillOpacity: 0.85 }}>
          <Popup>
            <strong>{c.name}</strong>
            <br />
            {c.address}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
