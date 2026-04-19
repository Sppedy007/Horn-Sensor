import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Activity, AlertTriangle, CheckCircle2, Car, LogOut, MapPin, Navigation, Map as MapIcon, List, Clock, Flag } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';

// Fix for default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const createCustomIcon = (color) => {
  return L.divIcon({
    className: 'custom-icon',
    html: `<div style="background-color: ${color}; width: 16px; height: 16px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.5);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8]
  });
};

const necessaryIcon = createCustomIcon('#10b981');
const unnecessaryIcon = createCustomIcon('#ef4444');

const Dashboard = () => {
  const { arduinoId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('map');

  const fetchData = async () => {
    try {
      const response = await axios.get(`http://localhost:3001/api/users/${arduinoId}/dashboard`);
      setData(response.data);
    } catch (err) {
      console.error(err);
      if (err.response && err.response.status === 404) navigate('/');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000); // Poll every 2 seconds
    return () => clearInterval(interval);
  }, [arduinoId]);

  const endJourney = async () => {
    try {
      await axios.post('http://localhost:3001/api/trips/end', { arduinoId });
      fetchData(); // Refresh to empty state
    } catch (err) {
      console.error('Failed to end journey', err);
    }
  };

  if (loading && !data) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <div style={{ color: 'var(--primary-color)', fontSize: '1.5rem' }}>Loading Dashboard...</div>
      </div>
    );
  }

  if (!data) return null;

  const { user, activeTrip } = data;
  
  if (!activeTrip) {
    return (
      <div className="animate-fade-in" style={{ padding: '1rem 0' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h1 style={{ fontSize: '2rem', marginBottom: '0.2rem' }}>Driver Dashboard</h1>
            <p style={{ color: 'var(--text-muted)' }}><Car size={16} /> {user.numberPlate}</p>
          </div>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <button className="btn" onClick={() => navigate(`/history/${arduinoId}`)} style={{ background: 'rgba(255,255,255,0.1)' }}>
              <Clock size={16} /> History
            </button>
            <button className="btn" onClick={() => navigate('/')} style={{ background: 'transparent', border: '1px solid var(--surface-border)', color: 'var(--text-main)' }}>
              <LogOut size={16} /> Disconnect
            </button>
          </div>
        </header>
        <div className="glass-panel" style={{ padding: '4rem 2rem', textAlign: 'center' }}>
          <h2 style={{ marginBottom: '1rem' }}>No Active Journey</h2>
          <p style={{ color: 'var(--text-muted)' }}>Start driving to automatically record a new trip.</p>
        </div>
      </div>
    );
  }

  const { total_horns, unnecessary_horns, path, recentEvents } = activeTrip;
  const necessaryHorns = total_horns - unnecessary_horns;

  // Build colored polylines based on traffic_level
  const segments = [];
  if (path && path.length > 0) {
    let currentSegment = [ [path[0].lat, path[0].lng] ];
    let currentTraffic = path[0].traffic_level;

    for (let i = 1; i < path.length; i++) {
      const pt = path[i];
      if (pt.traffic_level !== currentTraffic) {
        // End current segment, start new one (overlapping the connection point to avoid gaps)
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

  const getTrafficColor = (level) => {
    if (level === 'high') return '#ef4444'; // Red
    if (level === 'medium') return '#f97316'; // Orange
    return '#3b82f6'; // Blue
  };

  const mapCenter = path.length > 0 ? [path[path.length - 1].lat, path[path.length - 1].lng] : [18.5204, 73.8567];

  return (
    <div className="animate-fade-in" style={{ padding: '1rem 0' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ fontSize: '2rem', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ width: '12px', height: '12px', background: 'var(--success-color)', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 10px var(--success-color)' }}></span>
            Active Journey
          </h1>
          <p style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Car size={16} /> {user.numberPlate} <span style={{ opacity: 0.5 }}>|</span> Sensor: {arduinoId}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button className="btn" onClick={() => navigate(`/history/${arduinoId}`)} style={{ background: 'rgba(255,255,255,0.1)' }}>
            <Clock size={16} /> History
          </button>
          <button className="btn" onClick={endJourney} style={{ background: 'var(--danger-color)' }}>
            <Flag size={16} /> End Journey
          </button>
        </div>
      </header>

      {/* Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.2)', padding: '1rem', borderRadius: '50%', color: 'var(--primary-color)' }}>
            <Activity size={32} />
          </div>
          <div>
            <p className="label" style={{ marginBottom: '4px' }}>Total Horns</p>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '700' }}>{total_horns}</h2>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(239, 68, 68, 0.2)', padding: '1rem', borderRadius: '50%', color: 'var(--danger-color)' }}>
            <AlertTriangle size={32} />
          </div>
          <div>
            <p className="label" style={{ marginBottom: '4px' }}>Unnecessary Horns</p>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '700', color: 'var(--danger-color)' }}>{unnecessary_horns}</h2>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(16, 185, 129, 0.2)', padding: '1rem', borderRadius: '50%', color: 'var(--success-color)' }}>
            <CheckCircle2 size={32} />
          </div>
          <div>
            <p className="label" style={{ marginBottom: '4px' }}>Necessary Horns</p>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '700', color: 'var(--success-color)' }}>{necessaryHorns}</h2>
          </div>
        </div>
      </div>

      {/* Map & List Area */}
      <div className="glass-panel" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Navigation size={20} color="var(--primary-color)"/> Journey Route & Horns
          </h3>
          
          <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', overflow: 'hidden' }}>
            <button onClick={() => setViewMode('map')} style={{ padding: '8px 16px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', background: viewMode === 'map' ? 'var(--primary-color)' : 'transparent', color: viewMode === 'map' ? 'white' : 'var(--text-muted)' }}>
              <MapIcon size={16} /> Map
            </button>
            <button onClick={() => setViewMode('list')} style={{ padding: '8px 16px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', background: viewMode === 'list' ? 'var(--primary-color)' : 'transparent', color: viewMode === 'list' ? 'white' : 'var(--text-muted)' }}>
              <List size={16} /> List
            </button>
          </div>
        </div>
        
        {viewMode === 'map' ? (
          <div style={{ height: '400px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--surface-border)', position: 'relative' }}>
            
            {/* Traffic Legend Overlay */}
            <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 1000, background: 'rgba(15,23,42,0.8)', padding: '10px', borderRadius: '8px', backdropFilter: 'blur(4px)', border: '1px solid var(--surface-border)' }}>
              <div style={{ fontSize: '0.8rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Traffic Legend</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}><span style={{width:'12px', height:'3px', background:'#ef4444'}}></span> High</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', margin: '4px 0' }}><span style={{width:'12px', height:'3px', background:'#f97316'}}></span> Medium</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}><span style={{width:'12px', height:'3px', background:'#3b82f6'}}></span> Clear</div>
            </div>

            <MapContainer center={mapCenter} zoom={16} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution='&copy; <a href="https://carto.com/">CARTO</a>'
              />
              
              {/* Draw colored paths */}
              {segments.map((seg, idx) => (
                <Polyline 
                  key={idx} 
                  positions={seg.positions} 
                  color={getTrafficColor(seg.traffic)} 
                  weight={5} 
                  opacity={0.8} 
                />
              ))}

              {/* Draw horn markers */}
              {recentEvents.map((event) => (
                <Marker 
                  key={event.id} 
                  position={[event.lat, event.lng]}
                  icon={event.is_unnecessary ? unnecessaryIcon : necessaryIcon}
                >
                  <Popup>
                    <div style={{ color: '#333' }}>
                      <strong style={{ color: event.is_unnecessary ? '#ef4444' : '#10b981' }}>
                        {event.is_unnecessary ? 'Unnecessary Horn' : 'Necessary Horn'}
                      </strong>
                      <br />
                      Reason: {event.reason}<br />
                      Time: {new Date(event.timestamp).toLocaleTimeString()}
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Draw current vehicle location as a blue circle marker if path exists */}
              {path.length > 0 && (
                <Marker 
                  position={[path[path.length - 1].lat, path[path.length - 1].lng]}
                  icon={L.divIcon({
                    className: 'custom-icon',
                    html: `<div style="background-color: #3b82f6; width: 14px; height: 14px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(59,130,246,0.8);"></div>`,
                    iconSize: [14, 14], iconAnchor: [7, 7]
                  })}
                />
              )}
            </MapContainer>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {recentEvents.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No horns pressed yet in this journey.</p>
            ) : (
              recentEvents.map((event) => (
                <div key={event.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '8px', borderLeft: `4px solid ${event.is_unnecessary ? 'var(--danger-color)' : 'var(--success-color)'}` }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: '600', color: event.is_unnecessary ? 'var(--danger-color)' : 'var(--success-color)' }}>
                        {event.is_unnecessary ? 'Unnecessary Horn' : 'Necessary Horn'}
                      </span>
                      <span style={{ fontSize: '0.8rem', background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px' }}>{event.reason}</span>
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}><MapPin size={14} /> {event.lat.toFixed(4)}, {event.lng.toFixed(4)}</div>
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{new Date(event.timestamp).toLocaleTimeString()}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
