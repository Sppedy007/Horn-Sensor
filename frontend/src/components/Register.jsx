import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { CarFront, Phone, Cpu, ArrowRight } from 'lucide-react';

const Register = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    numberPlate: '',
    phoneNumber: '',
    arduinoId: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await axios.post('http://localhost:3001/api/users/register', formData);
      navigate(`/dashboard/${formData.arduinoId}`);
    } catch (err) {
      if (err.response && err.response.data && err.response.data.error) {
        // If it's already registered, just let them log in essentially by going to dashboard
        if (err.response.data.error.includes('already registered')) {
          navigate(`/dashboard/${formData.arduinoId}`);
        } else {
          setError(err.response.data.error);
        }
      } else {
        setError('Failed to connect to the server.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
      <div className="glass-panel" style={{ padding: '2.5rem', width: '100%', maxWidth: '450px' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem', color: 'var(--primary-color)' }}>
            HornTrack
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>Link your vehicle's Arduino sensor</p>
        </div>

        {error && (
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger-color)', padding: '12px', borderRadius: '8px', marginBottom: '1rem', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <label className="label">
              <CarFront size={16} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '6px' }} />
              Car Number Plate
            </label>
            <input
              type="text"
              name="numberPlate"
              className="input-field"
              placeholder="e.g. MH12AB1234"
              value={formData.numberPlate}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label className="label">
              <Phone size={16} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '6px' }} />
              Phone Number
            </label>
            <input
              type="tel"
              name="phoneNumber"
              className="input-field"
              placeholder="e.g. 9876543210"
              value={formData.phoneNumber}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label className="label">
              <Cpu size={16} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '6px' }} />
              Arduino ID
            </label>
            <input
              type="text"
              name="arduinoId"
              className="input-field"
              placeholder="e.g. ARD-9988X"
              value={formData.arduinoId}
              onChange={handleChange}
              required
            />
          </div>

          <button type="submit" className="btn" style={{ marginTop: '1rem' }} disabled={loading}>
            {loading ? 'Connecting...' : 'Connect Sensor'}
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default Register;
