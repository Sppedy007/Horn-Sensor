import { Link } from 'react-router-dom';
import RouteAtlas from './RouteAtlas';
export default function Home(){
  return <>
    <section className="drive-hero">
      <div className="hero-photo" aria-hidden="true"/>
      <div className="hero-copy"><h1>See where<br/>you honk.</h1>
        <p>Track a drive as it happens. See each horn press on the map, then review the route in your trip history.</p>
        <Link className="action-link" to="/?view=pair">Pair your sensor <span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <section className="feature-boxes" aria-label="What HornTrack does">
      <article>
        <h2>Follow your drive</h2>
        <p>The map follows your vehicle as GPS updates arrive. Drag to explore a side street, then tap Follow vehicle to return.</p>
      </article>
      <article>
        <h2>Spot repeat honks</h2>
        <p>Three presses within five seconds trigger a repeat flag. The event log shows when it happened and the traffic estimate at the time.</p>
      </article>
      <article>
        <h2>Revisit a trip</h2>
        <p>Open a completed drive to see its route and horn markers. Select a marker to check the time and whether the press was flagged.</p>
      </article>
    </section>
    <RouteAtlas/>
  </>;
}
