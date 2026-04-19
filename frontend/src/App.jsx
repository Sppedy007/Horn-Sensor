import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Register from './components/Register';
import Dashboard from './components/Dashboard';
import History from './components/History';
import './index.css';

function App() {
  return (
    <Router>
      <div className="app-container">
        <Routes>
          <Route path="/" element={<Register />} />
          <Route path="/dashboard/:arduinoId" element={<Dashboard />} />
          <Route path="/history/:arduinoId" element={<History />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
