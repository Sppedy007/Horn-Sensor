import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Clock, MapPin, Activity, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';

const createCustomIcon = (color) => {
  return L.divIcon({
    className: 'custom-icon',
    html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white;"></div>`,
    iconSize: [12, 12], iconAnchor: [6, 6]
  });
};
const necessaryIcon = createCustomIcon('#10b981');
const unnecessaryIcon = createCustomIcon('#ef4444');

const History = () => {
  const { arduinoId } = useParams();
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrip, setSelectedTrip] = useState(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await axios.get(`http://localhost:3001/api/users/${arduinoId}/history`);
        setTrips(response.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [arduinoId]);

  const fetchTripDetails = async (tripId) => {
    try {
      const response = await axios.get(`http://localhost:3001/api/trips/${tripId}`);
      setSelectedTrip(response.data);
    } catch (err) {
      console.error(err);
    }
  };

  const getTrafficColor = (level) => {
    if (level === 'high') return '#ef4444'; 
    if (level === 'medium') return '#f97316'; 
    return '#3b82f6'; 
  };

  if (loading) {
    return <div style={{ color: 'var(--primary-color)', textAlign: 'center', padding: '4rem' }}>Loading History...</div>;
  }

  return (
    <div className="animate-fade-in" style={{ padding: '1rem 0' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
        <button className="btn" onClick={() => navigate(`/dashboard/${arduinoId}`)} style={{ background: 'rgba(255,255,255,0.1)' }}>
          <ArrowLeft size={16} /> Back to Dashboard
        </button>
        <h1 style={{ fontSize: '2rem', margin: 0 }}>Journey History</h1>
      </header>

      <div style={{ display: 'flex', gap: '2rem', flexDirection: 'column' }}>
        
        {/* List of Trips */}
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h2 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={20} color="var(--primary-color)" /> Past Journeys
          </h2>
          {trips.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No completed journeys found. End a journey on your dashboard to see it here.</p>
          ) : (
            <div style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '1rem' }}>
              {trips.map(trip => (
                <div 
                  key={trip.id} 
                  onClick={() => fetchTripDetails(trip.id)}
                  style={{ 
                    minWidth: '250px', background: 'rgba(15, 23, 42, 0.6)', padding: '1rem', borderRadius: '8px', cursor: 'pointer',
                    border: selectedTrip?.id === trip.id ? '1px solid var(--primary-color)' : '1px solid var(--surface-border)'
                  }}
                >
                  <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                    {new Date(trip.start_time).toLocaleDateString()} at {new Date(trip.start_time).toLocaleTimeString()}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span>Total Horns:</span> <strong>{trip.total_horns}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Unnecessary:</span> <strong style={{ color: 'var(--danger-color)' }}>{trip.unnecessary_horns}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Selected Trip Details */}
        {selectedTrip && (
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 style={{ marginBottom: '1rem' }}>Journey Details</h2>
            <div style={{ height: '400px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--surface-border)' }}>
              <MapContainer 
                center={selectedTrip.path.length > 0 ? [selectedTrip.path[0].lat, selectedTrip.path[0].lng] : [18.52, 73.85]} 
                zoom={15} 
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                  attribution='&copy; <a href="https://carto.com/">CARTO</a>'
                />
                
                {/* Reconstruct colored path */}
                {(() => {
                  const segments = [];
                  const path = selectedTrip.path;
                  if (path.length > 0) {
                    let currentSegment = [ [path[0].lat, path[0].lng] ];
                    let currentTraffic = path[0].traffic_level;
                    for (let i = 1; i < path.length; i++) {
                      const pt = path[i];
                      if (pt.traffic_level !== currentTraffic) {
                        currentSegment.push([pt.lat, pt.lng]);
                        segments.push({ positions: currentSegment, traffic: currentTraffic });
                        currentSegment = [ [pt.lat, pt.lng] ];
                        currentTraffic = pt.traffic_level;
                      } else {
                        currentSegment.push([pt.lat, pt.lng]);
                      }
                    }
                    segments.push({ positions: currentSegment, traffic: currentTraffic });
                  }
                  
                  return segments.map((seg, idx) => (
                    <Polyline key={idx} positions={seg.positions} color={getTrafficColor(seg.traffic)} weight={5} opacity={0.8} />
                  ));
                })()}

                {/* Horn Events */}
                {selectedTrip.hornEvents.map((event) => (
                  <Marker key={event.id} position={[event.lat, event.lng]} icon={event.is_unnecessary ? unnecessaryIcon : necessaryIcon}>
                    <Popup>
                      <div style={{ color: '#333' }}>
                        <strong style={{ color: event.is_unnecessary ? '#ef4444' : '#10b981' }}>{event.is_unnecessary ? 'Unnecessary Horn' : 'Necessary Horn'}</strong><br/>
                        Reason: {event.reason}<br/>
                        Time: {new Date(event.timestamp).toLocaleTimeString()}
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default History;
