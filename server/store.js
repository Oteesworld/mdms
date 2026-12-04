// Reading history for Leeroy MDMS: stores meter uplinks in Postgres (DATABASE_URL) and
// turns cumulative meter readings into hourly / daily consumption.
'use strict';
const path = require('path');
const {exec} = require('child_process');

const DATABASE_URL = process.env.DATABASE_URL || '';
const TZ = process.env.METER_TIMEZONE || 'Africa/Gaborone';
let pool = null, ready = null;
const Pool0 = (pg, opts) => new pg.Pool(opts);

// Load the pg driver. The Render service may have been created without an install step, so
// install it on first use if it is missing (set the build command to `cd server && npm install`
// to do this at build time instead).
// The install runs in the background so the API keeps answering requests meanwhile.
function loadPg() {
  try { return Promise.resolve(require('pg')); } catch (e) {
    console.log('pg driver missing; running npm install in ' + __dirname);
    return new Promise((ok, bad) => exec('npm install --omit=dev --no-audit --no-fund', {cwd: __dirname, timeout: 180000}, err => {
      if (err) return bad(err);
      console.log('pg driver installed');
      ok(require(path.join(__dirname, 'node_modules', 'pg')));
    }));
  }
}

function db() {
  if (!DATABASE_URL) return null;
  if (!ready) {
    ready = loadPg().then(pg => {
    // timestamps without zone (bucket starts in the meter's local time) are kept as naive UTC values
    pg.types.setTypeParser(1114, v => new Date(v.replace(' ', 'T') + 'Z'));
    const external = /\.render\.com|sslmode=require/.test(DATABASE_URL);
    pool = Pool0(pg, {connectionString: DATABASE_URL, max: 3, ssl: external ? {rejectUnauthorized: false} : false});
    return pool.query(`
      CREATE TABLE IF NOT EXISTS meter_uplinks (
        id BIGSERIAL PRIMARY KEY,
        dev_eui TEXT NOT NULL,
        dedup_id TEXT NOT NULL,
        received_at TIMESTAMPTZ NOT NULL,
        f_port INT, f_cnt BIGINT,
        function_code TEXT,
        reading_m3 NUMERIC,
        consumption_m3 NUMERIC, purchase_m3 NUMERIC,
        temperature_c NUMERIC, battery_v NUMERIC,
        rssi INT, snr NUMERIC, gateway_id TEXT,
        meter_time TEXT,
        payload_hex TEXT,
        object JSONB,
        source TEXT,
        stored_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (dev_eui, dedup_id)
      );
      CREATE INDEX IF NOT EXISTS meter_uplinks_dev_time ON meter_uplinks (dev_eui, received_at);
      -- Every cumulative reading the meter provides, with the time it was taken: the reading in each
      -- uplink (at network receive time) plus readings the meter sends for earlier times (SH hourly
      -- history records, Honeywell sampled readings). Consumption is only ever computed between these.
      CREATE TABLE IF NOT EXISTS meter_readings (
        dev_eui TEXT NOT NULL,
        reading_at TIMESTAMPTZ NOT NULL,
        reading_m3 NUMERIC NOT NULL,
        source TEXT NOT NULL,
        PRIMARY KEY (dev_eui, reading_at, source)
      );
      INSERT INTO meter_readings (dev_eui, reading_at, reading_m3, source)
        SELECT dev_eui, received_at, reading_m3, 'uplink' FROM meter_uplinks WHERE reading_m3 IS NOT NULL AND reading_m3 < 1e6
        ON CONFLICT DO NOTHING;
    `); }).then(() => true).catch(e => { ready = null; throw e; });
  }
  return ready.then(() => pool);
}

// Total meter reading in m3 from a decoded uplink: C7 data report totalFlow, or the C2 status
// frame field A (0.1 m3; the top byte is ignored because it once carried a stray 0x14).
function readingOf(o) {
  if (!o) return null;
  if (o.function_code === '0xC7' && o.crc_ok !== false && typeof o.totalFlow === 'number') return o.totalFlow;
  if (o.function_code === '0xC2' && o.crc_ok !== false && typeof o.payload_hex === 'string' && o.payload_hex.length >= 8) return parseInt(o.payload_hex.slice(2, 8), 16) / 10;
  // Honeywell / 869531-series meters: daily report with the cumulative reading in m3
  if (o.cycleType && typeof o.currentReading === 'number') return o.currentReading;
  return null;
}
const num = v => typeof v === 'number' && isFinite(v) ? v : null;

// Meter-local "YYYY-MM-DD HH:MM:SS" (or with "_") to a UTC Date, for a fixed UTC offset in minutes.
const localToUtc = (txt, offsetMin) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ _T](\d{2}):(\d{2}):(\d{2})/.exec(String(txt || '')); if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - offsetMin * 60000); };
const SH_OFFSET_MIN = Number(process.env.SH_METER_UTC_OFFSET_MIN || 120);      // SH meter clocks run on local time (Africa/Gaborone, UTC+2)
const HW_OFFSET_MIN = Number(process.env.HONEYWELL_UTC_OFFSET_MIN || 120);     // device variable timezone = 8 (x 15 min) = UTC+2
// Readings carried by one decoded uplink: [time, m3, source]
function readingsOf(ev, o) {
  const out = [], r = readingOf(o);
  if (r !== null && r < 1e6) out.push([new Date(ev.time), r, 'uplink']);
  (Array.isArray(o.history) && o.function_code === '0xC7' ? o.history : []).forEach(h => {  // SH hourly records
    const t = localToUtc(h.meterTime, SH_OFFSET_MIN); if (t && typeof h.totalFlow === 'number') out.push([t, h.totalFlow, 'meter-history']); });
  (Array.isArray(o.samples) ? o.samples : []).forEach(sm => {                                   // Honeywell sampled readings (fPort 11)
    const t = localToUtc(sm.timestamp, HW_OFFSET_MIN); if (t && typeof sm.reading === 'number') out.push([t, sm.reading, 'meter-samples']); });
  // a meter-dated reading cannot be later than the uplink that carried it (catches a wrong meter clock)
  const rx = new Date(ev.time).getTime() + 300000;
  return out.filter(x => x[2] === 'uplink' || x[0].getTime() <= rx);
}

// SH (C7 protocol) frames are decoded here from their raw bytes with the MDMS codec, whatever codec the
// ChirpStack device profile runs, so readings and display parameters never depend on that codec's field names.
// The profile codec's own output is kept as csObject.
const shCodec = require('./codec/sh-c7.js');
function isShFrame(hex, fPort) { return typeof hex === 'string' && ((/^68/i.test(hex) && /16$/i.test(hex) && hex.length >= 24) || (fPort === 223 && /^ffff/i.test(hex))); }
function normalize(ev) {
  if (!ev || !isShFrame(ev.dataHex, ev.fPort)) return ev;
  try {
    const r = shCodec.decodeUplink({bytes: Array.from(Buffer.from(ev.dataHex, 'hex')), fPort: ev.fPort});
    if (r && r.data) return Object.assign({}, ev, {object: Object.assign(r.data, {decoder: 'mdms-sh-c7'}), csObject: ev.object || null});
  } catch (e) { /* keep the ChirpStack object */ }
  return ev;
}

// ev: {devEui, id (deduplicationId), time, fPort, fCnt, object, dataHex, rx:[{gatewayId,rssi,snr}]}
async function storeUplink(ev, source) {
  const p = await db(); if (!p || !ev || !ev.devEui || !ev.time) return false;
  ev = normalize(ev);
  const o = ev.object || {}, rx = (ev.rx || [])[0] || {};
  const id = ev.id || (ev.time + ':' + ev.fCnt);
  const r = await p.query(`INSERT INTO meter_uplinks (dev_eui, dedup_id, received_at, f_port, f_cnt, function_code, reading_m3, consumption_m3, purchase_m3, temperature_c, battery_v, rssi, snr, gateway_id, meter_time, payload_hex, object, source)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (dev_eui, dedup_id) DO NOTHING`,
    [ev.devEui.toLowerCase(), id, ev.time, ev.fPort, ev.fCnt, o.function_code || null, readingOf(o), num(o.totalConsumption), num(o.totalPurchase), num(o.waterTemperature), num(o.voltageRtu),
      num(rx.rssi), num(rx.snr), rx.gatewayId || null, o.meterTime || null, ev.dataHex || null, JSON.stringify(o), source]);
  for (const x of readingsOf(ev, o)) await p.query(`INSERT INTO meter_readings (dev_eui, reading_at, reading_m3, source) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [ev.devEui.toLowerCase(), x[0], x[1], x[2]]);
  return r.rowCount === 1;
}

// Consumption computed only between real meter readings, never spread or estimated.
//  unit 'interval': every interval between two consecutive readings that ends in the last `count`
//    hours, with its exact start and end. With hourly meter records these are exact hours.
//  unit 'day': for each local day, the difference between the readings at its two midnights. Exact
//    when the meter reported within ±90 min of both; otherwise the day shows only what was measured
//    between its first and last reading ('partial'), and today runs to the latest reading ('so-far').
// Readings far from both neighbours (corrupt frames) are ignored.
async function consumption(devEui, unit, count) {
  const p = await db(); if (!p) return {enabled: false};
  const raw = (await p.query(`SELECT reading_at, max(reading_m3)::float AS reading, string_agg(DISTINCT source, ',') AS source
    FROM meter_readings WHERE dev_eui = $1 AND reading_m3 < 1e6 GROUP BY reading_at ORDER BY reading_at`, [devEui])).rows
    .map(r => ({t: r.reading_at.getTime(), v: r.reading, src: r.source}));
  const clean = raw.filter((r, i) => { const a = raw[i - 1], b = raw[i + 1]; return !((a && Math.abs(r.v - a.v) > 1000) && (!b || Math.abs(r.v - b.v) > 1000)); });
  // readings less than 2 minutes apart are one reading (e.g. an uplink and its own history record)
  const rd = []; clean.forEach(r => { const l = rd[rd.length - 1]; if (l && r.t - l.t < 120000) { l.v = Math.max(l.v, r.v); l.src += ',' + r.src; } else rd.push(Object.assign({}, r)); });
  const first = (await p.query(`SELECT min(reading_at) AS since, count(*)::int AS n, max(reading_at) AS last FROM meter_readings WHERE dev_eui = $1`, [devEui])).rows[0];
  const now = Date.now(), fmt = t => new Date(t).toISOString();
  const base = {enabled: true, timeZone: TZ, unit, since: first.since, lastReading: first.last, readings: first.n, hourlyRecords: rd.some(r => /meter-history|meter-samples/.test(r.src))};
  if (unit !== 'day') {
    const from = now - count * 3600e3, intervals = [];
    for (let i = 1; i < rd.length; i++) if (rd[i].t > from) intervals.push({from: fmt(rd[i - 1].t), to: fmt(rd[i].t), minutes: Math.round((rd[i].t - rd[i - 1].t) / 60000),
      used_l: Math.max(0, Math.round((rd[i].v - rd[i - 1].v) * 1000)), reading_m3: rd[i].v, source: rd[i].src});
    return Object.assign(base, {intervals});
  }
  // local midnights in the meter's time zone
  const localParts = t => { const s = new Date(t).toLocaleString('en-CA', {timeZone: TZ, hour12: false}); return s; };
  const offsetMin = t => { const l = new Date(new Date(t).toLocaleString('en-US', {timeZone: TZ}) + ' UTC').getTime(); return Math.round((l - t) / 60000); };
  const todayLocal = new Date(now + offsetMin(now) * 60000); todayLocal.setUTCHours(0, 0, 0, 0);
  const midnight = k => { const local = todayLocal.getTime() - k * 864e5; return local - offsetMin(local) * 60000; }; // UTC ms of local midnight k days ago
  const near = (t, tol) => { let best = null; rd.forEach(r => { const d = Math.abs(r.t - t); if (d <= tol && (!best || d < Math.abs(best.t - t))) best = r; }); return best; };
  const TOL = 90 * 60000, buckets = [];
  for (let k = count - 1; k >= 0; k--) {
    const a = midnight(k), b = midnight(k - 1), day = new Date(a + offsetMin(a) * 60000).toISOString().slice(0, 10);
    const ra = near(a, TOL), rb = k === 0 ? null : near(b, TOL), inside = rd.filter(r => r.t >= a - TOL && r.t <= Math.min(b + TOL, now));
    if (ra && rb) buckets.push({start: day, used_l: Math.max(0, Math.round((rb.v - ra.v) * 1000)), state: 'exact', from: fmt(ra.t), to: fmt(rb.t)});
    else if (k === 0 && ra && inside.length) { const l = inside[inside.length - 1]; buckets.push({start: day, used_l: Math.max(0, Math.round((l.v - ra.v) * 1000)), state: 'so-far', from: fmt(ra.t), to: fmt(l.t)}); }
    else if (inside.length >= 2) { const f = inside[0], l = inside[inside.length - 1]; buckets.push({start: day, used_l: Math.max(0, Math.round((l.v - f.v) * 1000)), state: 'partial', from: fmt(f.t), to: fmt(l.t)}); }
    else buckets.push({start: day, used_l: null, state: 'no-data'});
  }
  return Object.assign(base, {buckets});
}

// Newest stored C7 data report with a valid checksum (the ChirpStack event log keeps only ~10 uplinks).
async function latestDataReport(devEui) {
  const p = await db(); if (!p) return null;
  const r = (await p.query(`SELECT received_at, f_cnt, f_port, object FROM meter_uplinks
    WHERE dev_eui = $1 AND function_code = '0xC7' AND object->>'totalFlow' IS NOT NULL AND coalesce(object->>'crc_ok', 'true') <> 'false'
    ORDER BY received_at DESC LIMIT 1`, [devEui])).rows[0];
  return r ? {time: r.received_at.toISOString(), fCnt: Number(r.f_cnt), fPort: r.f_port, object: r.object} : null;
}

// Most recent value of each data-report field, from whichever stored report last carried it
// (a field the meter leaves out of later reports keeps its last known value and date).
const REPORT_KEYS = ['totalFlow', 'currentFlow', 'totalConsumption', 'totalPurchase', 'latestRecharge', 'hoardingAmount',
  'warningWater', 'creditWater', 'waterTemperature', 'voltageRtu', 'valveState', 'signalStrength', 'reportInterval', 'version'];
async function lastKnownValues(devEui) {
  const p = await db(); if (!p) return {};
  const rows = (await p.query(`
    SELECT k AS key, x.v, x.received_at FROM unnest($2::text[]) AS k
    CROSS JOIN LATERAL (
      SELECT object -> k AS v, received_at FROM meter_uplinks
      WHERE dev_eui = $1 AND function_code = '0xC7' AND object ? k AND coalesce(object->>'crc_ok', 'true') <> 'false'
      ORDER BY received_at DESC LIMIT 1) x`, [devEui, REPORT_KEYS])).rows;
  const out = {};
  rows.forEach(r => { out[r.key] = {v: r.v, time: r.received_at.toISOString()}; });
  return out;
}

// Status frames (0xC2) received after a given time, oldest first: used to follow the valve state
// and spot a top-up between data reports.
async function statusFramesSince(devEui, sinceIso) {
  const p = await db(); if (!p) return [];
  const rows = (await p.query(`SELECT received_at, object->>'payload_hex' AS hex FROM meter_uplinks
    WHERE dev_eui = $1 AND function_code = '0xC2' AND received_at > $2 AND object->>'payload_hex' IS NOT NULL
    ORDER BY received_at LIMIT 500`, [devEui, sinceIso])).rows;
  return rows.map(r => ({time: r.received_at.toISOString(), hex: r.hex}));
}

// Battery voltages the meter reported: P-B (voltageRtu) in C7 data reports and the meter supply voltage
// (voltage) in C7 reports and C2 status frames, plus the low-voltage alarm bit of the status word.
async function batteryHistory(devEui, days) {
  const p = await db(); if (!p) return {enabled: false};
  // SH: voltageRtu (P-B battery) and voltage (supply). Honeywell: meterBoardVoltage and communicationBoardVoltage.
  const rows = (await p.query(`SELECT received_at, function_code, coalesce(object->>'voltageRtu', object->>'meterBoardVoltage')::float AS p_b,
      coalesce(object->>'voltage', object->>'communicationBoardVoltage')::float AS supply, object->>'voltageStatus' AS low
    FROM meter_uplinks WHERE dev_eui = $1 AND received_at > now() - ($2 || ' days')::interval AND coalesce(object->>'crc_ok', 'true') <> 'false'
      AND (object ? 'voltageRtu' OR object ? 'voltage' OR object ? 'meterBoardVoltage' OR object ? 'communicationBoardVoltage') ORDER BY received_at`, [devEui, String(days)])).rows;
  return {enabled: true, days, points: rows.map(r => ({t: r.received_at.toISOString(), frame: r.function_code, pB: r.p_b, supply: r.supply, lowAlarm: r.low === '1' || r.low === 'true'}))};
}

// One pass at start-up: rows stored while a different profile codec was installed get the MDMS decode,
// their reading columns, and their readings in meter_readings.
async function renormalize() {
  const p = await db(); if (!p) return 0;
  const rows = (await p.query(`SELECT id, dev_eui, received_at, f_port, payload_hex, object FROM meter_uplinks
    WHERE payload_hex IS NOT NULL AND (payload_hex ILIKE '68%' OR f_port = 223) AND coalesce(object->>'decoder', '') <> 'mdms-sh-c7'`)).rows;
  let n = 0;
  for (const r of rows) {
    const ev = normalize({devEui: r.dev_eui, time: r.received_at.toISOString(), fPort: r.f_port, dataHex: r.payload_hex, object: r.object});
    if (ev.object === r.object) continue;
    const o = ev.object;
    await p.query(`UPDATE meter_uplinks SET function_code = $2, reading_m3 = $3, consumption_m3 = $4, purchase_m3 = $5, temperature_c = $6, battery_v = $7, meter_time = $8, object = $9 WHERE id = $1`,
      [r.id, o.function_code || null, readingOf(o), num(o.totalConsumption), num(o.totalPurchase), num(o.waterTemperature), num(o.voltageRtu), o.meterTime || null, JSON.stringify(o)]);
    for (const x of readingsOf(ev, o)) await p.query(`INSERT INTO meter_readings (dev_eui, reading_at, reading_m3, source) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [r.dev_eui, x[0], x[1], x[2]]);
    n++;
  }
  return n;
}

// Valve state per stored SH frame over the last N days. C2 status frames: low byte of field B (0x69 closed,
// 0x70/0x7E open). C7 data reports: command 39 when present, else motor status (1 open, 2 closed, seen on
// Kalahari 0026230012 on 3 Dec 2026), else the status-word valve bit (1 open, 0 closed).
const VALVE_C2 = {'69': 'closed', '70': 'open', '7e': 'open'};
async function valveHistory(devEui, days) {
  const p = await db(); if (!p) return {enabled: false};
  const rows = (await p.query(`SELECT received_at, function_code, payload_hex, object FROM meter_uplinks
    WHERE dev_eui = $1 AND received_at > now() - ($2 || ' days')::interval AND function_code IN ('0xC2', '0xC7')
      AND coalesce(object->>'crc_ok', 'true') <> 'false'
    UNION ALL SELECT received_at, 'hw' AS function_code, payload_hex, object FROM meter_uplinks
    WHERE dev_eui = $1 AND received_at > now() - ($2 || ' days')::interval AND object ? 'cycleType' AND object->'valve' ? 'openPercentage'
    ORDER BY received_at`, [devEui, String(days)])).rows;
  const points = [];
  for (const r of rows) {
    const o = r.object || {}, m = Number(o.motorStatus), b = o.valveAlarm != null ? String(o.valveAlarm) : null;
    let state = null, src = null;
    if (r.function_code === 'hw') { const pct = Number(o.valve.openPercentage);
      points.push({t: r.received_at.toISOString(), state: pct > 0 ? 'open' : 'closed', pct, src: 'daily report', frame: 'fPort 10', credit: null, reading: num(o.currentReading)}); continue; }
    if (r.function_code === '0xC2') { const h = (o.payload_hex || '').toLowerCase(); state = h.length >= 16 ? VALVE_C2[h.slice(14, 16)] || null : null; if (!state && (o.valveState === 'open' || o.valveState === 'closed')) state = o.valveState; src = 'status frame'; }
    else if (o.valveState === 'open' || o.valveState === 'closed') { state = o.valveState; src = 'valve field'; }
    else if (m === 1 || m === 2) { state = m === 1 ? 'open' : 'closed'; src = 'motor status'; }
    else if (b === '1' || b === '0') { state = b === '1' ? 'open' : 'closed'; src = 'valve bit'; }
    if (!state) continue;
    const credit = o.totalPurchase != null && o.totalConsumption != null ? Math.round((o.totalPurchase - o.totalConsumption) * 1000) / 1000 : null;
    points.push({t: r.received_at.toISOString(), state, src, frame: r.function_code, credit, reading: o.totalFlow != null ? o.totalFlow : null});
  }
  return {enabled: true, days, points};
}

// Honeywell daily reports (fPort 10, cycleType) of the last N days, oldest first, with the fields worth trending.
async function hwReports(devEui, days) {
  const p = await db(); if (!p) return {enabled: false};
  const rows = (await p.query(`SELECT received_at, f_cnt, rssi, snr, object FROM meter_uplinks WHERE dev_eui = $1 AND received_at > now() - ($2 || ' days')::interval
    AND object ? 'cycleType' ORDER BY received_at`, [devEui, String(days)])).rows;
  return {enabled: true, days, reports: rows.map(r => { const o = r.object || {};
    return {t: r.received_at.toISOString(), fCnt: Number(r.f_cnt), rssi: r.rssi == null ? null : Number(r.rssi), snr: r.snr == null ? null : Number(r.snr), meterTime: o.timestamp || null, reading: num(o.currentReading), reverse: num(o.reverseFlow),
      temp: num(o.waterTemperature), pressure: num(o.waterPressure), valve: o.valve ? num(o.valve.openPercentage) : null, emptyPipe: !!o.emptyPipe, lowPressure: !!o.lowPressure,
      balance: num(o.remainingBalance), commsV: num(o.communicationBoardVoltage), meterV: num(o.meterBoardVoltage)}; })};
}

// Migration: page through stored uplinks by id (export) so another MDMS instance can copy the history.
async function exportUplinks(afterId, limit) {
  const p = await db(); if (!p) return {enabled: false};
  const rows = (await p.query(`SELECT id, dev_eui, dedup_id, received_at, f_port, f_cnt, payload_hex, object, rssi, snr, gateway_id, source
    FROM meter_uplinks WHERE id > $1 ORDER BY id LIMIT $2`, [afterId, limit])).rows;
  return {enabled: true, rows: rows.map(r => Object.assign(r, {id: Number(r.id), f_cnt: r.f_cnt == null ? null : Number(r.f_cnt), snr: r.snr == null ? null : Number(r.snr)}))};
}
// Import one exported row; readings are rebuilt by storeUplink. Duplicates are ignored.
function importUplink(r) {
  return storeUplink({devEui: r.dev_eui, id: r.dedup_id, time: r.received_at, fPort: r.f_port, fCnt: r.f_cnt, dataHex: r.payload_hex || '',
    object: (r.object && r.object.csObject) || r.object || null, rx: [{gatewayId: r.gateway_id, rssi: r.rssi, snr: r.snr}]}, r.source || 'migrated');
}

// Recent raw frames of a device, newest first (diagnostics).
async function recentFrames(devEui, n) {
  const p = await db(); if (!p) return [];
  return (await p.query('SELECT received_at, f_port, f_cnt, payload_hex, object FROM meter_uplinks WHERE dev_eui = $1 ORDER BY received_at DESC LIMIT $2', [devEui.toLowerCase(), n])).rows;
}

// One-line summary of an SH frame's valve-related fields, for the logs.
function valveSummary(ev) {
  const o = (normalize(ev).object) || {};
  if (!o.function_code) return '';
  return ' ' + o.function_code + (o.valveState ? ' valveState=' + o.valveState : '') + (o.valveAlarm != null ? ' valveBit=' + o.valveAlarm : '') + (o.motorStatus != null ? ' motor=' + o.motorStatus : '') +
    (o.totalPurchase != null ? ' credit=' + Math.round((o.totalPurchase - (o.totalConsumption || 0)) * 1000) / 1000 : '') + ' hex=' + (ev.dataHex || '');
}

module.exports = {exportUplinks, importUplink, hwReports, valveHistory, recentFrames, valveSummary, enabled: () => !!DATABASE_URL, db, storeUplink, normalize, renormalize, batteryHistory, consumption, readingOf, latestDataReport, lastKnownValues, statusFramesSince};
