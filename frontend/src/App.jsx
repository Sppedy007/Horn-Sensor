import { BrowserRouter, Routes, Route, Link, useLocation, useSearchParams } from 'react-router-dom';
import Home from './components/Home';
import Register from './components/Register';
import Dashboard from './components/Dashboard';
import History from './components/History';
import 'leaflet/dist/leaflet.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import './index.css';

function Start(){
  const [params]=useSearchParams();
  const view=params.get('view');
  return ['pair','login'].includes(view)?<Register key={view} pair={view==='pair'}/>:<Home/>;
}
function Header(){
  const {pathname,search}=useLocation();
  return <header className="mast">
    <Link to="/" className="brand" aria-label="HornTrack home"><svg width="28" height="24" viewBox="0 0 28 24" aria-hidden="true"><path fill="currentColor" d="M0 19 9 4h5L5 19zm9 0 9-15h5l-9 15zm9 0 6-10h4l-6 10z"/></svg>HornTrack</Link>
    {pathname==='/' && <nav aria-label="Main navigation">{!search && <a href="#routes">Demo routes</a>}<Link to="/?view=login">Sign in</Link></nav>}
  </header>;
}
export default function App(){
  return <BrowserRouter><div className="shell"><Header/><main><Routes>
    <Route path="/" element={<Start/>}/><Route path="/dashboard/:arduinoId" element={<Dashboard/>}/><Route path="/history/:arduinoId" element={<History/>}/>
  </Routes></main></div></BrowserRouter>;
}
