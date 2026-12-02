import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { GpsPosition } from '../types/gps'

interface FleetMapProps {
  positions: GpsPosition[]
  height?: number
  selectedBusId?: number | null
}

// Musanze town centre — the default view before any position is reported.
const DEFAULT_CENTER: [number, number] = [-1.499, 29.634]

/**
 * Shared Leaflet map for the admin live map and the guardian bus map.
 * Circle markers are used instead of image markers so no bundled assets are needed.
 */
export function FleetMap({ positions, height = 340, selectedBusId = null }: FleetMapProps) {
  const center: [number, number] =
    positions.length > 0 ? [positions[0].latitude, positions[0].longitude] : DEFAULT_CENTER
  const selected = selectedBusId !== null

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200" style={{ height }}>
      <MapContainer
        center={center}
        zoom={13}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {positions.map((position) => {
          const isSelected = selected && position.bus_id === selectedBusId
          return (
            <CircleMarker
              key={position.id}
              center={[position.latitude, position.longitude]}
              radius={isSelected ? 12 : 9}
              pathOptions={{
                color: isSelected ? '#0d9488' : '#102a43',
                fillColor: isSelected ? '#0d9488' : '#102a43',
                fillOpacity: 0.85,
                weight: isSelected ? 3 : 2,
              }}
            >
              <Popup>
                <span className="font-semibold">{position.bus.registration_number}</span>
                <br />
                {position.trip ? position.trip.route_name : 'No trip linked'}
                <br />
                {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
                <br />
                {position.source.toUpperCase()} · {position.recorded_at}
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </div>
  )
}
