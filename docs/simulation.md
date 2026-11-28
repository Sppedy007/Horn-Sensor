# Driving simulation

## Route selection

Each preset chooses a bundled road corridor and two positions along it. The simulator follows every intermediate vertex, so changing the length preserves the bends. A replay draws again. Custom GeoJSON drives follow the supplied LineString, in longitude–latitude order. Supply a road-routed track for a driving demo.

From the repository root, select a default route with `npm run demo -- tokyo` or pass an absolute path with `npm run demo -- "/path/to/route.geojson"`. Use the temporary login printed by the demo server to drive that default. Selecting a city card starts that city instead.

## Traffic lights
Choose a city on the homepage to start a drive. The live monitor shows speed, the upcoming signal, its colour and distance. The vehicle brakes to a stop roughly three metres before a red light, holds its GPS position, then accelerates when green. Amber decisions depend on braking distance. Turning speeds also vary.

**Locations.** The simulator uses bundled OpenStreetMap signal snapshots where available. For other routes it requests nearby traffic-signal nodes from Overpass in short route sections, accepting positions within 12 metres of the route and grouping nearby heads. This proximity match is approximate at complex junctions. If a section has no usable signal, it places a generated one along the road. An offline lookup falls back to the same behaviour. Custom route lookups send that simulation corridor to Overpass. The tracker does not send a real vehicle's GPS stream to this lookup.

**Signal colours.** One of the Hamburg corridors includes an official vehicle-lane connection and its Hamburg primary-signal stream. Custom routes in Hamburg also try to match nearby primary vehicle signals by direction of travel through the junction. The simulator accepts supported observations less than ten seconds old. Unavailable, stale, ambiguous or unsupported readings use an independent clock for each simulated light. Each junction starts at a random point in its schedule and draws fresh durations on every cycle (16–40 seconds red, 18–45 seconds green, three seconds amber). The clock advances with simulation time, including while stopped. A light can still change just before the car arrives by chance. The monitor labels both the position source and the phase source. Simulated phases describe demo behaviour only. Other regions currently use simulated phases. Real sensor telemetry remains independent of the driving model.

Hamburg publishes the lane-specific observations. [Signal data service](https://tld.iot.hamburg.de/v1.1/) · [Usage guide](https://www.daten-hamburg.de/tlf_public/TLD_UsageGuide_V1.2.pdf) · [Bundled route attribution](../routes/ATTRIBUTION.txt)

## How horn patterns vary

Each simulated driver draws a new activity level. Random horn bouts can be singles, doubles or triples. Their probability changes on open road, near a signal, during a long wait and just after traffic starts moving. The model never requires a horn at a particular waypoint. Distance and stops affect the final count. Custom tracks starting within about 35 km of a preset use its profile. Other locations use a neutral profile.

These are **single-vehicle demo settings**. The cited field studies count traffic across many drivers, so their results provide context for the relative frequencies. The rate below is the baseline for starting a bout before applying traffic, driver variation, or the pause after a bout.

| Area | Baseline bouts/min | Chance a bout has extra taps | Basis |
| --- | ---: | ---: | --- |
| Mumbai | 9.0 | 55% | Field observations on six Mumbai roads link horn activity and congestion. |
| Nairobi | 5.6 | 40% | City Assembly proceedings describe frequent disruptive hooting in the CBD. The numeric rate is an estimate. |
| Bogotá | 4.2 | 35% | The city identifies horns among vehicle noise sources. The rate is a scenario estimate. |
| Tokyo | 3.3 | 34% | Historical cross-city counts and Japanese surveys on how drivers signal. |
| London | 2.8 | 24% | Historical intersection counts, used only as a relative cue. |
| Hamburg | 2.4 | 22% | Illustrative lower-activity profile. A comparable local count was unavailable. |
| Sydney | 2.2 | 20% | Historical intersection counts, used only as a relative cue. |
| Other areas | 3.0 | 28% | Neutral fallback. |

### Research sources


- [RoadSoundSense, Mumbai field measurements](https://www.cse.iitb.ac.in/~riju/secon_11.pdf)
- [Takada et al., vehicle horn use in urban Japan](https://doi.org/10.1250/ast.35.309)
- [R. Murray Schafer, A Sound Education, exercise 7](https://www.sfu.ca/media-lab/DCM/lc2018/Schafer_R_Murray_A_Sound_Education_100_Exercises_in_Listening_and_Soundmaking.pdf). The counts for London, Tokyo and Sydney date to 1974–75.
- [Nairobi City County Assembly proceedings, 21 April 2026](https://nairobiassembly.go.ke/ncca/wp-content/uploads/hansard/2026/21st-April-2026.pdf)
- [Bogotá environmental authority, vehicle noise sources](https://www.ambientebogota.gov.co/es/ruido)
