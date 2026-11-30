/**
 * C7 uplink codec (TLV style, multi-packet).
 * Ported from the water platform: ProtocolC7ParserImpl.parse() + ProtocolField enum.
 *
 * Frame layout: 68 [LEN] [ADDR(5)] C7 [SEGMENTS...] [CRC8] 16
 *   - LEN == 0xFF means long frame: the length field occupies 2 bytes.
 *   - Each segment: control byte = [dot(2 bits, decimal places) | command(6 bits)],
 *     followed by a fixed number of data bytes defined in C7_FIELDS.
 *   - Command 41 splits the frame into packets; its 1 data byte = hours offset
 *     against the first packet's time.
 *   - Command 62 (token) stops parsing and the platform answers nothing.
 */

// command id -> { name, len, fmt } mirroring the ProtocolField enum
var C7_FIELDS = {
    0:  { name: "paramEnableBit",     len: 8,  fmt: "hex" },
    1:  { name: "packetTime",         len: 6,  fmt: "time" },
    2:  { name: "addressBcd",         len: 5,  fmt: "bcdString" },
    3:  { name: "totalFlow",          len: 4,  fmt: "hexNum" },
    4:  { name: "currentFlow",        len: 3,  fmt: "hexNum" },
    5:  { name: "totalFlowReverse",   len: 4,  fmt: "hexNum" },
    6:  { name: "currentFlowReverse", len: 3,  fmt: "hexNum" },
    7:  { name: "waterTemperature",   len: 2,  fmt: "bcdNum" },
    8:  { name: "voltageMeter",       len: 2,  fmt: "bcdNum" },
    9:  { name: "voltageRTU",         len: 2,  fmt: "bcdNum" },
    10: { name: "deviceStatus",       len: 2,  fmt: "status" },
    11: { name: "hourlyConsumption",  len: 2,  fmt: "hexNum" },
    12: { name: "reportInterval",     len: 3,  fmt: "bcdString" },
    13: { name: "moduleType",         len: 1,  fmt: "bcdNum" },
    14: { name: "directReadParams",   len: 5,  fmt: "hex" },
    15: { name: "leakThreshold",      len: 4,  fmt: "hexNum" },
    16: { name: "burstThreshold",     len: 4,  fmt: "hexNum" },
    17: { name: "leakBurstInterval",  len: 2,  fmt: "bcdNum" },
    18: { name: "funcGmdRmd",         len: 2,  fmt: "bcdNum" },
    19: { name: "runFlagEmf",         len: 2,  fmt: "bcdString" },
    20: { name: "wellNumber",         len: 5,  fmt: "bcdString" },
    21: { name: "valveOvercurrent",   len: 2,  fmt: "hexNum" },
    22: { name: "valveTimeout",       len: 2,  fmt: "hexNum" },
    23: { name: "washCount",          len: 1,  fmt: "hexNum" },
    24: { name: "modbusParams",       len: 20, fmt: "hex" },
    25: { name: "pulseEquivalent",    len: 4,  fmt: "hexNum" },
    26: { name: "simCcid",            len: 10, fmt: "hex" },
    27: { name: "moduleImei",         len: 8,  fmt: "hex" },
    28: { name: "apn",                len: 10, fmt: "ascii" },
    29: { name: "ipAddr",             len: 24, fmt: "ascii" },
    30: { name: "port",               len: 2,  fmt: "hexInt" },
    31: { name: "networkMode",        len: 1,  fmt: "hex" },
    32: { name: "totalConsumption",   len: 4,  fmt: "hexNum" },
    33: { name: "totalPurchase",      len: 4,  fmt: "hexNum" },
    34: { name: "latestRecharge",     len: 4,  fmt: "hexNum" },
    35: { name: "hoardingAmount",     len: 4,  fmt: "hexNum" },
    36: { name: "warningWater",       len: 2,  fmt: "hexNum" },
    37: { name: "creditWater",        len: 2,  fmt: "hexNum" },
    38: { name: "tamperRecord",       len: 1,  fmt: "hex" },
    39: { name: "valveStatus",        len: 1,  fmt: "valve" },
    40: { name: "signalStrength",     len: 1,  fmt: "hex" },
    42: { name: "version",            len: 3,  fmt: "ascii" }
};

/**
 * Decode uplink function
 *
 * @param {object} input
 * @param {number[]} input.bytes Byte array containing the uplink payload
 * @param {number} input.fPort Uplink fPort
 * @param {Record<string, string>} input.variables Configured device variables
 * @returns {{data: object}} Object representing the decoded payload
 */
function decodeUplink(input) {
    var bytes = input.bytes;
    // Basic frame guards
    if (!bytes || bytes.length < 10) return { error: "Frame too short" };
    if (bytes[0] !== 0x68 || bytes[bytes.length - 1] !== 0x16) return { error: "Invalid frame format" };

    // 0xFF marker: length field occupies two bytes on long frames
    var startIndex = 2;
    if (bytes[1] === 0xFF) startIndex = 3;

    // CRC8: same range as the platform's isValidC7() in ShSts.java,
    // i.e. starting from the meter address (index after the length field) up to the CRC byte.
    var crcCalc = calculateCRC8(Array.prototype.slice.call(bytes, startIndex, bytes.length - 2));
    var crcExpected = bytes[bytes.length - 2] & 0xFF;

    var decoded = {};
    decoded.crcExpected = toHex2(crcExpected);
    decoded.crcComputed = toHex2(crcCalc);
    decoded.crcValid = crcCalc === crcExpected;
    var deviceAddress = "";
    for (var i = startIndex; i < startIndex + 5; i++) deviceAddress += toHex2(bytes[i]);
    decoded.deviceAddress = deviceAddress;

    var func = bytes[startIndex + 5];
    decoded.functionCode = "0x" + toHex2(func);
    if (func !== 0xC7) return { error: "Not a C7 frame: 0x" + toHex2(func) };

    var packets = [];
    var current = {};
    var firstPacketTime = null; // time of packet 0, used as the base for command 41 offsets
    var pos = startIndex + 6;   // skip address + function code
    var bodyEnd = bytes.length - 2; // exclude CRC and end byte

    function finishPacket() {
        packets.push(current);
        if (packets.length === 1) firstPacketTime = current._date || null;
        current = {};
    }

    while (pos < bodyEnd) {
        var cmd = bytes[pos++];
        var bm = cmd & 0x3F;            // command id (low 6 bits)
        var dot = (cmd & 0xC0) >>> 6;   // decimal places (high 2 bits)

        // Packet separator: 1 byte = hours to subtract from the first packet's time
        if (bm === 41) {
            if (pos >= bodyEnd) break;
            var hours = bytes[pos++];
            finishPacket();
            if (!firstPacketTime) return { error: "Command 41 seen before any packet time (cmd 1)" };
            var shifted = new Date(firstPacketTime.getTime());
            shifted.setHours(shifted.getHours() - hours);
            current.updateTime = formatDateTime(shifted);
            current._date = shifted;
            continue;
        }

        // Token command: platform stops here and sends no response
        if (bm === 62) {
            decoded.tokenAck = true;
            break;
        }

        var field = C7_FIELDS[bm];
        // Unknown commands consume the control byte only
        if (!field) continue;
        if (bodyEnd - pos < field.len) return { error: "Frame truncated at command " + bm };
        var data = Array.prototype.slice.call(bytes, pos, pos + field.len);
        pos += field.len;

        switch (field.name) {
            case "packetTime": {
                var d = parsePacketTime6(data);
                current.updateTime = formatDateTime(d);
                current._date = d;
                break;
            }
            case "deviceStatus":
                current.statusBits = parseDeviceStatus(data[0], data[1]);
                break;
            case "valveStatus": {
                var v = toHex2(data[0]).toUpperCase();
                current.valveStatus = v === "7E" ? "Open" : (v === "69" ? "Closed" : "Unknown");
                break;
            }
            default:
                current[field.name] = formatFieldValue(field.fmt, data, dot);
        }
    }
    packets.push(current);
    var firstDate = packets.length ? packets[0]._date : null;
    for (var p = 0; p < packets.length; p++) delete packets[p]._date;
    decoded.packets = packets;
    decoded.frameType = decoded.tokenAck ? "C7_token_ack" : "C7_multi_packet";

    // Downlink response, same frame as ShSts.TimeSyncCommandBuilderLoraWan():
    // 68 14 ADDR(5) C8 41 [packet time BCD] 81 [server time BCD] CRC 16, CRC from address to times.
    // decoded.downC7 is the time synchronization command frame.
    // The webhook pushes it immediately when statusBits.realtimeInfoFlag == "1".
    // new Date() should be replaced by your server time (in the meter's organization timezone).
    if (firstDate) {
        var byte1 = timeSyncFrame(deviceAddress, firstDate, new Date());
        decoded.downC7 = uint8ArrayToHex(byte1);
    } else {
        decoded.downC7 = null; // no packet time in the frame, nothing to sync against
    }
    return {
        data: decoded
    };
}

/**
 * Encode downlink function.
 * Mirrors ProtocolC7ParserImpl.aggregateCommands(): wraps already-built TLV segments
 * (time-sync / valve / token / parameter commands) into a 68 [LEN] ADDR C8 PAYLOAD CRC 16 frame.
 *
 * @param {object} input
 * @param {object} input.data input.data.addr: 5-byte hex address, input.data.payloadHex: concatenated TLV segments in hex
 * @returns {{bytes: number[]}} Byte array containing the downlink payload
 */
function encodeDownlink(input) {
    var addrStr = input.data.addr;
    var payload = hexStringToBytesLocal(input.data.payloadHex);
    if (payload.length === 0) return { error: "Empty payload" };

    var addrBytes = hexStringToBytesLocal(addrStr);
    if (addrBytes.length !== 5) return { error: "Invalid address length" };

    var dataLen = addrBytes.length + 1 + payload.length; // addr + function code + payload
    var frame = [];
    frame.push(0x68);
    if (dataLen > 255) {
        // long frame: 0xFF marker + overflow byte
        frame.push(0xFF);
        frame.push((dataLen - 255) & 0xFF);
    } else {
        frame.push(dataLen);
    }
    var crcStart = frame.length;
    for (var i = 0; i < addrBytes.length; i++) frame.push(addrBytes[i]);
    frame.push(0xC8);
    for (var j = 0; j < payload.length; j++) frame.push(payload[j]);
    frame.push(calculateCRC8(frame.slice(crcStart)));
    frame.push(0x16);
    return { bytes: frame };
}

/**
 * Time synchronization frame for a C7 uplink, ported from ShSts.TimeSyncCommandBuilderLoraWan().
 * Layout: 68 14 [ADDR(5)] C8 41 [packet time BCD y m d h mi s] 81 [server time BCD] [CRC8] 16
 * The CRC is calculated from the address up to the server time (20 bytes).
 *
 * @param {string} addrHex 5-byte device address as hex string
 * @param {Date} packetTime time carried by the uplink frame
 * @param {Date} serverTime server time to write into the meter
 * @returns {number[]} downlink frame bytes
 */
function timeSyncFrame(addrHex, packetTime, serverTime) {
    var byteArray = new Array(24).fill(0);
    byteArray[0] = 0x68;
    byteArray[1] = 0x14;

    var addrBytes = hexStringToBytesLocal(addrHex);
    for (var i = 0; i < 5; i++) byteArray[2 + i] = addrBytes[i];

    byteArray[7] = 0xC8; // downlink function code

    // TLV segment 41: command 1 with dot=1, the time found in the uplink packet
    byteArray[8] = 0x41;
    writeBcdTime(byteArray, 9, packetTime);

    // TLV segment 81: command 1 with dot=2, the current server time
    byteArray[15] = 0x81;
    writeBcdTime(byteArray, 16, serverTime);

    byteArray[22] = calculateCRC8(byteArray.slice(2, 22));
    byteArray[23] = 0x16;
    return byteArray;
}

// Six BCD bytes in the same order as Tool.toBcdTime2: year month day hour minute second
function writeBcdTime(target, offset, date) {
    target[offset]     = toBCDByte(date.getFullYear() % 100);
    target[offset + 1] = toBCDByte(date.getMonth() + 1);
    target[offset + 2] = toBCDByte(date.getDate());
    target[offset + 3] = toBCDByte(date.getHours());
    target[offset + 4] = toBCDByte(date.getMinutes());
    target[offset + 5] = toBCDByte(date.getSeconds());
}

// ===== Segment value formatting (mirrors Tool.stsBytesToBigDecimal and friends) =====
function formatFieldValue(fmt, data, dot) {
    switch (fmt) {
        case "hex":
            return uint8ArrayToHex(data);
        case "bcdString":
            return bcdBytesToString(data);
        case "hexNum": // little-endian-free: hex string parsed as integer, then scaled by 10^dot
            return (parseInt(uint8ArrayToHex(data), 16) / Math.pow(10, dot)).toFixed(dot);
        case "bcdNum": // BCD string parsed as decimal, then scaled by 10^dot
            return (parseInt(bcdBytesToString(data), 10) / Math.pow(10, dot)).toFixed(dot);
        case "hexInt":
            return String(parseInt(uint8ArrayToHex(data), 16));
        case "ascii":
            return bytesToText(data);
        default:
            return uint8ArrayToHex(data);
    }
}

// Device status: data[1] carries meter-side bits, data[0] carries analysis/network bits
function parseDeviceStatus(b0, b1) {
    return {
        emptyPipe:            (b1 & 0x01) ? "1" : "0",
        flowStatus:           (b1 & 0x02) ? "1" : "0",
        openCoverStatus:      (b1 & 0x04) ? "1" : "0",
        actuatorStatus:       (b1 & 0x08) ? "1" : "0",
        counterStatus:        (b1 & 0x10) ? "1" : "0",
        batteryVoltageStatus: (b1 & 0x20) ? "1" : "0",
        valveStatus:          (b1 & 0x40) ? "Open" : "Closed",
        magneticAttackStatus: (b1 & 0x80) ? "1" : "0",
        leakageStatus:        (b0 & 0x01) ? "1" : "0",
        burstAnalysis:        (b0 & 0x02) ? "1" : "0",
        netStatus:            (b0 & 0x04) ? "4G" : "2G",
        motorStatus:          String((b0 & 0xF8) >> 3),
        realtimeInfoFlag:     (b0 & 0x40) ? "1" : "0",
        isStatusValid:        (b0 & 0x80) ? "1" : "0"
    };
}

// 6 BCD bytes: year month day hour minute second -> Date (year is 2000-based)
function parsePacketTime6(data) {
    var year   = 2000 + bcdToInt(data[0]);
    var month  = bcdToInt(data[1]);
    var day    = bcdToInt(data[2]);
    var hour   = bcdToInt(data[3]);
    var minute = bcdToInt(data[4]);
    var second = bcdToInt(data[5]);
    return new Date(year, month - 1, day, hour, minute, second);
}

// ===== Helpers =====
function padLeft(str, length, padChar) {
    str = String(str);
    while (str.length < length) str = padChar + str;
    return str;
}
function toHex2(n) { return padLeft((n & 0xFF).toString(16), 2, '0'); }
function bcdToInt(bcd) {
    var high = (bcd >> 4) & 0x0F; // upper 4 bits
    var low = bcd & 0x0F;         // lower 4 bits
    return high * 10 + low;
}
function bcdBytesToString(data) {
    var s = "";
    for (var i = 0; i < data.length; i++) {
        s += String((data[i] >> 4) & 0x0F) + String(data[i] & 0x0F);
    }
    return s;
}
// Mirrors Java Tool.bytesToAscii(): new String(bytes, US_ASCII).trim().
// Bytes above 0x7F become U+FFFD (Java REPLACE action); trim strips leading/trailing chars <= 0x20.
function bytesToText(data) {
    var s = "";
    for (var i = 0; i < data.length; i++) {
        var b = data[i] & 0xFF;
        s += b < 0x80 ? String.fromCharCode(b) : "\uFFFD";
    }
    var start = 0, end = s.length;
    while (start < end && s.charCodeAt(start) <= 0x20) start++;
    while (end > start && s.charCodeAt(end - 1) <= 0x20) end--;
    return s.slice(start, end);
}
function uint8ArrayToHex(buffer) {
    return Array.from(buffer)
        .map(b => (b & 0xFF).toString(16).padStart(2, '0').toUpperCase())
        .join('');
}
function hexStringToBytesLocal(hexStr) {
    hexStr = String(hexStr).replace(/\s/g, "");
    var out = [];
    for (var i = 0; i < hexStr.length; i += 2) {
        out.push(parseInt(hexStr.substring(i, i + 2), 16));
    }
    return out;
}
// Decimal number to BCD byte, e.g. 30 -> 0x30
function toBCDByte(decimal) {
    return (Math.floor(decimal / 10) << 4) | (decimal % 10);
}
// CRC8, polynomial 0xE5 (same as Tool.customCrc8)
function calculateCRC8(data) {
    let crcResult = 0;
    for (const b of data) {
        crcResult ^= b & 0xFF;
        for (let j = 0; j < 8; j++) {
            if ((crcResult & 0x80) !== 0) {
                crcResult = (crcResult << 1) ^ 0xE5;
            } else {
                crcResult <<= 1;
            }
            crcResult &= 0xFF;
        }
    }
    return crcResult;
}
function formatDateTime(date) {
    var year = date.getFullYear();
    var month = ("0" + (date.getMonth() + 1)).slice(-2);
    var day = ("0" + date.getDate()).slice(-2);
    var hour = ("0" + date.getHours()).slice(-2);
    var minute = ("0" + date.getMinutes()).slice(-2);
    var second = ("0" + date.getSeconds()).slice(-2);

    return year + "-" + month + "-" + day + " " + hour + ":" + minute + ":" + second;
}
