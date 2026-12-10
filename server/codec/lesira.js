/**
 * ChirpStack codec: Lesira SPM prepaid water meter (device profile "Lesira").
 *
 * Built from the vendor's "Lesira Device Packets" protocol workbook (LesiraNet /
 * LoRa packet definitions). Values are little-endian. "SSE" timestamps count the
 * meter's local wall-clock seconds since 1970 (no time zone), and are returned as
 * "YYYY-MM-DD hh:mm:ss" meter time. Volumes are litres.
 *
 * Uplinks decoded:
 *   5   Ack-Ack                      58  Limit notification
 *   33  Start-up                     59  Midnight 24-hour log (hourly usage)
 *   37  Installation and transfer    60  Midnight data report (protocol 4-6)
 *   61  Live data report (4-6)       63  6 months totalizers
 *   65  Alarm packet (protocol 3)    66  Burst / leak alarm (long)
 *   119 Weekly data report (5, 6)    225 2-min come-back packet (protocol 0, 1, 6, 7, 8)
 * Anything else (other ports or protocol versions) is returned as raw data.
 *
 * Compressed numbers (workbook "6-2" and "10-2" values): value = mantissa * 10^exponent,
 * with a 2-bit exponent above a 6-bit (1 byte) or 10-bit (12 bits, two per 3 bytes) mantissa.
 *
 * Also returns the dashboard's normalised names: register_l, credit_l (volumetric
 * prepaid mode only), battery_pct, temperature_c, valve, meterTime, and alarm flags
 * (burst, leak, magnetic, low_battery, tamper).
 */

var LESIRA_PORTS = {
  0: 'MAC commands', 5: 'Ack-Ack', 33: 'Start-up', 37: 'Installation', 58: 'Limit notification',
  59: 'Midnight 24-hour log', 60: 'Midnight data', 61: 'Live data', 63: '6 months totalizers',
  65: 'Alarm', 66: 'Burst / leak alarm', 119: 'Weekly data', 225: 'Come back'
};

var LESIRA_MODES = ['Conventional', 'Dispensing', 'Volumetric prepaid', 'Smart conventional', 'Monetary prepaid'];
var LESIRA_INSTALL = ['NA', 'Factory', 'Dispatch', 'Installed'];
var LESIRA_VALVE = ['closed', 'open', 'throttle', 'na'];
var LESIRA_RESTART = { 1: 'Power on reset', 2: 'Brown-out unregulated', 4: 'Brown-out regulated', 8: 'Reset pin', 16: 'Watchdog', 32: 'Lockup', 64: 'Software reset' };

// Alarm flag bits shared by ports 65 and 225.
var LESIRA_ALARM_BITS = [
  'installationMoved', 'pickupFault', 'burstDetected', 'magneticTamper', 'valveClosedFlow', 'hardwareError',
  'batteryLow', 'tamperResetNeeded', 'hwAccelerometer', 'hwRadioTx', 'hwCapacitiveTouch', 'hwValveTiming',
  'flatBattery', 'batteryNoValvePoint'
];

function lsHex(b) {
  var s = '';
  for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + (b[i] & 0xFF).toString(16);
  return s;
}
function lsU16(b, o) { return b[o] | (b[o + 1] << 8); }
function lsU24(b, o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16); }
function lsU32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 16777216; }
function lsPad(n) { return (n < 10 ? '0' : '') + n; }

// Meter-local seconds since 1970 -> "YYYY-MM-DD hh:mm:ss" (read as wall-clock time).
function lsTime(sse) {
  var d = new Date(sse * 1000);
  if (isNaN(d.getTime()) || sse === 0 || sse === 0xFFFFFFFF) return null;
  return d.getUTCFullYear() + '-' + lsPad(d.getUTCMonth() + 1) + '-' + lsPad(d.getUTCDate()) + ' ' +
    lsPad(d.getUTCHours()) + ':' + lsPad(d.getUTCMinutes()) + ':' + lsPad(d.getUTCSeconds());
}

// 6-2 compressed byte: bits 7-6 exponent, bits 5-0 mantissa.
function ls62(byte) { return (byte & 0x3F) * Math.pow(10, (byte >> 6) & 0x03); }
// Two 10-2 values in 3 bytes: high 12 bits and low 12 bits, each exponent(2) + mantissa(10).
function ls102(b, o) {
  var v = lsU24(b, o);
  var hi = (v >> 12) & 0xFFF, lo = v & 0xFFF;
  return { high: (hi & 0x3FF) * Math.pow(10, (hi >> 10) & 3), low: (lo & 0x3FF) * Math.pow(10, (lo >> 10) & 3) };
}

// Byte 1 status header used by most uplinks.
function lsHeader(byte, out) {
  out.deviceType = (byte & 0x80) ? 'SPM' : 'WMU';
  out.getSet = (byte & 0x40) ? 'get' : 'set';
  out.moreData = (byte & 0x20) ? 1 : 0;
  out.triggerType = (byte & 0x10) ? 'forced by user' : 'normal';
  out.valveState = LESIRA_VALVE[(byte >> 2) & 3];
  out.installationState = LESIRA_INSTALL[byte & 3];
  if (out.valveState === 'open' || out.valveState === 'closed') out.valve = out.valveState;
}

// Credit field (3 bytes): mode(3) sign(1) exponent(2) mantissa(18).
function lsCredit(b, o, out) {
  var v = lsU24(b, o);
  var mode = (v >> 21) & 7;
  var value = (v & 0x3FFFF) * Math.pow(10, (v >> 18) & 3) * ((v >> 20) & 1 ? -1 : 1);
  out.creditMode = LESIRA_MODES[mode] || 'Mode ' + mode;
  out.creditValue = value;
  if (mode === 2) out.credit_l = value; // volumetric prepaid: litres
}

function lsAlarmFlags(flags, out) {
  for (var i = 0; i < LESIRA_ALARM_BITS.length; i++) out[LESIRA_ALARM_BITS[i]] = (flags >> i) & 1;
  // Dashboard alarm names.
  if ((flags >> 2) & 1) out.burst = true;
  if ((flags >> 3) & 1) out.magnetic = true;
  if ((flags >> 6) & 1 || (flags >> 12) & 1) out.low_battery = true;
  if ((flags >> 0) & 1 || (flags >> 7) & 1) out.tamper = true;
}

function lsDataReport(b, out, live) {
  out.protocolVersion = b[0];
  lsHeader(b[1], out);
  lsCredit(b, 2, out);
  // Live reports carry the meter clock; midnight reports carry the 23:59:59 stamp
  // of the day they close, which is not the current clock.
  if (live) out.meterTime = lsTime(lsU32(b, 5));
  else out.readingTime = lsTime(lsU32(b, 5));
  out.totalizer = lsU32(b, 9);
  out.register_l = out.totalizer;
  out.leakTotalizer = lsU32(b, 13);
  out.leakToday = ls62(b[17]);
  out.leakYesterday = ls62(b[18]);
  var u1 = ls102(b, 19), u2 = ls102(b, 22);
  out.usageYesterday = u1.high;   // usage for the day before the report day
  out.usageDayBefore = u1.low;    // usage for the day before that
  out.freeBasicWaterLeft = u2.high;
  out.usageToday = u2.low;        // usage on the report day (live: so far)
  out.battery_pct = b[25] & 0x7F;
  out.deviceFault = (b[25] & 0x80) ? 1 : 0;
  out.temperature_c = b[26] > 127 ? b[26] - 256 : b[26];
  out.reading_type = live ? 'live' : 'midnight';
}

function lsDecode(port, b, out, warnings) {
  switch (port) {
    case 60:
    case 61:
      if (b.length === 27 && b[0] >= 4 && b[0] <= 6) { lsDataReport(b, out, port === 61); return true; }
      warnings.push('data report: protocol ' + b[0] + ' / ' + b.length + ' bytes not supported');
      return false;
    case 119:
      if ((b[0] === 5 && b.length >= 35) || (b[0] === 6 && b.length >= 37)) {
        out.protocolVersion = b[0];
        out.meterTime = lsTime(lsU32(b, 1));
        out.mcuSerial = lsHex(b.slice(5, 13).reverse()).toUpperCase();
        out.hardwareVersion = b[13];
        out.firmwareVersion = b[14];
        out.firmwareRevision = b[15];
        out.firmwareSubversion = b[16];
        out.lastRestart = LESIRA_RESTART[b[17]] || 'code ' + b[17];
        out.compileTime = lsTime(lsU32(b, 18));
        out.valveSwitchCount = ls62(b[22]);
        out.valveOpenCount = ls62(b[23]);
        out.touchWakeUps = ls62(b[24]);
        var f = ls102(b, 25), r = ls102(b, 28);
        out.fskValidReceives = f.high;
        out.fskTransmits = f.low;
        out.iotUplinks = r.high;
        out.rfWakeUps = r.low;
        out.reprogramCount = b[31];
        out.battery_mv = b[32] * 40;
        out.batteryUnderload_mv = b[33] * 40;
        out.battery_v = out.battery_mv / 1000;
        out.temperature_c = b[34] > 127 ? b[34] - 256 : b[34];
        if (b[0] === 6) out.userPort5Uplinks = lsU16(b, 35);
        return true;
      }
      warnings.push('weekly report: protocol ' + b[0] + ' / ' + b.length + ' bytes not supported');
      return false;
    case 65:
      if (b[0] === 3 && b.length >= 20) {
        out.protocolVersion = 3;
        lsHeader(b[1], out);
        out.alarmCount = lsU16(b, 2);
        out.alarmTime = lsTime(lsU32(b, 4));
        out.totalizer = lsU32(b, 8);
        out.register_l = out.totalizer;
        out.leakTotalizer = lsU32(b, 12);
        out.alarmFlags = lsU32(b, 16);
        lsAlarmFlags(out.alarmFlags, out);
        return true;
      }
      warnings.push('alarm packet: protocol ' + b[0] + ' not supported');
      return false;
    case 225:
      // 2-minute come-back packet: alarm flags, then (protocol >= 1) a protocol byte.
      if (b.length < 4) { warnings.push('come-back packet: ' + b.length + ' bytes not supported'); return false; }
      out.alarmFlags = lsU32(b, 0);
      lsAlarmFlags(out.alarmFlags, out);
      if (b.length === 4) { out.protocolVersion = 0; return true; }
      out.protocolVersion = b[4];
      if (b[4] === 1 && b.length >= 7) {
        out.battery_mv = b[5] * 40;
        out.batteryUnderload_mv = b[6] * 40;
        out.battery_v = out.battery_mv / 1000;
      } else if (b[4] === 6 && b.length >= 6) {
        out.firmwareSubversion = String.fromCharCode(b[5]);
      } else if (b[4] >= 7 && b.length >= 10) {
        out.firmwareSubversion = b[5];
        out.debtAdvanceTotal = lsU16(b, 6);
        out.debtAdvanceUsed = lsU16(b, 8);
        if (b[4] >= 8 && b.length >= 19) {
          out.externalBattery_pct = b[10];
          out.externalBattery_v = b[11] / 10;
          out.externalHardware = b[12];
          out.externalSoftware = b[13];
          out.externalRevision = b[14];
          out.externalSerial = lsU32(b, 15);
        }
      } else {
        warnings.push('come-back packet: protocol ' + b[4] + ' / ' + b.length + ' bytes, only alarm flags decoded');
      }
      return true;
    case 66:
      if (b.length >= 21) {
        out.protocolVersion = b[0];
        lsHeader(b[1], out);
        out.repeaterAddress = lsU24(b, 2);
        out.limitFlowRate_lph = lsU16(b, 5);
        out.limitFlowTime_s = lsU16(b, 7);
        out.eventStart = lsTime(lsU32(b, 9));
        out.totalizerAtStart = lsU32(b, 13);
        out.volumeSinceStart = lsU32(b, 17);
        if (b.length >= 27) {
          out.minFlowRate_dlph = lsU16(b, 21);
          out.leakTotalizer = lsU32(b, 23);
          out.alarmType = 'leak / burst';
          out.leak = true;
        } else {
          out.alarmType = 'burst';
          out.burst = true;
        }
        return true;
      }
      warnings.push('burst/leak alarm: ' + b.length + ' bytes not supported');
      return false;
    case 59:
      if (b.length >= 25) {
        out.protocolVersion = b[0];
        var hours = [];
        for (var h = 0; h < 24; h++) hours.push(ls62(b[1 + h]));
        out.hourlyUsage = hours; // [0] = the hour before midnight, going backwards
        out.dayUsage = hours.reduce(function (a, c) { return a + c; }, 0);
        return true;
      }
      return false;
    case 63:
      if (b.length >= 29) {
        out.protocolVersion = b[0];
        out.readingTime = lsTime(lsU32(b, 1));
        var months = [];
        for (var m = 0; m < 6; m++) months.push(lsU32(b, 5 + m * 4));
        out.monthTotalizers = months; // [0] = latest month
        out.totalizer = months[0];
        out.register_l = months[0];
        return true;
      }
      return false;
    case 58:
      if (b.length >= 10) {
        out.totalizer = lsU32(b, 0);
        out.register_l = out.totalizer;
        out.dailyLimitRemaining = lsU24(b, 4);
        out.monthlyLimitRemaining = lsU24(b, 7);
        return true;
      }
      return false;
    case 37:
      if (b.length >= 12) {
        out.oldSerial = lsU32(b, 1);
        out.oldTotalizer = lsU24(b, 5);
        out.installTotalizer = lsU24(b, 8);
        out.register_l = out.installTotalizer;
        out.battery_pct = b[11];
        return true;
      }
      return false;
    case 5:
      if (b.length >= 2) {
        out.ackType = b[0];
        out.originalPort = b[1];
        if (b.length > 2) out.ackData = lsHex(b.slice(2));
        return true;
      }
      return false;
    case 33:
      if (b.length >= 41) {
        out.protocolVersion = b[0];
        lsHeader(b[1], out);
        out.hardwareFeatureSet = b[2];
        out.softwareFeatureSet = b[3];
        out.softwareVersion = b[4];
        out.mcuSerial = lsHex(b.slice(5, 13).reverse()).toUpperCase();
        out.valveOpenTime_ms = b[14];
        out.valveCloseTime_ms = b[16];
        var cd = '', ct = '';
        for (var i = 20; i < 31; i++) cd += String.fromCharCode(b[i]);
        for (var j = 31; j < 39; j++) ct += String.fromCharCode(b[j]);
        out.compiled = (cd + ' ' + ct).replace(/[^\x20-\x7E]/g, '').trim();
        out.underloadVoltage_mv = lsU16(b, 39);
        return true;
      }
      return false;
    default:
      return false;
  }
}

function decodeUplink(input) {
  var bytes = (input && input.bytes) || [];
  var fPort = input && input.fPort;
  var warnings = [];
  var out = { model: 'lesira', fPort: fPort, portLabel: LESIRA_PORTS[fPort] || 'Port ' + fPort };
  var ok = false;
  try {
    ok = lsDecode(fPort, bytes, out, warnings);
  } catch (e) {
    warnings.push('decode failed: ' + e);
    ok = false;
  }
  out.decoded = ok;
  out.rawHex = lsHex(bytes);
  out.length = bytes.length;
  return { data: out, warnings: warnings };
}

// Downlinks: raw frames, or a time set (port 1, meter-local wall-clock time).
//   { "hex": "...", "fPort": n }
//   { "timeSet": "2026-12-10 14:30:00" }   (local time for the meter)
function encodeDownlink(input) {
  var d = (input && input.data) || {};
  if (typeof d.hex === 'string' && /^([0-9a-fA-F]{2})*$/.test(d.hex)) {
    var out = [];
    for (var i = 0; i < d.hex.length; i += 2) out.push(parseInt(d.hex.substr(i, 2), 16));
    return { bytes: out, fPort: d.fPort || input.fPort };
  }
  if (typeof d.timeSet === 'string') {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(d.timeSet);
    if (!m) return { errors: ['timeSet must be "YYYY-MM-DD hh:mm:ss" (meter local time)'] };
    var sse = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000;
    return { bytes: [sse & 0xFF, (sse >> 8) & 0xFF, (sse >> 16) & 0xFF, (sse >>> 24) & 0xFF], fPort: 1 };
  }
  return { errors: ['send {"hex": "...", "fPort": n} or {"timeSet": "YYYY-MM-DD hh:mm:ss"}'] };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { decodeUplink: decodeUplink, encodeDownlink: encodeDownlink };
}
