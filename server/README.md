# Amplified IoT meter data service

Connects the MDMS to the ChirpStack v4 network server at
`https://teemane.leeroysystems.co.bw`, decodes meter uplinks and shows them on a
live meter dashboard.

```
water meter ──LoRa──▶ Milesight UG67 ──Semtech UDP :1700──▶ ChirpStack v4 (teemane)
                                                              │  device-profile codec
                                                              ▼  (codec per device profile)
                       dashboard ◀── SSE ── this service ◀── HTTP integration POST
                                         (SQLite: uplinks,     /integrations/chirpstack?event=up
                                          readings, alarms)    (or MQTT, optional)
```

* **Provisioning CLI** (`npm run cs -- …`): creates the ChirpStack application,
  one device profile per meter model with its own payload codec, and the HTTP integration;
  registers the UG67 gateway and imports meters (DevEUI, AppEUI/JoinEUI, AppKey)
  from a CSV.
* **Ingest**: ChirpStack POSTs every device event (`up`, `join`, `status`, …) to
  `/integrations/chirpstack`. Uplinks are de-duplicated, decoded, and turned into
  readings, alarms and meter state. MQTT ingest is available as an alternative.
* **Sync**: every 60 s the service mirrors gateways (online/offline) and registered
  meters from the ChirpStack API, so meters appear before their first uplink.
* **Dashboard** at `/`: KPIs, LoRaWAN port traffic, meters table with
  online / offline / never-seen / low-battery filters, gateway status, live uplink
  log and a meter drawer with the register chart, decoded fields and alarms.

The ChirpStack API is called over **gRPC-web** on port 443, the same port as the
ChirpStack web UI, so no extra port has to be opened for the API.

## Run it

Needs Node.js 22.13 or later. There is no database server: data goes to `data/mdms.sqlite`.

```bash
cd server
npm install
cp .env.example .env    # then fill CHIRPSTACK_API_TOKEN, INTEGRATION_TOKEN, PUBLIC_URL
npm run build && npm start
```

`npm run dev` runs from source with reload, and `npm test` runs the test suite.

## 1. Set up ChirpStack (one time)

```bash
npm run cs -- setup
```

This creates the **Amplified IoT Water Meters** application and one device profile
per meter model (Class A, OTAA, EU868, each with its own JS codec), and points the
application's HTTP integration at `PUBLIC_URL/integrations/chirpstack` with the
`X-Integration-Token` header. Re-running it is safe: it updates what exists.

**Without a public URL:** the service also pulls each registered meter's events
straight from the ChirpStack API (`CHIRPSTACK_PULL_EVENTS=true`, the default when
`CHIRPSTACK_API_TOKEN` is set). ChirpStack replays the meter's recent events, then
streams new ones live; replays are stored once. This suits tens of meters; for
large fleets use the HTTP integration or MQTT. Exported events (a JSON array or
JSON lines, as ChirpStack's event log or the HTTP integration produces) can be
loaded with `npm run cs -- events:import <file.json>`.

`PUBLIC_URL` must be reachable **from the ChirpStack server** over HTTPS. If this
service runs on the same host or LAN as ChirpStack, a private URL works. If it can't
be reached, set `MQTT_URL` to ChirpStack's MQTT broker instead.

Check the result at any time with:

```bash
npm run cs -- status
```

## 2. Add the Milesight UG67 gateway

On the UG67 web UI (default `https://192.168.23.150`, user `admin`):

1. **Packet Forwarder → General**: copy the **Gateway EUI** (16 hex characters,
   usually starting `24E124`).
2. **Packet Forwarder → General → Multi-Destination**: disable the built-in
   destination, then add one:
   * Type **Semtech**, Enabled
   * Server address `teemane.leeroysystems.co.bw`
   * Port Up `1700`, Port Down `1700`
3. **Packet Forwarder → Radios**: Region **EU868** with the default channel plan
   (868.1, 868.3, 868.5 MHz plus 867.1 to 867.9 MHz). This must match ChirpStack's
   `eu868` region config.
4. **Network Server → General**: turn the embedded network server **off** so the
   UG67 only forwards packets.
5. Make sure the gateway has internet access (WAN or cellular) and can resolve the hostname.

**If the UG67 is managed from Milesight Development Platform** (no local web UI
access), let the CLI do steps 1 to 4 and the ChirpStack registration through the
platform's OpenAPI. Put the Application's credentials in `.env` (`MDP_CLIENT_ID`,
`MDP_CLIENT_SECRET`, `MDP_URL`), then run:

```bash
npm run cs -- mdp:gateways                   # list gateways and their current forwarder settings
npm run cs -- mdp:forward --dry-run          # show the before/after forwarder settings
npm run cs -- mdp:forward                    # push the change, register the gateway in ChirpStack
```

This sends a configuration task that changes only `pkt_enable`, `pkt_type` (1 = Semtech),
`semtech_addr` and `semtech_up_port`/`semtech_down_port`. The gateway's Milesight
management connection (`dm_*`) is left on, so it stays manageable from the platform.

Otherwise, register it in ChirpStack yourself, using the EUI from step 1 and the mast location:

```bash
npm run cs -- gateway:add --eui 24E124FFFEXXXXXX --name "UG67 Leeroy HQ" --lat -24.6282 --lon 25.9231
npm run cs -- gateway:list     # state turns "online" within ~30 s of the first stats packet
```

The ChirpStack server must accept **UDP 1700** from the internet and run the
ChirpStack Gateway Bridge for the Semtech UDP protocol. Check this on the server if
the gateway stays `never_seen`.

## 3. Import the meters

Put the meter keys in a CSV under `secrets/`, which git ignores. AppKeys are
secrets, so never commit them. The header can use the names on the meter labels:

```csv
serial,addr,deveui,appeui,appkey,model,name,lat,lon,description
0288260615217,2606001521,004A7701240C1FC9,2C26C50124842008,<32-hex AppKey>,sh,-24.65,25.91,Plot 1234 Block 8
```

```bash
npm run cs -- meters:import secrets/meters.keys.csv --dry-run   # validate only, keys masked
npm run cs -- meters:import secrets/meters.keys.csv
```

* Meters are registered for **OTAA**: AppEUI becomes the JoinEUI, and the AppKey
  is stored as the LoRaWAN 1.0.x root key. The network assigns the session DevAddr
  when the meter joins; the `addr` column (on SH meters the 10-digit meter address)
  is kept as the `meter_addr` tag for reference.
* To see what the gateway actually hears, including join requests from meters that
  are not registered yet and uplinks from meters still on an old session, run
  `npm run cs -- gateway:frames --minutes 10`. A meter that keeps sending data with
  a DevAddr but never sends a JoinRequest is still on a session from another
  network server (for example the Milesight Development Platform LNS) and must be
  made to rejoin (magnet or button wake-up, or power cycle).
* Re-importing a DevEUI updates its name, tags and key.
* Confirm `METER_MAC_VERSION` (default `1.0.3`) and `METER_REG_PARAMS_REVISION`
  (default `A`) against the meter datasheet, then run `setup` again if they change.

## Meter models and device profiles

All meters share one tenant, one application and the same gateways; each model has
its own ChirpStack device profile because its payload format differs:

| Model | Device profile | Codec uploaded to ChirpStack | What it decodes |
|---|---|---|---|
| SH Meters (`sh`) | SH Meters (EU868 OTAA) | `codec/lib/sh-frame.js` + `codec/sh-meters.js` | C2 status frames every 4 h (total reading, meter voltage, clock), C7 data reports |
| Kalahari (`kalahari`) | Kalahari (EU868 OTAA) | `codec/kalahari.js` (SH platform C7 codec, ported from `ProtocolC7ParserImpl`) + `codec/kalahari-wrapper.js` | C7 data reports: total, flow, purchase/consumption (credit, overdraft), temperature, battery, valve, status bits, multi-packet hourly history, prepared time-sync downlink (`downC7`) |
| Honeywell (`honeywell`) | Honeywell (EU868 OTAA) | `codec/honeywell.js` (vendor codec, spec V0.1.12) | Daily report on fPort 10: reading, reverse flow, balance, temperature, pressure, two battery voltages, valve, alarms; also readings (11/12), token records (13), versions (121), alarm events (122), token events (123), command replies (201). Downlink commands on fPort 201 (time sync, valve, token, reporting). |
| Lesira (`lesira`) | Lesira | `codec/lesira.js` (placeholder) | Raw frames only (fPort, hex, length) until the vendor codec is supplied; returns data so ChirpStack logs no codec errors |

```bash
npm run cs -- codec:push                              # upload every model's codec to its profile
npm run cs -- meters:set-model 004a7701240c2033 kalahari   # move a meter to a model's profile
npm run cs -- meters:import secrets/new.keys.csv --model kalahari   # or a "model" column per row
```

The Kalahari codec is the SH platform's C7 file, unchanged, followed by a small
wrapper (`kalahari-wrapper.js`) so link messages and rejected frames return `data`
instead of an error (ChirpStack logs `UPLINK_CODEC` errors otherwise). The service flattens its
`packets` (newest packet = current values, older ones = hourly history) and
`statusBits` for the dashboard. Its `downC7` time-sync frame is built from the
network server's clock (UTC), so don't send it as-is to a meter kept on GMT+2.

The Honeywell codec is the vendor's file, unchanged; the service maps its fields to
the dashboard (readings and balance in 0.1 L, battery = communication-board voltage).
It reads the ChirpStack device variable `timezone` (UTC offset in 15-minute units);
`meters:import` and `meters:set-model` set it from `TIME_ZONE` (GMT+2 = `8`).

`meters:import` needs the model, from a `model` column (`sh`, `kalahari`,
`honeywell`, `lesira`) or `--model`. Moving a meter keeps its keys and network session. The
dashboard decodes each uplink with the codec of the meter's device profile, and
shows the model next to the meter name. The old single profile "Amplified IoT Water
Meter (EU868 OTAA)" is no longer used.

## 4. Decoding the payload

Each model's codec is a standard ChirpStack JavaScript codec (`decodeUplink`,
`encodeDownlink`). `setup` and `codec:push` upload it to that model's device profile,
so ChirpStack decodes every uplink. The service runs the same scripts itself and
lays its result over ChirpStack's `object`, so improvements apply to older uplinks too.

[`docs/sh-meter-reference.md`](docs/sh-meter-reference.md) explains every SH meter value, display page, alarm, token message and key code. **SH Meters STS ultrasonic meters (SH-L-EU868)** use the vendor's "C7" protocol on
fPort 2, ported from SH Meters' own ChirpStack v3 decoder and encoder:

```
68 | LEN | meter address (5 bytes) | function | fields... | CRC-8 (poly 0xE5) | 16
```

* Function `C7` is the data report. Each field is a control byte (decimals in bits
  7-6, command in bits 5-0) followed by a fixed-length value: total volume,
  flow, reverse volume, water temperature, battery voltage, status and alarm
  bits, consumption and purchase totals, valve state and more. Command 41 starts
  an older hourly record, so one uplink can carry up to 24 hours of history;
  the service stores each one as a reading back-dated by its offset.
* Mapped to the dashboard: `totalFlow` m³ → `register_l`, `currentFlow` m³/h →
  `flow_lph`, `voltageRtu` → `battery_v`, `waterTemperature` → `temperature_c`,
  `totalPurchase − totalConsumption` → `credit_l` (remaining credit), valve byte
  `0x7E`/`0x69` → `valve` open/closed, and the leak, burst, magnetic-attack and
  low-voltage bits → alarms.
* Other function codes (e.g. `C2`, sent after joining) and the fPort 223 link
  message are shown raw: they are not part of the vendor decoder.
* The meter's own clock (`meterTime`) is kept as a field; readings are timed by
  when the network received them, since meter clocks are not reliably set.
* Downlink: `encodeDownlink` builds the vendor's `C8` STS token frame from
  `{"address": "2606001521", "tokens": ["<20 digits>"]}` (up to 4 tokens), so a
  token can be queued to a meter from ChirpStack.

Older LEEROY meters that send plain payloads on ports 5, 37, 60, 61, 65, 66, 210
and 225 are labelled by port only.

After changing the codec, run `npm test` and `npm run cs -- codec:push`.

Battery percentage and link margin also arrive from ChirpStack's daily
`DevStatusReq` (`status` events), whatever the payload layout.

## Time zones

* **ChirpStack** stores and sends every timestamp in UTC (`+00:00`); it has no
  time-zone setting, and its web UI shows times in the viewer's browser zone.
* **This dashboard** shows all times, and buckets daily/hourly usage, in
  `TIME_ZONE` (default `Africa/Gaborone`, GMT+2), whatever zone the browser is in.
* **Gateway (UG67)**: packet timestamps are UTC from GPS/NTP regardless of its zone
  setting; set its own zone for its web UI and logs (System > General > Time).
* **Meter clock**: SH meters keep local wall-clock time with no zone. The meter
  panel compares it with GMT+2 and flags drift; set it in SQCOMM (ParaSet > Time).

## Hosting (Render)

The dashboard runs as a Render web service (`mdms-dashboard`, Frankfurt) built from this
branch: build `cd server && npm ci && npm run build`, start `cd server && npm start`,
Node 22.15 or newer (`NODE_VERSION`).

Set these in the service's **Environment** page (never in the repo):

| Variable | Value |
|---|---|
| `CHIRPSTACK_API_TOKEN` | ChirpStack > API keys |
| `DASHBOARD_PASSWORD` | The dashboard login password (user `admin`, or `DASHBOARD_USER`). Until it is set the dashboard answers 503. |

The service pulls each meter's events from ChirpStack, so it needs no public webhook.
History lives in SQLite at `DB_PATH`. On the free plan the instance sleeps after 15 minutes
without visitors (collection pauses) and its disk is wiped on every restart or deploy. For
lasting history use a paid instance with a persistent disk mounted at e.g. `/var/data`
and set `DB_PATH=/var/data/mdms.sqlite`.

## API

| Method | Path | |
|---|---|---|
| POST | `/integrations/chirpstack?event=up\|join\|status\|ack\|txack\|log\|location` | ChirpStack HTTP integration (JSON) |
| GET | `/api/summary` | KPI counts, port traffic (24 h), alarms, gateway states |
| GET | `/api/meters?status=online\|offline\|never_seen\|low_battery&q=` | meters with latest values |
| GET | `/api/meters/:devEui` | meter detail, last 50 uplinks, 31-day readings, alarms, events |
| GET | `/api/meters/:devEui/usage?interval=day\|hour&days=` | water used per local day (default 30 days) or hour (default 48 h), from register differences; `TIME_ZONE` (default Africa/Gaborone) |
| GET | `/api/uplinks?limit=50` | recent uplinks, all meters |
| GET | `/api/gateways` | gateways synced from ChirpStack |
| POST | `/api/alarms/:id/clear` | clear an open alarm |
| GET | `/api/stream` | server-sent events: `uplink`, `device` |

The dashboard and API have no login yet. Put them behind the MDMS login or a
reverse proxy with authentication before exposing them publicly.
