# HornTrack

HornTrack maps a vehicle’s GPS fixes and horn presses as they arrive. Follow a drive live, see where several presses happened close together, then open the completed trip to inspect each event on the map. You can try it with a simulated vehicle or pair a sensor that sends GPS and horn data.

## Try a drive

Use **Node.js 24** with npm. From the project root, run these commands in PowerShell, Terminal, or a shell:

```sh
npm run setup
npm run demo
```

Open [localhost:3001](http://localhost:3001), choose a city, and select **Sign in as demo driver**. The first drive starts after sign-in. The demo builds the frontend automatically. Run setup again after a dependency lockfile changes.

Choose **Mumbai, London, Tokyo, Hamburg, Nairobi, Sydney, or Bogotá**. Each drive draws a route length, turns and a horn pattern for the area. Drag the map to explore, then select **Follow vehicle** to recenter. Choose **End trip** and open **History** to see the full route and every press. Switching cities also saves the current drive. The local demo’s history lasts until its server stops.

## Reading the map

| On screen | What it means |
| --- | --- |
| Horn marker | A recorded press at its reported location. The live log shows the latest ten. The archive includes every press. |
| Repeat flag | The third and each later press in a rolling five-second window receives a flag. |
| Traffic light | Demo vehicles brake at red and wait for green. Signal locations and colours have separate source labels. A supported Hamburg signal can use a fresh observation. Simulated lights follow independent clocks. |
| Traffic estimate | The local demo uses synthetic traffic. Persistent installations default to unknown and can opt into estimates from OSRM. |

Regional horn rates are simulator settings. The model varies individual presses, bursts and quiet stretches with the driver and the situation. See the city parameters, research and custom route instructions in [Driving simulation](docs/simulation.md).

## Pair a sensor

Use persistent mode to keep trips across restarts. Stop the local demo first so the API can use port 3001. After running setup, open two terminals at the project root.

**Terminal 1** provisions a sensor and starts the API. Run the provisioning command once for each new sensor ID.

```sh
npm run provision --prefix backend -- ARD-9988X
npm start --prefix backend
```

**Terminal 2** starts the web interface.

```sh
npm run dev --prefix frontend
```

Open [localhost:5173](http://localhost:5173), choose **Pair your sensor**, and enter the sensor ID and one-time pairing code. Keep the device key on the sender. The API stores trips in SQLite. Demo drives launched from a paired account use a separate simulated vehicle and history.

### Send a location or horn press

Send JSON to `POST /api/location` for a GPS fix or `POST /api/horns` for a horn press. Include the provisioned device key in the `X-Device-Key` header and set `Content-Type: application/json`. Generate a unique event ID for each reading and reuse it if you retry that reading.

```json
{"arduinoId":"ARD-9988X","eventId":"fix-001","lat":18.935,"lng":72.832}
```

To test a paired sensor without hardware, set the device key in a third terminal and run the sender from the project root. For the example ID above, in PowerShell:

```powershell
$env:DEVICE_KEY = 'your-provisioned-device-key'
node arduino_simulator.js mumbai
```

In bash or zsh:

```sh
DEVICE_KEY='your-provisioned-device-key' node arduino_simulator.js mumbai
```

Set `ARDUINO_ID` if you provisioned a different ID. Stop the sender before ending a trip. The next reading starts a new one.

## Development

| Command from the project root | Purpose |
| --- | --- |
| `npm run setup` | Install both apps from their lockfiles. |
| `npm test` | Run the API, simulator and frontend utility tests. |
| `npm run lint` | Check frontend code with ESLint. |
| `npm run build` | Build the web app into `frontend/dist/`. |
| `npm run check` | Run tests, lint and the production build, as in GitHub Actions. |

The React, Vite and Leaflet interface lives in [frontend](frontend/). The Express API, Socket.IO updates, SQLite storage and tests live in [backend](backend/). The root simulator modules use the bundled [route and signal data](routes/).

Local configuration is optional. Copy the relevant example to a sibling `.env` to change ports, API origins, the database path or the traffic provider. Both packages load settings from their own directory when started with the commands above. Map tiles and live signal lookups need internet access. Bundled route geometry and simulated phases work offline after setup. [Backend settings](backend/.env.example) · [Frontend settings](frontend/.env.example)

For an existing sensor installation, back up its SQLite database before upgrading. Startup migrations preserve trip history and recalculate repeat flags for legacy readings. Older unpaired installations require provisioning and one secure pairing.

## Credits

Bundled road geometry and signal positions use OpenStreetMap data. Hamburg also provides lane geometry and signal observations. The interface uses DM Sans and Barlow Semi Condensed. [Map and route attribution](routes/ATTRIBUTION.txt) · [Font licenses](frontend/public/licenses/)
