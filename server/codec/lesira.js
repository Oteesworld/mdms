/**
 * ChirpStack codec: Lesira water meter (device profile "Lesira").
 *
 * PLACEHOLDER until the vendor codec / payload specification is supplied.
 * It decodes nothing; it returns every uplink as data (fPort, hex, length) so
 * ChirpStack logs no UPLINK_CODEC errors and the raw frames are kept for later
 * decoding. Replace this file (or the codec on the "Lesira" device profile) with
 * the vendor's codec when available; the mdms dashboard shows raw frames until then.
 */

function lesiraHex(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + (bytes[i] & 0xFF).toString(16);
  return s;
}

function decodeUplink(input) {
  var bytes = (input && input.bytes) || [];
  return {
    data: {
      model: 'lesira',
      fPort: input && input.fPort,
      rawHex: lesiraHex(bytes),
      length: bytes.length,
      decoded: false
    }
  };
}

function encodeDownlink(input) {
  var d = (input && input.data) || {};
  if (typeof d.hex === 'string' && /^([0-9a-fA-F]{2})*$/.test(d.hex)) {
    var out = [];
    for (var i = 0; i < d.hex.length; i += 2) out.push(parseInt(d.hex.substr(i, 2), 16));
    return { bytes: out, fPort: d.fPort || input.fPort };
  }
  return { errors: ['Lesira downlinks are not defined yet; send {"hex": "...", "fPort": n}'] };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { decodeUplink: decodeUplink, encodeDownlink: encodeDownlink };
}
