
// ===== Amplified IoT wrapper (appended after the SH platform C7 codec above) =====
// The C7 codec returns { error: ... } for frames that are not C7 data reports
// (e.g. the fPort 223 link message, which comes every few hours). ChirpStack v4
// requires decodeUplink to return { data }, otherwise it logs an UPLINK_CODEC error
// ("decodeUplink did not return 'data'"). This wrapper keeps the codec above exactly
// as it is and only changes what is returned for those frames.

var shC7DecodeUplink = decodeUplink;

function amplifiedHex(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + (bytes[i] & 0xFF).toString(16);
  return s;
}

decodeUplink = function (input) {
  var bytes = (input && input.bytes) || [];
  var fPort = input && input.fPort;

  // fPort 223: link message (ff ff .. .. 00 ff), no meter data.
  if (fPort === 223) {
    return { data: { frameType: 'link', fPort: fPort, rawHex: amplifiedHex(bytes) } };
  }

  var result = shC7DecodeUplink(input);
  if (result && result.data) return result;

  // Anything else the C7 codec rejects: report why as data, not as a codec failure.
  return {
    data: {
      frameType: 'not_decoded',
      fPort: fPort,
      codecError: (result && result.error) || 'no data returned',
      rawHex: amplifiedHex(bytes)
    }
  };
};
