// Turns ChirpStack v4 integration events (HTTP or MQTT, JSON encoding) into
// stored uplinks, readings, alarms and meter state, and tells live listeners.

import { EventEmitter } from 'node:events';
import type { Store } from './db.js';
import { decodeLocally, normalise, portLabel } from './decode.js';
import { config } from './config.js';
import { modelForProfile } from './models.js';
import { wallClockToMs } from './tz.js';

export interface DeviceInfo {
  tenantId?: string;
  applicationId?: string;
  applicationName?: string;
  deviceProfileId?: string;
  deviceProfileName?: string;
  deviceName?: string;
  devEui: string;
  tags?: Record<string, string>;
}

interface RxInfo {
  gatewayId?: string;
  rssi?: number;
  snr?: number;
}

export interface UplinkEvent {
  deduplicationId?: string;
  time?: string;
  deviceInfo: DeviceInfo;
  devAddr?: string;
  dr?: number;
  fCnt?: number;
  fPort?: number;
  confirmed?: boolean;
  data?: string; // base64
  object?: Record<string, unknown>;
  rxInfo?: RxInfo[];
  txInfo?: { frequency?: number; modulation?: { lora?: { spreadingFactor?: number } } };
}

export interface LiveUplink {
  devEui: string;
  name: string;
  receivedAt: string;
  fCnt: number | null;
  fPort: number | null;
  portLabel: string;
  payloadHex: string;
  object: Record<string, unknown>;
  rssi: number | null;
  snr: number | null;
  sf: number | null;
  gatewayId: string | null;
}

export const EVENT_TYPES = ['up', 'join', 'status', 'ack', 'txack', 'log', 'location', 'integration'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/**
 * When a reading was taken. Reports that close a period (e.g. Lesira's midnight report,
 * stamped 23:59:59 meter-local time) carry readingTime; it is used when it is within
 * 3 days of reception, so a meter with a wrong clock can't misplace its readings.
 */
export function readingAt(readingTime: unknown, receivedAt: string): string {
  const rx = Date.parse(receivedAt);
  const at = wallClockToMs(readingTime, config.timeZone, new Date(Number.isFinite(rx) ? rx : Date.now()));
  if (at == null || !Number.isFinite(rx) || Math.abs(at - rx) > 3 * 86400_000) return receivedAt;
  return new Date(at).toISOString();
}

/**
 * Register readings for a 24-hour usage log ([0] = 23:00-24:00 local, going backwards)
 * of the local day before the one the log was received in. Each reading sits at hh:59:59
 * local. `registerAt(iso)` returns a stored register value at that instant, or null.
 */
export function hourlyReadings(
  hourly: number[],
  receivedAt: string,
  registerAt: (iso: string) => number | null,
): { readAt: string; registerL: number }[] {
  const rx = new Date(receivedAt);
  if (!Number.isFinite(rx.getTime()) || hourly.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return [];
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(rx)
      .map((x) => [x.type, x.value]),
  );
  const day = new Date(Date.UTC(+p.year, +p.month - 1, +p.day - 1)).toISOString().slice(0, 10);
  const prevDay = new Date(Date.UTC(+p.year, +p.month - 1, +p.day - 2)).toISOString().slice(0, 10);
  const endOf = (d: string, hh: number) => wallClockToMs(`${d} ${String(hh).padStart(2, '0')}:59:59`, config.timeZone, rx);
  const perHour = [...hourly].reverse(); // [0] = 00:00-01:00 local
  const total = perHour.reduce((a, b) => a + b, 0);
  const dayEnd = endOf(day, 23);
  const prevEnd = endOf(prevDay, 23);
  if (dayEnd == null || prevEnd == null) return [];
  let start = (() => {
    const end = registerAt(new Date(dayEnd).toISOString());
    if (end != null) return end - total;
    return registerAt(new Date(prevEnd).toISOString());
  })();
  if (start == null || start < 0) return [];
  const out: { readAt: string; registerL: number }[] = [];
  for (let h = 0; h < 24; h++) {
    start += perHour[h];
    const at = endOf(day, h);
    if (at != null) out.push({ readAt: new Date(at).toISOString(), registerL: start });
  }
  return out;
}

export class Ingestor extends EventEmitter {
  constructor(private readonly store: Store) {
    super();
  }

  /** The meter's model: its current device profile (from sync), else the event's profile. */
  private modelFor(devEui: string, eventProfile: string | undefined) {
    const row = this.store.get(`SELECT device_profile FROM meters WHERE dev_eui = ?`, devEui);
    return modelForProfile(row?.device_profile as string | undefined) ?? modelForProfile(eventProfile);
  }

  handle(event: string, body: unknown): { ok: true; duplicate?: boolean } {
    if (!body || typeof body !== 'object' || !('deviceInfo' in body)) {
      throw new BadEvent('missing deviceInfo');
    }
    const ev = body as { deviceInfo: DeviceInfo; time?: string };
    if (!ev.deviceInfo?.devEui || !/^[0-9a-fA-F]{16}$/.test(ev.deviceInfo.devEui)) {
      throw new BadEvent('deviceInfo.devEui must be 16 hex characters');
    }
    const devEui = ev.deviceInfo.devEui.toLowerCase();
    const info = { ...ev.deviceInfo, devEui };
    this.store.ensureMeter({
      devEui,
      name: info.deviceName,
      applicationId: info.applicationId,
      deviceProfile: info.deviceProfileName,
      tags: info.tags,
      fromEvent: true,
    });

    switch (event) {
      case 'up':
        return this.uplink({ ...(body as UplinkEvent), deviceInfo: info });
      case 'join':
        return this.join(info, body as { devAddr?: string; time?: string });
      case 'status':
        return this.status(info, body as StatusEvent);
      default:
        this.logEvent(devEui, event, ev.time, body);
        return { ok: true };
    }
  }

  private uplink(ev: UplinkEvent) {
    const s = this.store;
    const devEui = ev.deviceInfo.devEui;
    const receivedAt = ev.time ? new Date(ev.time).toISOString() : new Date().toISOString();
    const bytes = ev.data ? Buffer.from(ev.data, 'base64') : Buffer.alloc(0);
    const fPort = ev.fPort ?? null;

    // Prefer what ChirpStack decoded with the device-profile codec; fall back to
    // running the same codec here (e.g. if the profile has no codec yet).
    // Decode with this repo's codec (the same scripts ChirpStack runs, always the
    // current version). ChirpStack's object is only the fallback: when it was decoded
    // by an older codec its fields would otherwise linger next to the new ones.
    const local = fPort != null ? decodeLocally(bytes, fPort, this.modelFor(devEui, ev.deviceInfo.deviceProfileName)) : null;
    const csObject = ev.object && typeof ev.object === 'object' ? ev.object : {};
    const object: Record<string, unknown> = local && local.decoded === true && !local._errors ? local : { ...csObject, ...(local ?? {}) };
    const n = normalise(object);

    const best = [...(ev.rxInfo ?? [])].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999))[0];
    const rssi = best?.rssi ?? null;
    const snr = best?.snr ?? null;
    const gatewayId = best?.gatewayId?.toLowerCase() ?? null;
    const sf = ev.txInfo?.modulation?.lora?.spreadingFactor ?? null;

    let duplicate = false;
    s.tx(() => {
      const res = s.run(
        `INSERT INTO uplinks (deduplication_id, received_at, dev_eui, f_cnt, f_port, payload_hex, object_json, decoded,
                              rssi, snr, sf, dr, frequency_hz, gateway_id, gateway_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (deduplication_id) DO NOTHING`,
        ev.deduplicationId ?? null,
        receivedAt,
        devEui,
        ev.fCnt ?? null,
        fPort,
        bytes.toString('hex'),
        JSON.stringify(object),
        object.decoded === true ? 1 : 0,
        rssi,
        snr,
        sf,
        ev.dr ?? null,
        ev.txInfo?.frequency ?? null,
        gatewayId,
        ev.rxInfo?.length ?? 0,
      );
      if (res.changes === 0) {
        duplicate = true;
        return;
      }

      s.run(
        `UPDATE meters SET
           last_seen_at = CASE WHEN last_seen_at IS NULL OR last_seen_at < ?1 THEN ?1 ELSE last_seen_at END,
           dev_addr = COALESCE(?2, dev_addr),
           last_f_cnt = ?3, last_f_port = ?4, last_rssi = ?5, last_snr = ?6, last_sf = ?7, last_gateway_id = ?8,
           register_l = COALESCE(?9, register_l), flow_lph = COALESCE(?10, flow_lph),
           credit_l = COALESCE(?11, credit_l), battery_pct = COALESCE(?12, battery_pct),
           battery_v = COALESCE(?13, battery_v), valve = COALESCE(?14, valve), last_object = ?15,
           last_uplink_at = ?1
         WHERE dev_eui = ?16 AND (last_uplink_at IS NULL OR last_uplink_at <= ?1)`,
        receivedAt,
        ev.devAddr ?? null,
        ev.fCnt ?? null,
        fPort,
        rssi,
        snr,
        sf,
        gatewayId,
        n.registerL,
        n.flowLph,
        n.creditL,
        n.batteryPct,
        n.batteryV,
        n.valve,
        JSON.stringify(object),
        devEui,
      );

      // SH meters pack older hourly records into one uplink: store each as a reading,
      // back-dated by its hours_ago from the time the uplink was received.
      const history = Array.isArray(object.history) ? (object.history as Record<string, unknown>[]) : [];
      for (const rec of history) {
        const h = normalise(rec);
        const hoursAgo = typeof rec.hours_ago === 'number' ? rec.hours_ago : null;
        if (hoursAgo == null || (h.registerL == null && h.flowLph == null && h.creditL == null)) continue;
        s.run(
          `INSERT INTO readings (dev_eui, read_at, register_l, flow_lph, credit_l, reading_type, uplink_f_cnt)
           VALUES (?, ?, ?, ?, ?, 'history', ?) ON CONFLICT (dev_eui, read_at) DO NOTHING`,
          devEui,
          new Date(Date.parse(receivedAt) - hoursAgo * 3600_000).toISOString(),
          h.registerL,
          h.flowLph,
          h.creditL,
          ev.fCnt ?? null,
        );
      }

      // Latest known value of every parameter (link and MAC frames carry none).
      if (object.message !== 'link' && object.message !== 'mac' && object.decoded !== false) {
        s.mergeState(devEui, object, receivedAt);
      } else if (typeof object.meterTime === 'string') {
        s.mergeState(devEui, { meterTime: object.meterTime, totalFlow: object.totalFlow, register_l: object.register_l, voltage: object.voltage }, receivedAt);
      }

      // Keep the meter's clock from frames that carry it (link frames don't).
      // (Honeywell's timestamp is the end of the reporting day, not a clock, so it is not used.)
      const meterTime = typeof object.meterTime === 'string' ? object.meterTime : null;
      if (meterTime) {
        s.run(
          `UPDATE meters SET meter_time = ?, meter_time_rx = ? WHERE dev_eui = ? AND (meter_time_rx IS NULL OR meter_time_rx <= ?2)`,
          meterTime,
          receivedAt,
          devEui,
        );
      }

      if (n.registerL != null || n.flowLph != null || n.creditL != null) {
        s.run(
          `INSERT INTO readings (dev_eui, read_at, register_l, flow_lph, credit_l, reading_type, uplink_f_cnt)
           VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (dev_eui, read_at) DO NOTHING`,
          devEui,
          readingAt(object.readingTime, receivedAt),
          n.registerL,
          n.flowLph,
          n.creditL,
          n.readingType ?? (fPort === 60 ? 'midnight' : 'live'),
          ev.fCnt ?? null,
        );
      }

      // Lesira's 24-hour log (port 59): usage per hour of the local day that just ended.
      // Turned into register readings at the end of each hour, anchored on that day's
      // midnight reading (or, failing that, the previous day's), so hourly bars are exact.
      if (Array.isArray(object.hourlyUsage) && object.hourlyUsage.length === 24) {
        for (const r of hourlyReadings(object.hourlyUsage as number[], receivedAt, (at) => {
          const row = s.get(`SELECT register_l FROM readings WHERE dev_eui = ? AND read_at = ?`, devEui, at);
          return row && typeof row.register_l === 'number' ? (row.register_l as number) : null;
        })) {
          s.run(
            `INSERT INTO readings (dev_eui, read_at, register_l, flow_lph, credit_l, reading_type, uplink_f_cnt)
             VALUES (?, ?, ?, NULL, NULL, 'hourly', ?) ON CONFLICT (dev_eui, read_at) DO NOTHING`,
            devEui,
            r.readAt,
            r.registerL,
            ev.fCnt ?? null,
          );
        }
      }

      for (const alarm of n.alarms) {
        const open = s.get(
          `SELECT id FROM alarms WHERE dev_eui = ? AND alarm_type = ? AND cleared_at IS NULL`,
          devEui,
          alarm,
        );
        if (!open) {
          s.run(
            `INSERT INTO alarms (dev_eui, alarm_type, raised_at, f_cnt) VALUES (?, ?, ?, ?)`,
            devEui,
            alarm,
            receivedAt,
            ev.fCnt ?? null,
          );
        }
      }
    });

    if (!duplicate) {
      const live: LiveUplink = {
        devEui,
        name: ev.deviceInfo.deviceName ?? devEui,
        receivedAt,
        fCnt: ev.fCnt ?? null,
        fPort,
        portLabel: typeof object.message_label === 'string' ? object.message_label : portLabel(fPort),
        payloadHex: bytes.toString('hex'),
        object,
        rssi,
        snr,
        sf,
        gatewayId,
      };
      this.emit('uplink', live);
    }
    return { ok: true as const, duplicate };
  }

  private join(info: DeviceInfo, ev: { devAddr?: string; time?: string }) {
    const at = ev.time ? new Date(ev.time).toISOString() : new Date().toISOString();
    this.store.run(
      `UPDATE meters SET dev_addr = COALESCE(?, dev_addr), joined_at = ?,
         last_seen_at = CASE WHEN last_seen_at IS NULL OR last_seen_at < ?2 THEN ?2 ELSE last_seen_at END
       WHERE dev_eui = ?`,
      ev.devAddr ?? null,
      at,
      info.devEui,
    );
    if (!this.logEvent(info.devEui, 'join', at, ev)) return { ok: true as const, duplicate: true };
    this.emit('device', { devEui: info.devEui, event: 'join', at, devAddr: ev.devAddr ?? null });
    return { ok: true as const };
  }

  private status(info: DeviceInfo, ev: StatusEvent) {
    const at = ev.time ? new Date(ev.time).toISOString() : new Date().toISOString();
    const battery = ev.externalPowerSource || ev.batteryLevelUnavailable ? null : (ev.batteryLevel ?? null);
    this.store.run(
      `UPDATE meters SET battery_pct = COALESCE(?, battery_pct), margin = COALESCE(?, margin) WHERE dev_eui = ?`,
      battery,
      ev.margin ?? null,
      info.devEui,
    );
    if (!this.logEvent(info.devEui, 'status', at, ev)) return { ok: true as const, duplicate: true };
    this.emit('device', { devEui: info.devEui, event: 'status', at, batteryPct: battery, margin: ev.margin ?? null });
    return { ok: true as const };
  }

  private logEvent(devEui: string, event: string, time: string | undefined, body: unknown) {
    const dedup = (body as { deduplicationId?: string })?.deduplicationId;
    return this.store.run(
      `INSERT INTO device_events (dev_eui, event, at, body_json, dedup_key) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (dedup_key) DO NOTHING`,
      devEui,
      event,
      time ? new Date(time).toISOString() : new Date().toISOString(),
      JSON.stringify(body),
      dedup ? `${dedup}:${event}` : null,
    ).changes > 0;
  }
}

interface StatusEvent {
  time?: string;
  margin?: number;
  externalPowerSource?: boolean;
  batteryLevelUnavailable?: boolean;
  batteryLevel?: number;
}

export class BadEvent extends Error {}
