// The meter models this MDMS knows, each with its own ChirpStack device profile and
// payload codec. All share one tenant, one application and the same gateways.

export type ModelKey = 'sh' | 'kalahari' | 'honeywell' | 'lesira';

/**
 * One line of a meter's display panel. `key` is a field of the decoded object; the
 * latest value of it from any message is kept per meter (meters.state_json).
 */
export interface DisplayParam {
  page?: string; // display page on the meter (P-0 ... P-D)
  label: string;
  key: string;
  unit?: string;
  scale?: number; // multiply the stored value (e.g. litres -> m3)
  decimals?: number;
  part?: 'date' | 'time'; // split a "YYYY-MM-DD hh:mm:ss" value
}

/** SH / Kalahari display pages, from the SH Meters manual (V1.03A). */
const SH_PAGES: DisplayParam[] = [
  { page: 'P-0', label: 'Total meter reading', key: 'totalFlow', unit: 'm³', decimals: 3 },
  { page: 'P-1', label: 'Instantaneous flow rate', key: 'currentFlow', unit: 'm³/h', decimals: 3 },
  { page: 'P-2', label: 'Remaining water volume', key: 'credit_l', unit: 'm³', scale: 0.001, decimals: 3 },
  { page: 'P-3', label: 'Total water consumption', key: 'totalConsumption', unit: 'm³', decimals: 3 },
  { page: 'P-4', label: 'Total purchased water volume', key: 'totalPurchase', unit: 'm³', decimals: 3 },
  { page: 'P-5', label: 'Latest recharge volume', key: 'latestRecharge', unit: 'm³', decimals: 3 },
  { page: 'P-6', label: 'Maximum recharge limit', key: 'maxRecharge', unit: 'm³', decimals: 3 },
  { page: 'P-7', label: 'Accumulated water limit', key: 'hoardingAmount', unit: 'm³', decimals: 3 },
  { page: 'P-8', label: 'Alarm water volume', key: 'warningWater', unit: 'm³', decimals: 3 },
  { page: 'P-9', label: 'Overdraft limit', key: 'creditWater', unit: 'm³', decimals: 3 },
  { page: 'P-A', label: 'Temperature', key: 'waterTemperature', unit: '°C', decimals: 2 },
  { page: 'P-B', label: 'Battery voltage', key: 'voltageRtu', unit: 'V', decimals: 2 },
  { page: 'P-C', label: 'Date', key: 'meterTime', part: 'date' },
  { page: 'P-D', label: 'Time', key: 'meterTime', part: 'time' },
];

export interface MeterModel {
  key: ModelKey;
  label: string;
  /** ChirpStack device profile name. */
  profileName: string;
  description: string;
  /** Codec files under codec/, concatenated in order into one ChirpStack script. */
  codecFiles: string[];
  /** Expected uplink interval in seconds (ChirpStack marks a device inactive after it). */
  uplinkIntervalS: number;
  /** Labels for fPorts, when the codec doesn't provide them. */
  portLabels?: Record<number, string>;
  /**
   * ChirpStack device variables the codec reads (set on import and on set-model).
   * tzOffsetMin is the dashboard TIME_ZONE's UTC offset in minutes (GMT+2 = 120).
   */
  variables?: (tzOffsetMin: number) => Record<string, string>;
  /** The meter's display / key parameters, in order. */
  display: DisplayParam[];
}

export const MODELS: Record<ModelKey, MeterModel> = {
  sh: {
    key: 'sh',
    label: 'SH Meters',
    profileName: 'SH Meters (EU868 OTAA)',
    description: 'SH Meters STS ultrasonic water meter (SH-L-EU868). C2 status frames every 4 h on fPort 2, C7 data reports after key code 11111. Codec: server/codec/lib/sh-frame.js + server/codec/sh-meters.js.',
    codecFiles: ['lib/sh-frame.js', 'sh-meters.js'],
    uplinkIntervalS: 4 * 3600,
    display: SH_PAGES,
  },
  kalahari: {
    key: 'kalahari',
    label: 'Kalahari',
    profileName: 'Kalahari (EU868 OTAA)',
    description: 'Kalahari prepaid ultrasonic water meter. SH platform C7 codec (ported from ProtocolC7ParserImpl): TLV data reports on fPort 2, fPort 223 link messages. Codec: server/codec/kalahari.js + kalahari-wrapper.js (returns data, not errors, for non-C7 frames).',
    codecFiles: ['kalahari.js', 'kalahari-wrapper.js'],
    uplinkIntervalS: 4 * 3600,
    display: SH_PAGES,
    portLabels: { 0: 'MAC commands', 2: 'Meter frame', 223: 'Link message' },
  },
  honeywell: {
    key: 'honeywell',
    label: 'Honeywell',
    profileName: 'Honeywell (EU868 OTAA)',
    description: "Honeywell LoRaWAN water meter. Vendor (Milesight) codec v2.1.1, spec V0.1.12: daily report on fPort 10, readings 11/12, token records 13, version 121, alarm 122, token event 123, command replies 201 (downlinks on 201). Device variable 'timezone' = UTC offset in 15 min units. Codec: server/codec/honeywell.js.",
    codecFiles: ['honeywell.js'],
    uplinkIntervalS: 24 * 3600,
    display: [
      { label: 'Total reading', key: 'totalFlow', unit: 'm³', decimals: 3 },
      { label: 'Reverse flow (raw, 0.1 L)', key: 'reverseFlow' },
      { label: 'Remaining balance', key: 'credit_l', unit: 'm³', scale: 0.001, decimals: 3 },
      { label: 'Water temperature', key: 'waterTemperature', unit: '°C', decimals: 2 },
      { label: 'Water pressure', key: 'waterPressure' },
      { label: 'Battery (communication board)', key: 'communicationBoardVoltage', unit: 'V', decimals: 2 },
      { label: 'Battery (meter board)', key: 'meterBoardVoltage', unit: 'V', decimals: 2 },
      { label: 'Valve opening', key: 'valve_open_pct', unit: '%' },
      { label: 'Report time (local)', key: 'timestamp' },
    ],
    portLabels: {
      0: 'MAC commands',
      10: 'Daily report',
      11: 'Forward readings',
      12: 'Reverse readings',
      13: 'Token records',
      121: 'Versions',
      122: 'Alarm event',
      123: 'Token event',
      201: 'Command reply',
    },
    // The codec renders its timestamps in local time: timezone in units of 15 minutes.
    variables: (tzOffsetMin) => ({ timezone: String(Math.round(tzOffsetMin / 15)) }),
  },
  lesira: {
    key: 'lesira',
    label: 'Lesira',
    profileName: 'Lesira',
    description: 'Lesira SPM prepaid water meter (LesiraNet protocol). Codec built from the vendor packet workbook: data reports 60/61, weekly 119, alarms 65/66/225, logs 59/63, limits 58, install 37, ack 5, start-up 33. Codec: server/codec/lesira.js.',
    codecFiles: ['lesira.js'],
    uplinkIntervalS: 24 * 3600,
    portLabels: {
      0: 'MAC commands', 5: 'Ack-Ack', 33: 'Start-up', 37: 'Installation', 58: 'Limit notification',
      59: 'Midnight 24-hour log', 60: 'Midnight data', 61: 'Live data', 63: '6 months totalizers',
      65: 'Alarm', 66: 'Burst / leak alarm', 119: 'Weekly data', 225: 'Come back',
    },
    display: [
      { label: 'Totalizer', key: 'totalizer', unit: 'L' },
      { label: 'Usage today', key: 'usageToday', unit: 'L' },
      { label: 'Usage yesterday', key: 'usageYesterday', unit: 'L' },
      { label: 'Usage day before', key: 'usageDayBefore', unit: 'L' },
      { label: 'Credit mode', key: 'creditMode' },
      { label: 'Credit', key: 'creditValue' },
      { label: 'Free basic water left', key: 'freeBasicWaterLeft', unit: 'L' },
      { label: 'Leak totalizer', key: 'leakTotalizer', unit: 'L' },
      { label: 'Valve', key: 'valveState' },
      { label: 'Installation state', key: 'installationState' },
      { label: 'Battery', key: 'battery_pct', unit: '%' },
      { label: 'Battery voltage (weekly)', key: 'battery_v', unit: 'V', decimals: 2 },
      { label: 'Temperature', key: 'temperature_c', unit: '°C' },
      { label: 'Meter clock', key: 'meterTime' },
    ],
  },
};

/**
 * The single profile every meter was on before models were split. It says nothing
 * about the model, so events under it decode by frame shape (see decode.ts).
 */
export const LEGACY_PROFILE_NAME = 'Amplified IoT Water Meter (EU868 OTAA)';

export function modelForProfile(profileName: string | undefined | null): ModelKey | null {
  if (!profileName) return null;
  for (const m of Object.values(MODELS)) if (m.profileName === profileName) return m.key;
  return null;
}

export function parseModel(v: string | undefined | null): ModelKey | null {
  const k = String(v ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (['sh', 'shmeter', 'shmeters'].includes(k)) return 'sh';
  if (k === 'kalahari') return 'kalahari';
  if (['honeywell', 'hw'].includes(k)) return 'honeywell';
  if (k === 'lesira') return 'lesira';
  return null;
}
