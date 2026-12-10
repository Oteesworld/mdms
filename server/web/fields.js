// What each decoded meter field means, from the SH Meters STS Ultrasonic Water
// Meter user manual (V1.03A) and the vendor's C7 protocol decoder.
// page = the meter display page (P-0 ... P-D) that shows the same value.
// flag = a 0/1 status bit, shown as Yes/No; alarm = a flag that raises an alarm.

export const FIELDS = {
  // --- readings (meter display pages) ---
  totalFlow: { label: 'Total meter reading', unit: 'm³', page: 'P-0', help: 'Cumulative forward volume through the meter.' },
  currentFlow: { label: 'Instantaneous flow', unit: 'm³/h', page: 'P-1', help: 'Flow rate at the time of the reading.' },
  credit_l: { label: 'Remaining water credit', unit: 'L', page: 'P-2', help: 'Purchased minus consumed water. The meter shows it in m³; negative means overdraft.' },
  totalConsumption: { label: 'Total water consumed (prepaid)', unit: 'm³', page: 'P-3', help: 'Water used against purchased credit.' },
  totalPurchase: { label: 'Total water purchased', unit: 'm³', page: 'P-4', help: 'Sum of all STS tokens loaded into the meter.' },
  latestRecharge: { label: 'Latest recharge', unit: 'm³', page: 'P-5', help: 'Volume added by the most recent token.' },
  hoardingAmount: { label: 'Accumulated water limit', unit: 'm³', page: 'P-7', help: 'Most credit the meter will hold; a token that would exceed it is refused with "Overflow".' },
  warningWater: { label: 'Low-credit alarm volume', unit: 'm³', page: 'P-8', help: 'The meter warns when remaining credit drops to this volume.' },
  creditWater: { label: 'Overdraft limit', unit: 'm³', page: 'P-9', help: 'How far below zero credit the meter keeps supplying before closing the valve.' },
  waterTemperature: { label: 'Water temperature', unit: '°C', page: 'P-A' },
  voltageRtu: { label: 'Battery voltage (RTU)', unit: 'V', page: 'P-B', help: 'Built-in lithium battery, as shown on display page P-B ("r" = RTU).' },
  voltage: { label: 'Meter voltage', unit: 'V', help: 'The manual\'s "Voltage" reading (its "Vol-RTU" is P-B). Shown as the battery until a data report brings P-B.' },
  meterTime: { label: 'Meter clock', page: 'P-C / P-D', help: "The meter's own date and time (no time zone). Set it in SQCOMM > ParaSet > Time." },
  totalFlowReverse: { label: 'Total reverse volume', unit: 'm³', help: 'Water that flowed backwards through the meter.' },
  currentFlowReverse: { label: 'Reverse flow rate', unit: 'm³/h' },
  hourlyConsumption: { label: 'Consumption this hour', unit: 'm³' },

  // --- valve ---
  valve: { label: 'Valve', help: 'Built-in motorised ball valve: closes on zero credit (after overdraft), alarms or a platform command.' },
  valveState: { label: 'Valve code', help: '1 = open, 0 = closed, 2 = unknown/moving.' },
  motorStatus: { label: 'Valve motor state', help: 'Vendor motor state code.' },

  // --- alarm and status bits (LCD icons) ---
  leakageStatus: { label: 'Leak detected', flag: true, alarm: true, help: 'Continuous small flow over the leak detection period (set in SQCOMM).' },
  burstAnalysis: { label: 'Pipe burst detected', flag: true, alarm: true, help: 'Flow above the burst threshold for the burst period.' },
  magneticAttackStatus: { label: 'Magnetic attack', flag: true, alarm: true, help: 'A magnet was held against the meter (tamper).' },
  voltageStatus: { label: 'Low battery voltage', flag: true, alarm: true },
  emptyPipe: { label: 'Empty pipe', flag: true, help: 'No water in the pipe at the sensor.' },
  valveStatus: { label: 'Valve alarm bit', flag: true, help: 'Vendor valve status bit.' },
  flowStatus: { label: 'Flow status bit', flag: true },
  openStatus: { label: 'Open status bit', flag: true },
  actuatorStatus: { label: 'Actuator status bit', flag: true },
  counterStatus: { label: 'Counter status bit', flag: true },
  netStatus: { label: 'Network status bit', flag: true },
  realtimeInfoFlag: { label: 'Real-time report', flag: true, help: 'Set when the report was triggered on demand rather than on schedule.' },
  isStatusValid: { label: 'Status valid bit', flag: true },

  // --- configuration echoed by the meter ---
  reportInterval: { label: 'Report interval code' },
  leakThreshold: { label: 'Leak threshold', unit: 'm³/h' },
  burstThreshold: { label: 'Burst threshold', unit: 'm³/h' },
  leakBurstInterval: { label: 'Leak/burst detection period' },
  signalStrength: { label: 'Signal (meter-reported)' },
  version: { label: 'Firmware version' },
  tamperRecord: { label: 'Tamper record' },

  // --- Honeywell (vendor codec, spec V0.1.12) ---
  timestamp: { label: 'Report time (local)', help: 'End of the reporting period, in the time zone set by the device variable "timezone".' },
  cycleType: { label: 'Reporting period' },
  currentReading: { label: 'Total reading (raw)', help: 'Units of 0.1 L, as the codec documents for top-ups; confirm against the meter display.' },
  reverseFlow: { label: 'Reverse flow (raw)', help: 'Units of 0.1 L.' },
  remainingBalance: { label: 'Remaining balance (raw)', help: 'Prepaid water left, units of 0.1 L. Shown as credit in litres.' },
  waterPressure: { label: 'Water pressure' },
  communicationBoardVoltage: { label: 'Battery voltage (communication board)', unit: 'V' },
  meterBoardVoltage: { label: 'Battery voltage (meter board)', unit: 'V' },
  valve_open_pct: { label: 'Valve opening', unit: '%' },
  valve_state: { label: 'Valve state (vendor)', help: 'openPercentage, plus fault / leakFault when the meter reports them.' },
  usage_history: { label: 'Previous periods' },
  dailyAnomaly: { label: 'Daily usage anomaly', flag: true, alarm: true },
  sustainedHighFlow: { label: 'Sustained high flow', flag: true, alarm: true },
  sustainedLowFlow: { label: 'Sustained low flow (possible leak)', flag: true, alarm: true },
  reverseFlowDetected: { label: 'Reverse flow', flag: true, alarm: true },
  highPressure: { label: 'High pressure', flag: true },
  lowPressure: { label: 'Low pressure', flag: true, help: 'Expected while no water is connected.' },
  pressureSensorFault: { label: 'Pressure sensor fault', flag: true, alarm: true },
  lowVoltageLevel1: { label: 'Low voltage (level 1)', flag: true, alarm: true },
  lowVoltageLevel2: { label: 'Low voltage (level 2)', flag: true, alarm: true },
  meterRemoved: { label: 'Meter removed', flag: true, alarm: true },
  highTemperature: { label: 'High temperature', flag: true },
  lowTemperature: { label: 'Low temperature', flag: true },
  temperatureSensorFault: { label: 'Temperature sensor fault', flag: true, alarm: true },
  internalOverheat: { label: 'Internal overheat', flag: true, alarm: true },
  internalTempFault: { label: 'Internal temperature fault', flag: true, alarm: true },
  meterCommFault: { label: 'Meter communication fault', flag: true, alarm: true },
  meterLowVoltageL1: { label: 'Meter low voltage (level 1)', flag: true, alarm: true },
  meterLowVoltageL2: { label: 'Meter low voltage (level 2)', flag: true, alarm: true },
  meterDataTamper: { label: 'Meter data tamper', flag: true, alarm: true },
  lowBalance: { label: 'Low balance', flag: true, alarm: true },
  bubble: { label: 'Air bubbles', flag: true },
  magneticInterference: { label: 'Magnetic interference', flag: true, alarm: true },
  severeReverseFlow: { label: 'Severe reverse flow', flag: true, alarm: true },
  softwareVersion: { label: 'Software version' },
  hardwareVersion: { label: 'Hardware version' },
  meterBoardVersion: { label: 'Meter board version' },
  alarmId: { label: 'Alarm ID' },
  token: { label: 'Token' },
  topupAmount: { label: 'Top-up amount (raw)', help: 'Units of 0.1 L.' },

  // --- Kalahari (SH platform C7 codec) ---
  voltage: { label: 'Meter voltage', unit: 'V' },
  batteryVoltageStatus: { label: 'Low battery voltage', flag: true, alarm: true },
  openCoverStatus: { label: 'Cover opened', flag: true },
  valveStatusBit: { label: 'Valve (status bit)', help: 'Open/Closed as the SH platform reads status bit 6.' },
  netStatus: { label: 'Network type' },
  downC7: { label: 'Time-sync downlink (prepared)', help: 'Frame the codec prepares to set the meter clock to the network server\'s time. Not sent automatically; note the server clock is UTC.' },
  codec_error: { label: 'Codec message' },

  // --- Lesira (LesiraNet packets) ---
  totalizer: { label: 'Totalizer', unit: 'L' },
  leakTotalizer: { label: 'Leak totalizer', unit: 'L' },
  leakToday: { label: 'Leak today', unit: 'L' },
  leakYesterday: { label: 'Leak yesterday', unit: 'L' },
  usageToday: { label: 'Usage today (report day)', unit: 'L' },
  usageYesterday: { label: 'Usage yesterday', unit: 'L' },
  usageDayBefore: { label: 'Usage day before', unit: 'L' },
  freeBasicWaterLeft: { label: 'Free basic water left', unit: 'L' },
  creditMode: { label: 'Credit mode', help: 'Conventional (billed), Dispensing, Volumetric prepaid (litres), Smart conventional or Monetary prepaid.' },
  creditValue: { label: 'Credit', help: 'Litres in volumetric prepaid mode; money units in monetary prepaid mode.' },
  valveState: { label: 'Valve state' },
  installationState: { label: 'Installation state' },
  deviceType: { label: 'Device type' },
  triggerType: { label: 'Trigger' },
  battery_pct: { label: 'Battery', unit: '%' },
  battery_mv: { label: 'Battery', unit: 'mV' },
  batteryUnderload_mv: { label: 'Battery under load', unit: 'mV' },
  deviceFault: { label: 'Device fault', flag: true, alarm: true },
  lastRestart: { label: 'Last restart reason' },
  firmwareVersion: { label: 'Firmware version' },
  firmwareRevision: { label: 'Firmware revision' },
  mcuSerial: { label: 'MCU serial' },
  valveSwitchCount: { label: 'Valve switches' },
  valveOpenCount: { label: 'Valve opens' },
  iotUplinks: { label: 'LoRaWAN uplinks sent' },
  alarmCount: { label: 'Alarm events (lifetime)' },
  alarmTime: { label: 'Latest alarm time' },
  readingTime: { label: 'Report time (meter clock)', help: 'The meter-local time the report closes, e.g. 23:59:59 for a midnight report. Midnight readings are stored at this time.' },
  debtAdvanceTotal: { label: 'Debt advance total' },
  debtAdvanceUsed: { label: 'Debt advance used' },
  firmwareSubversion: { label: 'Firmware subversion' },
  externalBattery_pct: { label: 'External valve battery', unit: '%' },
  externalBattery_v: { label: 'External valve battery', unit: 'V' },
  externalSerial: { label: 'External device serial' },
  burstDetected: { label: 'Burst detected', flag: true, alarm: true },
  magneticTamper: { label: 'Magnetic tamper', flag: true, alarm: true },
  valveClosedFlow: { label: 'Flow with valve closed', flag: true, alarm: true },
  batteryLow: { label: 'Battery low', flag: true, alarm: true },
  flatBattery: { label: 'Flat battery', flag: true, alarm: true },
  hardwareError: { label: 'Hardware error', flag: true, alarm: true },
  installationMoved: { label: 'Moved from installation orientation', flag: true, alarm: true },
  hourlyUsage: { label: 'Hourly usage (24 h, latest first)', unit: 'L' },
  dayUsage: { label: 'Day usage', unit: 'L' },
  monthTotalizers: { label: 'Monthly totalizers (latest first)', unit: 'L' },
  portLabel: { label: 'Message' },

  // --- frame ---
  address: { label: 'Meter address', help: 'Printed on the meter label as ADDR; also used to bind the CIU keypad and to address STS tokens.' },
  function_code: { label: 'Message type', help: '0xC7 = data report, 0xC2 = status, 0xC8 = token (downlink).' },
  crc_ok: { label: 'Checksum OK', flag: true },
  record_count: { label: 'Hourly records in this report' },
  history: { label: 'Older hourly records' },

  // --- C2 status frame: provisional split, not confirmed by the vendor ---
  c2_unconfirmed: { label: 'Some status fields unconfirmed', flag: true },
  c2_a: { label: 'Total reading, raw (0.1 m³ units)', help: 'Confirmed against the display: 197 = P-0 19.7 m³.' },
  c2_b: { label: 'Status field B (unconfirmed)' },
  c2_c_bcd: { label: 'Meter voltage, raw', unit: 'V', help: 'Matches the manual\'s "Voltage" column (3.65 V). Display P-B (RTU battery) read 3.70 V.' },
  c2_d_bcd: { label: 'Status field D (unconfirmed)' },
  c2_flags: { label: 'Status flags (unconfirmed)' },
  c2_rest_hex: { label: 'Status bytes (unconfirmed)' },
};

// Normalised copies of vendor fields: hidden in the field list to avoid showing a value twice.
export const DUPLICATES = new Set(['register_l', 'flow_lph', 'battery_v', 'temperature_c', 'leak', 'burst', 'magnetic', 'low_battery']);

/** Format one field for display: { label, value, page, help, raw }. */
export function describe(key, value) {
  const f = FIELDS[key] ?? { label: key };
  let text;
  if (key === 'history' && Array.isArray(value)) text = `${value.length} record${value.length === 1 ? '' : 's'}`;
  else if (f.flag) text = value === 1 || value === true ? 'Yes' : value === 0 || value === false ? 'No' : String(value);
  else if (key === 'valve') text = value === 'open' ? 'Open' : value === 'closed' ? 'Closed' : String(value);
  else if (typeof value === 'number' && f.unit) text = `${value.toLocaleString('en-BW', { maximumFractionDigits: 3 })} ${f.unit}`;
  else text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return { label: f.label, value: text, page: f.page ?? '', help: f.help ?? '', alarm: Boolean(f.alarm && (value === 1 || value === true)), known: key in FIELDS };
}
