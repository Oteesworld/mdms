// MOWANA: Meter data > Data pipeline. The fleet figures follow the design (the same sample fleet as the dashboard);
// the "Live meters" card at the bottom is real data from ChirpStack.
const PIPE_STAGES = [
  ['Collect data', '96.3%', '1,165,122 of 1,209,888 intervals', 'ok'],
  ['Data storage', '2.91 B', 'interval rows · 1.84 TB', 'ok'],
  ['Validating data', '97.8%', 'passed first-pass rules', 'ok'],
  ['Analyze data', '1,164', 'bypass suspects · 212 leaks', 'warn'],
  ['VEE analytics', '1,653', 'exceptions awaiting review', 'warn'],
  ['Reporting', '8', 'reports today · 1 failed', 'warn'],
  ['Vending validation', '97.1%', '18,402 meter checks · approved', 'ok']
];
const PIPE_STORE = [
  ['Raw uplinks (encrypted payloads)', 'Object storage', '13 months', '612 GB'],
  ['Hourly interval reads', 'TimescaleDB · hot', '24 months', '884 GB'],
  ['Daily register reads', 'TimescaleDB · compressed', '10 years', '196 GB'],
  ['Events & alarms', 'PostgreSQL', 'Indefinite', '41 GB'],
  ['VEE audit trail', 'PostgreSQL · append-only', 'Indefinite', '3.2 GB'],
  ['Vending transactions', 'PostgreSQL', '7 years', '58 GB']
];
const pipeHours = () => { const r = rnd(20260819), out = [];
  for (let h = 0; h < 24; h++) { const rec = h === 3 ? 40.1 : 48.1 + r() * 1.3, pass = rec * (0.968 + r() * 0.02); out.push([rec, pass]); }
  return out; };
function renderPipeline(self) {
  const e = React.createElement, st = self.state;
  const {ic, card, pill, empty, th, td, table} = mpKit();
  const box = {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 10};
  const kpis = [['Interval reads today', '1,165,122', '96.3% of 1,209,888 expected'], ['Passed validation', '97.8%', '1,139,489 reads'],
    ['Auto-estimated', '23,980', '2.1% · rules v12'], ['Open exceptions', '1,653', 'need a person'], ['Manual edits 24h', '87', 'all audited']];
  const kpiRow = e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 18}},
    kpis.map(k => e('div', {key: k[0], style: Object.assign({}, box, {padding: '16px 20px'})},
      e('div', {style: {fontSize: 13, color: MPC.ink2, marginBottom: 8}}, k[0]),
      e('div', {style: {fontSize: 26, fontWeight: 600, letterSpacing: '-.5px', marginBottom: 6}}, k[1]),
      e('div', {style: {fontSize: 12, color: MPC.mute}}, k[2]))));
  const sectionHead = (t, note) => e('div', {style: {display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 12px'}},
    e('span', {style: {fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap'}}, t), e('span', {style: {flex: 1, borderTop: '1px solid ' + MPC.line}}),
    note ? e('span', {style: {fontSize: 11.5, color: MPC.mute, fontFamily: 'ui-monospace, Menlo, monospace', whiteSpace: 'nowrap'}}, note) : null);
  const stage = (s, i) => e('div', {key: s[0], style: {flex: '1 1 140px', minWidth: 140, border: '1px solid ' + MPC.line2, borderTop: '3px solid ' + (s[3] === 'ok' ? MPC.ok : MPC.warn), borderRadius: 6, padding: '10px 14px 12px', background: '#fff'}},
    e('div', {style: {fontSize: 11, color: MPC.mute, fontFamily: 'ui-monospace, Menlo, monospace', marginBottom: 6}}, (i + 1) + ' / 7'),
    e('div', {style: {fontSize: 13, fontWeight: 600, marginBottom: 6}}, s[0]),
    e('div', {style: {fontSize: 21, fontWeight: 600, letterSpacing: '-.3px', marginBottom: 6}}, s[1]),
    e('div', {style: {fontSize: 12, color: MPC.mute, lineHeight: 1.35}}, s[2]));
  const cycle = e('div', {style: Object.assign({}, box, {padding: '18px 22px 14px', marginBottom: 18})},
    e('div', {style: {display: 'flex', alignItems: 'stretch', gap: 6, flexWrap: 'wrap'}},
      PIPE_STAGES.map((s, i) => [stage(s, i), i < 6 ? e('span', {key: 'a' + i, style: {alignSelf: 'center', color: MPC.faint, fontSize: 13}}, '›') : null])),
    e('div', {style: {fontSize: 12, color: MPC.mute, marginTop: 12}}, '↺  Issued bills and token sales return to Collect as the next cycle’s opening balances.'));
  const hours = pipeHours(), top = 52;
  const legend = (c, l) => e('span', {style: {display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: MPC.mute}}, e('span', {style: {width: 8, height: 8, borderRadius: 2, background: c}}), l);
  const chart = e('section', {style: Object.assign({}, box, {padding: '18px 22px', minWidth: 0})},
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 14}},
      e('span', {style: {fontSize: 14, fontWeight: 600, flex: 1}}, 'Interval reads by hour · 19 Aug'), legend('#B8CFE8', 'received'), legend(MPC.blue, 'passed validation'),
      e('span', {style: {fontSize: 12, color: MPC.mute}}, 'thousands')),
    e('div', {style: {display: 'flex', alignItems: 'flex-end', gap: 4, height: 156}},
      hours.map((h, i) => e('div', {key: i, title: String(i).padStart(2, '0') + ':00 · received ' + h[0].toFixed(1) + 'k · passed ' + h[1].toFixed(1) + 'k',
        style: {flex: 1, height: (h[0] / top * 100) + '%', background: '#B8CFE8', borderRadius: '2px 2px 0 0', display: 'flex', alignItems: 'flex-end'}},
        e('div', {style: {width: '100%', height: (h[1] / h[0] * 100) + '%', background: MPC.blue}})))),
    e('div', {style: {display: 'flex', gap: 4, marginTop: 6}}, hours.map((h, i) => e('span', {key: i, style: {flex: 1, fontSize: 11, color: MPC.faint, fontFamily: 'ui-monospace, Menlo, monospace'}}, i % 3 === 0 ? String(i).padStart(2, '0') : ''))),
    e('div', {style: {fontSize: 12, color: MPC.mute, marginTop: 12, lineHeight: 1.5}}, 'The 03:00 dip lines up with the nightly gateway restart on GW-GAB-04; GW-GAB-06 has been offline since 09:32.'));
  const storage = e('section', {style: Object.assign({}, box, {minWidth: 0, overflow: 'hidden'})},
    e('div', {style: {padding: '18px 22px', fontSize: 14, fontWeight: 600, borderBottom: '1px solid ' + MPC.line2}}, 'Data storage & retention'),
    e('div', {style: {overflowX: 'auto'}}, e('table', {style: {width: '100%', borderCollapse: 'collapse'}},
      e('thead', null, e('tr', null, [['Data', 'left'], ['Store', 'left'], ['Kept', 'right'], ['Size', 'right']].map(h => e('th', {key: h[0], style: {textAlign: h[1], padding: '10px 22px', fontSize: 12, fontWeight: 600, color: MPC.mute, background: MPC.bg, borderBottom: '1px solid ' + MPC.line2}}, h[0])))),
      e('tbody', null, PIPE_STORE.map(r => e('tr', {key: r[0]},
        e('td', {style: {padding: '12px 22px', fontSize: 13, borderBottom: '1px solid #F0F2F4'}}, r[0]),
        e('td', {style: {padding: '12px 22px', fontSize: 12, color: MPC.mute, borderBottom: '1px solid #F0F2F4'}}, r[1]),
        e('td', {style: {padding: '12px 22px', fontSize: 12.5, textAlign: 'right', borderBottom: '1px solid #F0F2F4', whiteSpace: 'nowrap'}}, r[2]),
        e('td', {style: {padding: '12px 22px', fontSize: 12.5, textAlign: 'right', borderBottom: '1px solid #F0F2F4', whiteSpace: 'nowrap'}}, r[3])))))));
  // live meters: today's uplinks from ChirpStack, decoded or not
  LIVE_EUIS.forEach(eui => { if (!(st.liveDevs || {})[eui]) setTimeout(() => liveLoad(self, false, eui), 0); });
  const today = new Date().toDateString(), canOpen = (MW().screens || []).indexOf('meters') >= 0;
  const liveRows = LIVE_EUIS.map(eui => { const c = (st.liveDevs || {})[eui] || {}, d = c.data;
    if (!d || !d.device) return e('tr', {key: eui}, td(eui.toUpperCase(), {mono: true}), td(c.status === 'error' ? 'Could not load: ' + (c.error || 'error') : 'Loading…', {color: MPC.mute}), td(''), td(''), td(''), td(''), td(''));
    const ups = liveUps(d), todays = ups.filter(u => u.time && new Date(u.time).toDateString() === today), ok = todays.filter(u => u.object && Object.keys(u.object).length).length;
    const on = liveOnline(d);
    return e('tr', {key: eui},
      td(eui.toUpperCase(), {mono: true}), td(d.device.name || devModel(d)), td(N(todays.length), {align: 'right', mono: true}),
      td(todays.length ? Math.round(ok / todays.length * 100) + '%' : '—', {align: 'right', mono: true}),
      td(d.device.lastSeenAt ? mwRel(d.device.lastSeenAt) : 'Never', {color: MPC.mute}),
      td(on ? pill('Online', MPC.okText, MPC.okBg) : pill('Late', MPC.warnText, MPC.warnBg), {align: 'right'}),
      td(canOpen ? e('span', {onClick: () => openLiveMeter(self, eui), style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer'}}, 'Open') : '', {align: 'right'})); });
  const live = card('Live meters · collected today', MP_IC.signal, e('span', {style: {fontSize: 11, color: MPC.mute}}, 'Real data from the live LoRaWAN network server'),
    table([th('DevEUI'), th('Meter'), th('Uplinks today', 'right'), th('Decoded', 'right'), th('Last uplink'), th('State', 'right'), th('', 'right')], liveRows), {marginTop: 18});
  const note = e('div', {style: {fontSize: 11.5, color: MPC.mute, margin: '-6px 0 14px'}}, 'Fleet figures are the design sample (the same sample fleet as the dashboard) until the pipeline is connected. The live meters card at the bottom is real.');
  return e('div', null, note, kpiRow, sectionHead('Data cycle · today', 'each stage feeds the next; bills close the cycle'), cycle,
    e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 18, alignItems: 'start'}}, chart, storage), live);
}

// MOWANA: Clients > Domestic / Business / Government: the client accounts stored in Mowana, with their portal logins.
function mwClientsPanel(self, screen) {
  const e = React.createElement, kind = screen === 'gov' ? 'government' : screen, label = MW_KIND[kind];
  const {card, empty, th, td, pill} = mpKit();
  const rows = (MW().clients || []).filter(a => a.kind === kind), manage = mwCan('customers.manage'), edit = mwCan('customers.manage', 2);
  const portal = manage && (MW().screens || []).indexOf('portal') >= 0, M = window.Mowana || {};
  const btn = edit ? e('span', {onClick: () => M.accountForm && M.accountForm(null, kind), style: {padding: '5px 11px', borderRadius: 6, background: MPC.blue, color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, '+ Add ' + label.toLowerCase() + ' client') : null;
  const link = (t, go) => e('span', {onClick: go, style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer', marginLeft: 12}}, t);
  const body = rows.length ? e('div', {style: {overflowX: 'auto', margin: '-12px -14px'}}, e('table', {style: {width: '100%', borderCollapse: 'collapse'}},
    e('thead', null, e('tr', null, th('Account'), th('Name'), th('Relationship'), th('Phone'), th('Meters'), th('Portal logins'), th('', 'right'))),
    e('tbody', null, rows.map(a => e('tr', {key: a.id},
      td(a.accountNo, {mono: true, color: MPC.ink2}), td(e('span', null, a.name, ' ', a.kycStatus === 'verified' ? pill('KYC verified', MPC.okText, MPC.okBg) : null), {bold: true}), td(MW_REL[a.relationship] || a.relationship), td(a.phone || '—', {color: MPC.mute}),
      td(a.meters.length ? a.meters.map(m => m.label || m.devEui.toUpperCase()).join(', ') : 'None', {color: MPC.ink2}),
      td(a.logins ? (a.logins.length ? a.logins.map(l => l.email).join(', ') : pill('No login', MPC.grey, MPC.greyBg)) : String(a.portalLogins || 0), {color: MPC.ink2}),
      td(e('span', null, portal ? link('Open portal', () => self.setState({screen: 'portal', cpAcct: a.id, cpMeter: null})) : null, edit ? link('Edit', () => M.accountForm && M.accountForm((MW().accounts || []).find(x => x.id === a.id) || a, kind)) : null), {align: 'right'}))))))
    : empty('No ' + label.toLowerCase() + ' client accounts yet.' + (edit ? ' Add one to link the client’s meters and give them a portal login.' : ''));
  const PP = window.MowanaPortal || {}, kycN = MW().kycPending || 0;
  const reviews = manage ? e('span', {style: {display: 'flex', gap: 12, fontSize: 11.5}},
    e('span', {onClick: () => PP.kycReview && PP.kycReview(), style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, 'KYC requests' + (kycN ? ' · ' + kycN + ' waiting' : '')),
    e('span', {onClick: () => PP.staffTickets && PP.staffTickets(), style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, 'Support requests')) : null;
  return card(label + ' client accounts · ' + rows.length, ICON[screen === 'gov' ? 'gov' : screen], e('span', {style: {display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end'}}, e('span', {style: {fontSize: 11, color: MPC.mute}}, 'Stored in Mowana · the register below is the design sample'), reviews, btn), body);
}

// MOWANA: Assets > Bulk meters: bulk meters registered in Mowana.
function mwBulkPanel(self) {
  const e = React.createElement, {card, empty, th, td, pill} = mpKit(), M = window.Mowana || {};
  const rows = MW().bulkMeters || [], edit = mwCan('meter.commission', 2), canLive = (MW().screens || []).indexOf('meters') >= 0;
  const btn = (t, go, pri) => e('span', {onClick: go, style: {padding: '5px 11px', borderRadius: 6, background: pri ? MPC.blue : '#fff', color: pri ? '#fff' : MPC.blue, border: '1px solid ' + (pri ? MPC.blue : '#B8CFE8'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, t);
  const tone = {active: [MPC.okText, MPC.okBg], pending: [MPC.warnText, MPC.warnBg], decommissioned: [MPC.grey, MPC.greyBg]};
  const link = (t, go) => e('span', {onClick: go, style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer', marginLeft: 12}}, t);
  const body = rows.length ? e('div', {style: {overflowX: 'auto', margin: '-12px -14px'}}, e('table', {style: {width: '100%', borderCollapse: 'collapse'}},
    e('thead', null, e('tr', null, th('Meter no.'), th('Name / location'), th('Role'), th('DMA / zone'), th('Size · type'), th('DevEUI'), th('Installed'), th('Status', 'right'), th('', 'right'))),
    e('tbody', null, rows.map(m => e('tr', {key: m.id},
      td(m.meterNo, {mono: true, bold: true}), td(e('span', null, m.name, m.account ? e('div', {style: {fontSize: 10.5, color: MPC.mute}}, m.account) : null)), td(m.roleLabel),
      td(m.dma || m.suburb || '—', {color: MPC.ink2}), td(m.size + ' · ' + m.meterType, {color: MPC.ink2}), td(m.devEui ? m.devEui.toUpperCase() : '—', {mono: true, color: MPC.mute}),
      td(m.installedOn || '—', {color: MPC.mute}), td(pill(m.status[0].toUpperCase() + m.status.slice(1), (tone[m.status] || tone.pending)[0], (tone[m.status] || tone.pending)[1]), {align: 'right'}),
      td(e('span', null, m.devEui && canLive ? link('Live data', () => openLiveMeter(self, m.devEui)) : null, edit ? link('Edit', () => M.bulkForm && M.bulkForm(m)) : null), {align: 'right'}))))))
    : empty('No bulk meters registered yet.' + (edit ? ' Use “Add bulk meter”, or import a list.' : ''));
  return card('Registered bulk meters · ' + rows.length, ICON.bulk, e('span', {style: {display: 'flex', alignItems: 'center', gap: 8}},
    e('span', {style: {fontSize: 11, color: MPC.mute, marginRight: 2}}, 'Stored in Mowana · the list below is the design sample'),
    edit ? btn('Import list', () => M.bulkImport && M.bulkImport()) : null, edit ? btn('+ Add bulk meter', () => M.bulkForm && M.bulkForm(null), true) : null), body);
}

// MOWANA: ChirpStack in the add forms. Options (device profiles, applications, gateways) come from /api/chirpstack/options.
const mwCs = () => window.__mwCs || {};
const mwCsLoad = self => { if (window.Mowana && !(window.__mwCs && window.__mwCs.status === 'ok')) window.Mowana.csOptions().then(() => self.setState({mwv: Date.now()})); };
const mwProfiles = () => { const ps = mwCs().profiles || [], seen = {};
  ps.forEach(p => { const l = window.Mowana.profLabel(p); seen[l] = (seen[l] || 0) + 1; });
  return ps.map(p => { const l = window.Mowana.profLabel(p); return {p, label: seen[l] > 1 ? l + ' · ' + p.id.slice(0, 8) : l}; }); };
const mwAcctLabel = a => a.name + ' · ' + a.accountNo;
const mwGwLabel = g => (g.name || 'Gateway') + ' · ' + g.id.toUpperCase();
const MW_SRV = {serial: 'serial', sts_no: 'sts', meter_class: 'mclass', size: 'size', tariff: 'tariff', dev_eui: 'deveui', join_eui: 'joineui', app_key: 'appkey',
  device_class: 'dclass', cs_device_profile_id: 'profile', cs_application_id: 'app', customer_account_id: 'client', suburb: 'suburb', gateway_id: 'gw',
  latitude: 'lat', longitude: 'lng', technician: 'tech', installed_on: 'idate'};
function mwSubmitMeter(self, v) {
  const cs = mwCs(), prof = mwProfiles().find(x => x.label === v.profile), app = (cs.applications || []).find(a => a.name === v.app),
    acct = (MW().clients || []).find(a => mwAcctLabel(a) === v.client), gw = (cs.gateways || []).find(g => mwGwLabel(g) === v.gw);
  const body = {serial: v.serial, sts_no: v.sts, meter_class: v.mclass, size: v.size, model: v.model || null, tariff: v.tariff, dev_eui: v.deveui, join_eui: v.joineui,
    app_key: v.appkey, device_class: v.dclass, cs_device_profile_id: prof ? prof.p.id : null, cs_application_id: app ? app.id : null,
    customer_account_id: acct ? acct.id : null, suburb: v.suburb || null, gateway_id: gw ? gw.id : null, latitude: +v.lat, longitude: +v.lng,
    technician: v.tech || null, installed_on: v.idate || null};
  self.setState({mfBusy: true});
  window.Mowana.api('POST', '/api/meters', body).then(() => window.Mowana.refresh())
    .then(() => self.setState({mf: {}, mfTried: false, mfBusy: false, mfSrv: null, mfDone: String(v.serial).toUpperCase()}))
    .catch(e => { const se = {}; Object.keys(e.errors || {}).forEach(k => { se[MW_SRV[k] || 'deveui'] = e.errors[k][0]; });
      self.setState({mfBusy: false, mfTried: true, mfSrv: se}); window.Mowana.toast(e.message, true); });
}

// MOWANA: Assets > Meters: meters added from Mowana (each is a ChirpStack device)
function mwMetersPanel(self) {
  const rows = MW().meters || [];
  if (!rows.length) return null;
  const e = React.createElement, {card, th, td} = mpKit();
  const link = (t, go) => e('span', {onClick: go, style: {color: MPC.blue, fontWeight: 600, cursor: 'pointer'}}, t);
  return card('Meters added from Mowana · ' + rows.length, ICON.meters, e('span', {style: {fontSize: 11, color: MPC.mute}}, 'Registered in ChirpStack · open one for its live state'),
    e('div', {style: {overflowX: 'auto', margin: '-12px -14px'}}, e('table', {style: {width: '100%', borderCollapse: 'collapse'}},
      e('thead', null, e('tr', null, th('Serial'), th('DevEUI'), th('Device profile'), th('Class · size'), th('Client'), th('Suburb'), th('Added'), th('', 'right'))),
      e('tbody', null, rows.map(m => e('tr', {key: m.id},
        td(m.serial, {mono: true, bold: true}), td(m.devEui.toUpperCase(), {mono: true, color: MPC.mute}), td(m.profile || '—', {color: MPC.ink2}),
        td(m.meterClass + ' · ' + m.size + ' · class ' + m.deviceClass, {color: MPC.ink2}), td(m.account || '—'), td(m.suburb || '—', {color: MPC.mute}),
        td(new Date(m.addedAt).toLocaleDateString('en-GB'), {color: MPC.mute}), td(link('Live data', () => openLiveMeter(self, m.devEui)), {align: 'right'})))))));
}

// MOWANA: Network > Gateways: add a gateway to ChirpStack
function mwGwBar(self) {
  if (!mwCan('gateways.manage', 2)) return null;
  const e = React.createElement, ready = MW().csReady;
  return e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 8, padding: '9px 12px', marginBottom: 10}},
    e('span', {style: {fontSize: 12, color: MPC.ink2, flex: 1}}, ready ? 'New gateways are created in ChirpStack and appear in this list.' : 'Connect ChirpStack in Settings › ChirpStack to add gateways from here.'),
    ready ? e('span', {onClick: () => window.Mowana.gatewayForm(() => { gwLoadList(self, true); setTimeout(() => gwLoadList(self, true), 16000); }),
      style: {padding: '6px 12px', borderRadius: 6, background: MPC.blue, color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, '+ Add gateway') : null);
}

// MOWANA: Settings > ChirpStack card
function mwCsCard(edit) {
  const e = React.createElement, {card, kv, pill} = mpKit(), c = MW().chirpstack || {}, M = window.Mowana || {};
  const btn = (t, go, pri) => e('span', {onClick: go, style: {padding: '6px 12px', borderRadius: 6, background: pri ? MPC.blue : '#fff', color: pri ? '#fff' : MPC.blue, border: '1px solid ' + (pri ? MPC.blue : '#B8CFE8'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer'}}, t);
  return card('ChirpStack network server', MP_IC.signal, c.configured ? pill('Connected', MPC.okText, MPC.okBg) : pill('Not connected', MPC.warnText, MPC.warnBg),
    e('div', null,
      e('div', {style: {fontSize: 11.5, color: MPC.ink2, lineHeight: 1.5, marginBottom: 12}}, 'Mowana adds gateways (Network › Gateways) and meters (Assets › Meters, Bulk meters) to this ChirpStack. It only creates new gateways and devices; it never changes or deletes existing ones. Live readings keep coming from the live MDMS.'),
      e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14}},
        kv('Server', (c.url || '—').replace('https://', '')), kv('API key', c.hasToken ? 'Saved (hidden)' : 'Not set', {color: c.hasToken ? MPC.ink : MPC.warnText}),
        kv('Tenant ID', c.tenantId || 'Not set', {mono: true}), kv('Default application', c.applicationId || 'None', {mono: true})),
      edit ? e('div', {style: {display: 'flex', gap: 8, flexWrap: 'wrap'}}, btn(c.configured ? 'Change connection' : 'Connect ChirpStack', () => M.csForm && M.csForm(), true),
        c.configured ? btn('Test connection', () => M.csTest && M.csTest()) : null, btn('Changes made from Mowana', () => M.csChanges && M.csChanges())) : null), {maxWidth: 760});
}


// ================================================================ MOWANA: customer portal (myaccount)
// The live portal design (Overview, Usage, Purchases, Support) filled with the customer's real account: live meter
// data, purchases and token history, alerts, KYC, tenants for landlords. Data and dialogs: public/portal.js.
const MWP = () => window.MowanaPortal || {};
const mwpDay = s => { const d = new Date(s + 'T12:00:00'); return d; };
function mwpUsage(eui) {
  const P_ = MWP(), d90 = P_.consumption(eui, 'day', 90), h24 = P_.consumption(eui, 'interval', 24);
  const days = ((d90.data || {}).buckets || []), now = new Date(), ym = now.toISOString().slice(0, 7);
  const done = days.filter(b => b.used_l != null && b.state !== 'so-far').slice(-30);
  const avg = done.length ? Math.round(done.reduce((a, b) => a + b.used_l, 0) / done.length) : null;
  const months = {}; days.forEach(b => { if (b.used_l != null) { const k = b.start.slice(0, 7); months[k] = (months[k] || 0) + b.used_l; } });
  const mk = Object.keys(months).sort();
  // hourly: spread each interval between readings over the clock hours it covers (last 24 hours)
  const bins = new Array(24).fill(null), t0 = Date.now() - 24 * 3600e3, hourStart = k => { const d = new Date(t0 + k * 3600e3); d.setMinutes(0, 0, 0); return d; };
  const base = hourStart(1).getTime() - 3600e3;
  // Lesira meters read only at midnight (and now and then in the day): a day-long interval says nothing about the hour
  const daily = (h24.data || {}).source === 'mowana-lesira';
  ((h24.data || {}).intervals || []).filter(iv => !daily || iv.minutes <= 360).forEach(iv => { const a = new Date(iv.from).getTime(), b = new Date(iv.to).getTime(), span = Math.max(1, b - a);
    for (let k = 0; k < 24; k++) { const s = base + k * 3600e3, e = s + 3600e3, ov = Math.max(0, Math.min(b, e) - Math.max(a, s));
      if (ov > 0) bins[k] = (bins[k] || 0) + iv.used_l * ov / span; } });
  const hours = bins.map(v => v == null ? null : Math.round(v)), hourLabels = bins.map((v, k) => pad2(new Date(base + k * 3600e3).getHours()));
  const byHour = {}; hours.forEach((v, k) => { if (v != null) { const h = +hourLabels[k]; byHour[h] = (byHour[h] || 0) + v; } });
  return {status: d90.status === 'error' && h24.status === 'error' ? 'error' : d90.data || h24.data ? 'ok' : d90.status, error: d90.error,
    enabled: !d90.data || d90.data.enabled !== false, days, last30: days.slice(-30), week: days.slice(-7), avg, thisMonth: months[ym] || 0,
    lastMonth: months[mk[mk.length - 2]] || null, daily, months: mk.map(k => [MON[+k.slice(5) - 1], months[k]]), hours, hourLabels, byHour};
}

function mwPortal(self, previewId, onBack) {
  const e = React.createElement, st = self.state, PP = MWP(), ps = PP.state || {};
  const {ic, card, pill, kv, empty, bars} = mpKit();
  if (!PP.load) return e('div', null, 'Loading…');
  PP.load(previewId || null);
  const wrapBox = kids => e('div', {style: {maxWidth: 1240, margin: '0 auto'}}, kids);
  const back = onBack ? e('div', {key: 'back', onClick: onBack, style: {display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: MPC.blue, cursor: 'pointer', marginBottom: 10}}, ic(MP_IC.back, 14), 'Customer portal · all accounts') : null;
  const box = {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 10};
  if (ps.status !== 'ok' || !ps.data || ps.preview !== (previewId || null))
    return wrapBox([back, e('div', {key: 'l', style: box}, empty(ps.status === 'error' ? ps.error : 'Loading your account…'))]);
  const D_ = ps.data, A = D_.account, meters = D_.meters || [], ig = D_.integrations || {}, tariff = (ig.vending || {}).tariff || null;
  const tab = st.ppTab || 'Overview', sel = meters.find(m => m.devEui === st.ppMeter) || meters.find(m => m.canVend) || meters[0];
  const unread = (D_.alerts || []).filter(x => !x.read).length;
  const btn = (label, icon, primary, onClick, small) => e('div', {onClick, style: {height: small ? 30 : 36, padding: small ? '0 11px' : '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 7, cursor: 'pointer', fontSize: small ? 11.5 : 12.5, fontWeight: 600, background: primary ? MPC.blue : '#fff', color: primary ? '#fff' : MPC.ink2, border: '1px solid ' + (primary ? MPC.blue : '#D2D6DC'), whiteSpace: 'nowrap'}}, icon ? ic(icon, small ? 13 : 15) : null, label);
  const link = (label, onClick, icon) => e('span', {onClick, style: {fontSize: 11, fontWeight: 600, color: MPC.blue, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4}}, icon ? ic(icon, 13) : null, label);
  const iconBox = (d, tone, bg, sz) => e('span', {style: {width: sz || 36, height: sz || 36, borderRadius: 9, background: bg, color: tone, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}, ic(d, Math.round((sz || 36) * .5)));
  const row = (kids, mb) => e('div', {style: {display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: mb === undefined ? 12 : mb, alignItems: 'stretch'}}, kids);
  const col = (key, basis, grow, child) => e('div', {key, style: {flex: grow + ' 1 ' + basis + 'px', minWidth: 0, maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 12}}, child);
  const toggle = (on, go) => e('span', {onClick: go, style: {width: 30, height: 17, borderRadius: 9, background: on ? MPC.blue : '#C9CED6', position: 'relative', flex: 'none', cursor: 'pointer'}}, e('span', {style: {position: 'absolute', top: 2, left: on ? 15 : 2, width: 13, height: 13, borderRadius: '50%', background: '#fff'}}));
  const dt = s => { const d = new Date(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  const dshort = s => { const d = new Date(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  const first = (MW().user && MW().user.isCustomer ? MW().user.name : A.name).split(' ')[0];
  const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const lettings = (D_.tenancies || []).filter(t => t.active), tenantOf = eui => lettings.find(t => t.devEui === eui);

  // ---- top bar, as in the design ----
  const nav = [['Overview', CP_IC.overview], ['Usage', MP_IC.chart], ['Purchases', MP_IC.token], ['Support', CP_IC.chat]].concat(A.isLandlord ? [['Tenants', CP_IC.building]] : []).concat([['My account', MP_IC.user]]);
  const go = t => () => { self.setState({ppTab: t}); if (t === 'Support') PP.readAlerts(); };
  const topbar = e('div', {style: {padding: '12px 22px', borderBottom: '1px solid ' + MPC.line2, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap'}},
    e('img', {src: 'assets/leeroy-logo.png', alt: 'Leeroy Systems', style: {height: 38, width: 'auto', display: 'block'}}),
    e('div', {style: {flex: '1 1 160px'}}, e('div', {style: {fontSize: 14, fontWeight: 600}}, 'My Water Account'),
      e('div', {style: {fontSize: 11, color: MPC.mute}}, A.isLandlord ? meters.length + ' metered ' + (meters.length === 1 ? 'property' : 'properties') + ' · ' + lettings.length + ' let' : sel ? 'Meter ' + sel.meterNo + (sel.plot ? ' · ' + sel.plot : '') : 'Account ' + A.accountNo)),
    e('div', {style: {display: 'flex', gap: 4, flexWrap: 'wrap'}}, nav.map(n => e('div', {key: n[0], onClick: go(n[0]), style: {display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 11px', borderRadius: 7, cursor: 'pointer', fontSize: 12, fontWeight: tab === n[0] ? 600 : 500, background: tab === n[0] ? MPC.blueSoft : 'transparent', color: tab === n[0] ? MPC.blue : MPC.ink2}}, ic(n[1], 15), n[0]))),
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 12, borderLeft: '1px solid ' + MPC.line2}},
      e('span', {onClick: go('Support'), title: unread ? unread + ' new alerts' : 'Alerts', style: {position: 'relative', color: MPC.ink2, cursor: 'pointer'}}, ic(unread ? CP_IC.bellOn : MP_IC.bell, 18),
        unread ? e('span', {style: {position: 'absolute', top: -3, right: -4, width: 8, height: 8, borderRadius: '50%', background: MPC.bad, border: '1.5px solid #fff'}}) : null),
      e('span', {onClick: go('My account'), title: A.name, style: {width: 30, height: 30, borderRadius: '50%', background: MPC.blueSoft, color: MPC.blue, fontSize: 11.5, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}, A.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()),
      previewId ? null : e('span', {onClick: () => window.Mowana.signOut(), style: {fontSize: 11.5, fontWeight: 600, color: MPC.blue, cursor: 'pointer'}}, 'Sign out')));
  const lease = sel && sel.lease;
  const roleStrip = e('div', {style: {padding: '9px 22px', borderBottom: '1px solid ' + MPC.line2, display: 'flex', alignItems: 'center', gap: 10, background: MPC.bg, flexWrap: 'wrap'}},
    pill((MW_REL[A.relationship] || A.relationship) + ' · ' + (MW_KIND[A.kind] || A.kind), MPC.blue, MPC.blueSoft),
    e('span', {style: {flex: '1 1 300px', fontSize: 11.5, color: MPC.ink2}}, A.isLandlord
      ? 'You own ' + meters.length + ' metered ' + (meters.length === 1 ? 'property' : 'properties') + '. Tenants buy water in their own names while their lease runs; you buy for vacant ones.'
      : lease ? 'Meter ' + sel.meterNo + ' belongs to ' + lease.landlord + ' (landlord). You buy water in your own name' + (lease.endsOn ? ' until your lease ends on ' + dshort(lease.endsOn) : '') + '.'
      : 'Account ' + A.accountNo + (sel ? ' · ' + (sel.canVend ? 'you buy water for this meter' : 'water for this meter is bought by the owner') : '')),
    meters.length > 1 ? e('span', {style: {fontSize: 11, fontWeight: 600, color: MPC.mute}}, 'Meter') : null,
    meters.length > 1 ? e('select', {value: sel ? sel.devEui : '', onChange: ev => self.setState({ppMeter: ev.target.value}), style: {height: 28, border: '1px solid ' + MPC.line, borderRadius: 6, fontSize: 11.5, padding: '0 6px', background: '#fff', maxWidth: 260}},
      meters.map(m => e('option', {key: m.devEui, value: m.devEui}, (m.plot || m.label || m.meterNo) + ' · ' + m.meterNo))) : null,
    previewId ? pill('Staff preview · read-only', MPC.warnText, MPC.warnBg) : null);

  // ---- live data for the selected meter ----
  const S = sel ? PP.summary(sel.devEui) : {}, s = S.data || null, U = sel ? mwpUsage(sel.devEui) : null;
  const creditL = s && s.creditL != null ? Math.max(0, s.creditL) : null;
  const daysLeft = creditL != null && U && U.avg ? Math.floor(creditL / U.avg) : null;
  const online = s && s.lastSeen && Date.now() - new Date(s.lastSeen).getTime() < 26 * 3600e3;
  const year = new Date().getFullYear(), ok = (D_.purchases || []).filter(p => p.status === 'issued');
  const spentYear = ok.filter(p => new Date(p.at).getFullYear() === year), spent = spentYear.reduce((a, p) => a + p.amount, 0);
  const miniStat = (icon, tone, bg, label, value, sub) => e('div', {style: {display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', border: '1px solid ' + MPC.line2, borderRadius: 8, minWidth: 0}},
    iconBox(icon, tone, bg, 34), e('div', {style: {minWidth: 0}}, e('div', {style: {fontSize: 10.5, color: MPC.mute}}, label), e('div', {style: {fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap'}}, value), sub ? e('div', {style: {fontSize: 10, color: /▼/.test(sub) ? MPC.okText : /▲/.test(sub) ? MPC.warnText : MPC.mute, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}, sub) : null));
  const noMeter = e('section', {style: Object.assign({}, box, {padding: 18})}, empty(A.isLandlord ? 'No properties are linked to this account yet. Please contact Leeroy Systems.' : 'No meter is linked to your account right now. If you moved in recently, ask your landlord to add you as their tenant.'));

  // welcome + status + last 7 days
  const vsLast = U && U.lastMonth ? Math.round((U.thisMonth - U.lastMonth) / U.lastMonth * 100) : null;
  const wk = U ? U.week : [], wkMax = Math.max(1, ...wk.map(b => b.used_l || 0)), DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const week = e('div', {style: {marginTop: 14, paddingTop: 12, borderTop: '1px solid ' + MPC.line2}},
    e('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8}}, e('span', {style: {fontSize: 11.5, fontWeight: 600, color: MPC.ink2}}, 'Your last 7 days'), e('span', {style: {fontSize: 10.5, color: MPC.mute}}, wk.length ? N(wk.reduce((a, b) => a + (b.used_l || 0), 0)) + ' L in total' : '')),
    wk.length ? e('div', {style: {display: 'flex', alignItems: 'flex-end', gap: 8, height: 96}}, wk.map((b, k) => { const last = k === wk.length - 1, d = mwpDay(b.start);
      return e('div', {key: k, title: DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' · ' + (b.used_l == null ? 'no reading' : N(b.used_l) + ' L'), style: {flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%'}},
        e('span', {style: {fontSize: 10, fontWeight: 600, color: last ? MPC.mute : MPC.ink2}}, b.used_l == null ? '–' : N(b.used_l)),
        e('div', {style: {width: '100%', maxWidth: 46, height: Math.max(4, (b.used_l || 0) / wkMax * 62) + 'px', background: b.used_l == null ? MPC.line2 : last ? '#9DB9D6' : MPC.blue, borderRadius: '4px 4px 0 0'}}),
        e('span', {style: {fontSize: 10.5, color: last ? MPC.blue : MPC.mute, fontWeight: last ? 600 : 400}}, last ? 'Today' : DOW[d.getDay()])); }))
      : e('div', {style: {fontSize: 11.5, color: MPC.mute}}, U && U.status === 'loading' ? 'Loading your usage…' : 'No usage recorded for this meter yet.'));
  const welcome = sel ? e('section', {style: Object.assign({}, box, {padding: '16px 18px', minWidth: 0})},
    e('div', {style: {fontSize: 18, fontWeight: 600, letterSpacing: '-.2px'}}, greet + ', ' + first),
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap'}},
      S.status === 'loading' && !s ? pill('Checking your meter…', MPC.mute, MPC.greyBg) : pill(online ? 'Meter online' : 'Meter not heard from today', online ? MPC.okText : MPC.warnText, online ? MPC.okBg : MPC.warnBg, online ? MPC.ok : MPC.warn),
      s && s.lastSeen ? e('span', {style: {display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: online ? MPC.okText : MPC.mute, fontWeight: 500}}, ic(MP_IC.clock, 13), 'Last contact ' + mwRel(s.lastSeen).toLowerCase()) : null),
    e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, marginTop: 14}},
      miniStat(MP_IC.drop, MPC.teal, '#EEF5F5', 'Used this month', U ? N(U.thisMonth) + ' L' : '–', vsLast == null ? 'so far' : (vsLast < 0 ? '▼ ' : '▲ ') + Math.abs(vsLast) + '% vs last month'),
      miniStat(CP_IC.users, MPC.blue, MPC.blueSoft, 'Daily average', U && U.avg != null ? N(U.avg) + ' L' : '–', 'last 30 days'),
      miniStat(MP_IC.wallet, MPC.blue, MPC.blueSoft, 'Spent this year', P(spent), spentYear.length + (spentYear.length === 1 ? ' purchase' : ' purchases')),
      miniStat(CP_IC.calendar, daysLeft != null && daysLeft < 7 ? MPC.bad : MPC.okText, daysLeft != null && daysLeft < 7 ? MPC.badBg : MPC.okBg, 'Water left', daysLeft != null ? '~' + daysLeft + ' days' : creditL != null ? N(creditL) + ' L' : '–', daysLeft != null ? 'At your usual rate' : 'on the meter')),
    week) : noMeter;

  // balance + buy
  const amt = st.ppAmt || 100, low = creditL != null && creditL < A.alerts.lowBalanceL, balTone = low ? MPC.bad : MPC.blue;
  const canBuy = ig.canBuy, buyFor = sel && sel.canVend ? sel.devEui : null;
  const balance = e('section', {style: Object.assign({}, box, {padding: '16px 18px', minWidth: 0, display: 'flex', flexDirection: 'column'})},
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: MPC.mute}}, ic(MP_IC.wallet, 15, MPC.blue), 'Water balance', e('span', {style: {flex: 1}}), sel ? e('span', {style: {fontWeight: 500, fontSize: 11}}, 'Meter ' + sel.meterNo) : null),
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 14, marginTop: 8}},
      e('div', {style: {width: 74, height: 74, flex: 'none', borderRadius: '50%', border: '6px solid ' + (low ? MPC.badBg : MPC.blueSoft), display: 'flex', alignItems: 'center', justifyContent: 'center', color: balTone}}, ic(MP_IC.drop, 24)),
      e('div', null, e('div', {style: {fontSize: 28, fontWeight: 600, letterSpacing: '-1px', color: balTone}}, creditL != null ? N(creditL) + ' L' : S.status === 'loading' ? '…' : '–'),
        e('div', {style: {fontSize: 11.5, color: MPC.ink2}}, creditL != null ? (tariff ? '≈ ' + P(creditL / 1000 * tariff) : '') + (daysLeft != null ? (tariff ? ' · ' : '') + 'about ' + daysLeft + ' days left' : '') : 'No balance reading from the meter yet'),
        s && s.creditAt ? e('div', {style: {fontSize: 10.5, color: MPC.mute, marginTop: 2}}, 'From the meter, ' + mwRel(s.creditAt).toLowerCase()) : null)),
    e('div', {style: {fontSize: 11, fontWeight: 600, color: MPC.mute, margin: '14px 0 6px'}}, 'Buy water'),
    e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6}}, [50, 100, 200, 500].map(a => e('div', {key: a, onClick: () => self.setState({ppAmt: a}), style: {textAlign: 'center', padding: '7px 4px', borderRadius: 7, cursor: 'pointer', border: '1px solid ' + (amt === a ? MPC.blue : '#D2D6DC'), background: amt === a ? MPC.blueSoft : '#fff', color: amt === a ? MPC.blue : MPC.ink2, fontWeight: 600, fontSize: 12}},
      'P ' + a, tariff ? e('div', {style: {fontSize: 9.5, fontWeight: 500, color: MPC.mute, marginTop: 1}}, N(Math.floor(a / tariff * 1000)) + ' L') : null))),
    e('div', {style: {marginTop: 10, display: 'flex', flexDirection: 'column', opacity: canBuy ? 1 : .55}}, btn(buyFor || !sel ? 'Buy P ' + amt + ' of water' : 'Buy water for another meter', MP_IC.token, true, () => PP.buy(buyFor, amt))),
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 6, marginTop: 9, fontSize: 10.5, color: canBuy ? MPC.mute : MPC.warnText}}, ic(canBuy ? CP_IC.sms : CP_IC.alert, 13),
      !canBuy ? 'Online purchases open once payments and vending are connected.' : sel && !sel.canVend ? (tenantOf(sel.devEui) ? 'Your tenant buys water for this property.' : 'Water for this meter is bought by the owner.') : 'Your token is sent by SMS and loads on the meter automatically.'),
    (ig.payment || {}).mode === 'test' ? e('div', {style: {marginTop: 6, fontSize: 10.5, color: MPC.warnText}}, 'Test mode: no money is taken and tokens are marked TEST.') : null);

  // usage chart
  const utab = st.ppUse || 'Daily';
  const utabs = e('div', {style: {display: 'flex', border: '1px solid ' + MPC.line, borderRadius: 6, overflow: 'hidden'}}, ['Hourly', 'Daily', 'Monthly'].map(t => e('div', {key: t, onClick: () => self.setState({ppUse: t}), style: {padding: '4px 11px', fontSize: 11, fontWeight: utab === t ? 600 : 500, cursor: 'pointer', background: utab === t ? MPC.blue : '#fff', color: utab === t ? '#fff' : MPC.mute}}, t)));
  let chart = null, insight = null;
  if (U) {
    if (utab === 'Hourly') { const hv = U.hours, tot = hv.reduce((a, b) => a + (b || 0), 0), peak = hv.reduce((m, v, k) => (v || 0) > (hv[m] || 0) ? k : m, 0);
      chart = bars(hv, U.hourLabels, 3, 'L', true, tot ? Math.round(tot / 24) : null); insight = [tot ? 'Your busiest hour was ' + U.hourLabels[peak] + ':00 (' + N(hv[peak] || 0) + ' L). Total for the last 24 hours: ' + N(tot) + ' L.' : 'No hourly readings in the last 24 hours.', CP_IC.sun]; }
    else if (utab === 'Daily') { const b = U.last30; chart = bars(b.map(x => x.used_l), b.map(x => { const d = mwpDay(x.start); return pad2(d.getDate()) + ' ' + MON[d.getMonth()]; }), 5, 'L', true, U.avg);
      insight = [U.avg != null ? 'You use about ' + N(U.avg) + ' L a day.' + (U.avg > 600 ? ' A 4-minute shower saves about 40 L a day.' : '') : 'Daily usage appears after a few days of readings.', MP_IC.drop]; }
    else { chart = bars(U.months.map(m => m[1]), U.months.map(m => m[0]), 1, 'L', true, null); insight = [vsLast == null ? 'Monthly totals build up as your meter reports.' : 'This month is ' + Math.abs(vsLast) + '% ' + (vsLast < 0 ? 'below' : 'above') + ' last month so far.', vsLast != null && vsLast < 0 ? CP_IC.down : CP_IC.up]; }
  }
  const usage = card('Your water usage', MP_IC.chart, utabs, !U ? empty('No meter selected.') : U.enabled === false ? empty('Usage history is not available for this meter yet.') : e('div', null,
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', background: '#F5F8FC', border: '1px solid #DCE6F2', borderRadius: 7, marginBottom: 14}},
      e('span', {style: {color: MPC.blue}}, ic(insight[1], 16)), e('span', {style: {fontSize: 12, color: MPC.ink, fontWeight: 500}}, insight[0])),
    U.status === 'loading' && !U.days.length ? empty('Loading your usage…') : chart,
    e('div', {style: {display: 'flex', gap: 14, marginTop: 10, fontSize: 10.5, color: MPC.mute, flexWrap: 'wrap'}},
      [[MPC.blue, 'Your usage'], utab !== 'Monthly' ? ['#9DB9D6', utab === 'Daily' ? 'Today so far' : 'This hour'] : ['#9DB9D6', 'This month so far']].map(l => e('span', {key: l[1], style: {display: 'inline-flex', alignItems: 'center', gap: 5}}, e('span', {style: {width: 9, height: 9, borderRadius: 2, background: l[0]}}), l[1])),
      utab !== 'Monthly' ? e('span', {style: {display: 'inline-flex', alignItems: 'center', gap: 5}}, e('span', {style: {width: 14, borderTop: '1.5px dashed ' + MPC.warn}}), 'Your average') : null,
      utab === 'Monthly' ? e('span', null, 'Last 90 days') : null)), {height: '100%'});

  // when you use water (last 24 h)
  const parts = [['Morning', '06:00–11:59', CP_IC.sunrise, [6, 11]], ['Afternoon', '12:00–17:59', CP_IC.sun, [12, 17]], ['Evening', '18:00–23:59', CP_IC.sunset, [18, 23]], ['Night', '00:00–05:59', CP_IC.moon, [0, 5]]]
    .map(p => { let t = 0; for (let h = p[3][0]; h <= p[3][1]; h++) t += (U && U.byHour[h]) || 0; return [p[0], p[1], p[2], t]; });
  const pTot = parts.reduce((a, b) => a + b[3], 0);
  const when = card('When you use water', MP_IC.clock, e('span', {style: {fontSize: 10.5, color: MPC.mute}}, 'last 24 hours'), !pTot ? empty(U && U.daily ? 'Your meter sends its reading once a day, at midnight, so usage by time of day is not available. Daily totals are under Your water usage.' : 'No readings in the last 24 hours.') : e('div', {style: {display: 'flex', flexDirection: 'column', gap: 11}},
    parts.map(d => { const pct = Math.round(d[3] / pTot * 100); return e('div', {key: d[0], style: {display: 'flex', alignItems: 'center', gap: 10}},
      iconBox(d[2], d[0] === 'Night' ? MPC.ink2 : MPC.warnText, d[0] === 'Night' ? MPC.greyBg : MPC.warnBg, 30),
      e('div', {style: {flex: 1, minWidth: 0}},
        e('div', {style: {display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4}}, e('span', {style: {fontWeight: 600}}, d[0], e('span', {style: {fontWeight: 400, color: MPC.faint, marginLeft: 6, fontSize: 10.5}}, d[1])), e('span', {style: {color: MPC.ink2}}, N(d[3]) + ' L · ' + pct + '%')),
        e('div', {style: {height: 8, background: MPC.line2, borderRadius: 4, overflow: 'hidden'}}, e('div', {style: {width: pct + '%', height: '100%', background: MPC.blue, borderRadius: 4}})))); }),
    (U.byHour[1] || 0) + (U.byHour[2] || 0) + (U.byHour[3] || 0) + (U.byHour[4] || 0) > 40 ? e('div', {style: {display: 'flex', gap: 8, alignItems: 'flex-start', padding: '9px 10px', background: MPC.warnBg, borderRadius: 7, fontSize: 11, color: MPC.warnText}}, ic(CP_IC.alert, 15), 'Water kept flowing between 01:00 and 05:00. Check taps, toilets and geysers for a leak.') : null), {height: '100%'});

  // this month vs last month (replaces the design's "How you compare", which needs data we do not have)
  const cmpRows = U ? [['This month so far', U.thisMonth, MPC.blue], ['Last month', U.lastMonth, '#9DB9D6']].filter(r => r[1] != null) : [];
  const cmax = Math.max(1, ...cmpRows.map(r => r[1]));
  const compare = card('Month by month', CP_IC.users, null, !cmpRows.length ? empty('Builds up as your meter reports.') : e('div', null,
    e('div', {style: {display: 'flex', flexDirection: 'column', gap: 10}}, cmpRows.map(c => e('div', {key: c[0]},
      e('div', {style: {display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4}}, e('span', {style: {fontWeight: c[0] === 'This month so far' ? 600 : 400}}, c[0]), e('span', {style: {fontWeight: 600}}, N(c[1]) + ' L')),
      e('div', {style: {height: 10, background: MPC.line2, borderRadius: 5, overflow: 'hidden'}}, e('div', {style: {width: (c[1] / cmax * 100) + '%', height: '100%', background: c[2], borderRadius: 5}}))))),
    e('div', {style: {display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 12, padding: '9px 10px', background: '#EEF5F5', borderRadius: 7, fontSize: 11, color: MPC.teal}}, ic(CP_IC.leaf, 15), e('span', null, 'Fix dripping taps quickly: one drip a second wastes about 20 L a day.'))), {height: '100%'});

  // purchases
  const chanIcon = c => /Counter/.test(c) ? CP_IC.store : /Card/i.test(c) ? CP_IC.card : CP_IC.mobile;
  const statusPill = p => p.status === 'issued' ? (p.test ? pill('Test', MPC.warnText, MPC.warnBg) : null) : p.status === 'failed' ? pill('Failed', MPC.bad, MPC.badBg) : pill('Pending', MPC.mute, MPC.greyBg);
  const pRow = (p, k, last) => e('div', {key: p.id, style: {display: 'flex', alignItems: 'center', gap: 11, padding: '9px 0', borderBottom: last ? 'none' : '1px solid #F0F2F4'}},
    iconBox(chanIcon(p.channel), MPC.blue, MPC.blueSoft, 32),
    e('div', {style: {flex: 1, minWidth: 0}}, e('div', {style: {fontSize: 12, fontWeight: 600, display: 'flex', gap: 6, alignItems: 'center'}}, p.channel.replace('Portal · ', ''), statusPill(p)),
      e('div', {style: {fontSize: 10.5, color: MPC.mute, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}, dt(p.at) + ' · ' + p.meterNo + (p.token ? ' · Token ' + p.token.replace(/\s/g, '').slice(0, 4) + ' •••• ' + p.token.replace(/\s/g, '').slice(-4) : p.failure ? ' · ' + p.failure : ''))),
    e('div', {style: {textAlign: 'right'}}, e('div', {style: {fontSize: 12.5, fontWeight: 600}}, P(p.amount)), p.litres ? e('div', {style: {fontSize: 10.5, color: MPC.teal}}, N(p.litres) + ' L') : null),
    p.token ? e('span', {title: 'Show token', onClick: () => PP.tokenDialog(p), style: {color: MPC.blue, cursor: 'pointer'}}, ic(MP_IC.token, 15)) : e('span', {style: {width: 15}}));
  const statement = link('Statement', () => { location.href = '/api/portal/statement' + (previewId ? '?account=' + previewId : ''); }, CP_IC.download);
  const recent = (D_.purchases || []).slice(0, 6);
  const purchases = card('Recent purchases', MP_IC.token, (D_.purchases || []).length ? statement : null, !recent.length ? empty(canBuy ? 'No purchases yet. Your tokens will be listed here.' : 'Your purchases and tokens will be listed here.')
    : e('div', {style: {margin: '-6px 0'}}, recent.map((p, k) => pRow(p, k, k === recent.length - 1))), {height: '100%'});

  // my meter
  const meterRow = (icon, label, value, tone) => e('div', {key: label, style: {display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #F0F2F4'}},
    e('span', {style: {color: MPC.faint}}, ic(icon, 16)), e('span', {style: {flex: 1, fontSize: 11.5, color: MPC.ink2}}, label), e('span', {style: {fontSize: 11.5, fontWeight: 600, color: tone || MPC.ink, textAlign: 'right'}}, value));
  const battOk = s && s.batteryV != null ? s.batteryV >= 3.4 : s && s.batteryPct != null ? s.batteryPct >= 30 : null, alarm = s && (s.leak || s.burst);
  const myMeter = sel ? card('My meter', MP_IC.gauge, s ? pill(alarm ? 'Needs attention' : 'Working normally', alarm ? MPC.bad : MPC.okText, alarm ? MPC.badBg : MPC.okBg) : null, e('div', {style: {margin: '-6px 0'}},
    meterRow(MP_IC.gauge, 'Meter number', sel.meterNo),
    meterRow(MP_IC.token, 'STS number (for tokens)', sel.stsNo || 'Not on record yet', sel.stsNo ? null : MPC.warnText),
    meterRow(MP_IC.drop, 'Meter reading', s && s.readingM3 != null ? N(Math.round(s.readingM3 * 1000)) + ' L' : '–'),
    meterRow(MP_IC.battery, 'Battery', battOk == null ? '–' : (battOk ? 'Good' : 'Low') + ' · ' + (s.batteryV != null ? s.batteryV.toFixed(2) + ' V' : s.batteryPct + '%'), battOk === false ? MPC.warnText : battOk ? MPC.okText : null),
    meterRow(MP_IC.signal, 'Last contact', s && s.lastSeen ? mwRel(s.lastSeen) : '–', online ? MPC.okText : MPC.warnText),
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0'}}, e('span', {style: {color: MPC.faint}}, ic(MP_IC.pin, 16)), e('span', {style: {flex: 1, fontSize: 11.5, color: MPC.ink2}}, sel.plot || '—'))), {height: '100%'}) : null;

  // alerts
  const toneOf = l => l === 'bad' ? [MPC.bad, MPC.badBg, '#F0C4C0', CP_IC.alert] : l === 'warn' ? [MPC.warnText, '#FBF6EC', '#EFDDB8', CP_IC.alert] : [MPC.blue, MPC.blueSoft, '#DCE6F2', CP_IC.bellOn];
  const alertItem = x => { const t = toneOf(x.level); return e('div', {key: x.id, style: {display: 'flex', gap: 10, padding: '10px 11px', border: '1px solid ' + t[2], background: x.read ? '#fff' : t[1], borderRadius: 8}},
    iconBox(t[3], t[0], '#fff', 30), e('div', {style: {flex: 1, minWidth: 0}}, e('div', {style: {fontSize: 12, fontWeight: 600, color: t[0]}}, x.title), e('div', {style: {fontSize: 11, color: MPC.ink2, lineHeight: 1.5, marginTop: 2}}, x.body),
      e('div', {style: {display: 'flex', gap: 12, marginTop: 5, fontSize: 10.5, color: MPC.mute}}, mwRel(x.at), x.kind === 'leak' ? link('Report a leak', () => PP.ticket('leak', x.devEui)) : x.kind === 'low_balance' ? link('Buy water', () => PP.buy(x.devEui)) : null))); };
  const al = A.alerts;
  const reminder = e('div', {style: {display: 'flex', gap: 10, alignItems: 'center', padding: '9px 11px', border: '1px solid ' + MPC.line2, borderRadius: 8}},
    iconBox(MP_IC.wallet, MPC.blue, MPC.blueSoft, 30), e('div', {style: {flex: 1, fontSize: 11.5, color: MPC.ink2}}, 'Low balance reminder below ', e('b', {onClick: () => PP.thresholdForm(), style: {cursor: 'pointer', color: MPC.blue}}, N(al.lowBalanceL) + ' L'), ' by SMS'),
    toggle(al.sms, () => PP.saveAlerts({sms: !al.sms, email: al.email, low_balance_l: al.lowBalanceL})));
  const alerts = card('Alerts', CP_IC.bellOn, unread ? pill(unread + ' new', MPC.warnText, MPC.warnBg) : null, e('div', {style: {display: 'flex', flexDirection: 'column', gap: 8}},
    (D_.alerts || []).slice(0, tab === 'Support' ? 20 : 2).map(alertItem).concat(!(D_.alerts || []).length ? [e('div', {key: 'n', style: {fontSize: 11.5, color: MPC.mute, padding: '4px 0'}}, 'No alerts. We will tell you here and by SMS when your balance runs low or the meter reports a leak.')] : []), e('div', {key: 'r'}, reminder)), {height: '100%'});

  // help & support
  const help = card('Help & support', CP_IC.help, null, e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 8}},
    [[CP_IC.alert, 'Report a leak', 'Burst pipe or running water', 'leak'], [CP_IC.wrench, 'Meter problem', 'No display or no water', 'meter'], [MP_IC.token, 'Token not loading', 'Re-send or check a token', 'token'], [CP_IC.chat, 'Contact us', '+267 395 0000 · 24/7', 'other']].map(h => e('div', {key: h[1], onClick: () => PP.ticket(h[3], sel && sel.devEui), style: {display: 'flex', gap: 9, alignItems: 'flex-start', padding: '10px', border: '1px solid ' + MPC.line2, borderRadius: 8, cursor: 'pointer'}},
      e('span', {style: {color: MPC.blue, marginTop: 1}}, ic(h[0], 17)), e('div', {style: {minWidth: 0}}, e('div', {style: {fontSize: 11.5, fontWeight: 600}}, h[1]), e('div', {style: {fontSize: 10.5, color: MPC.mute}}, h[2]))))), {height: '100%'});
  const tState = t => t.status === 'resolved' || t.status === 'closed' ? pill('Resolved', MPC.okText, MPC.okBg) : t.crm === 'sent' ? pill('With support', MPC.blue, MPC.blueSoft) : pill('Received', MPC.mute, MPC.greyBg);
  const tickets = card('My requests', CP_IC.chat, link('New request', () => PP.ticket('other', sel && sel.devEui)), !(D_.tickets || []).length ? empty('Requests you send to support are listed here with their reference.') : e('div', {style: {margin: '-6px 0'}},
    D_.tickets.map((t, k) => e('div', {key: t.id, style: {display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', borderBottom: k < D_.tickets.length - 1 ? '1px solid #F0F2F4' : 'none'}},
      e('div', {style: {flex: 1, minWidth: 0}}, e('div', {style: {fontSize: 12, fontWeight: 600}}, t.subject), e('div', {style: {fontSize: 10.5, color: MPC.mute}}, t.reference + ' · ' + t.categoryLabel + ' · ' + dt(t.at))), tState(t)))), {height: '100%'});

  // landlord: properties and tenants
  const props = A.isLandlord ? card('My properties', CP_IC.building, e('span', {style: {display: 'flex', gap: 10, alignItems: 'center'}}, e('span', {style: {fontSize: 10.5, color: MPC.mute}}, lettings.length + ' let · ' + (meters.length - lettings.length) + ' vacant'), link('Add tenant', () => PP.tenantForm())),
    e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 8}}, meters.map(m => { const t = tenantOf(m.devEui), sm = PP.summary(m.devEui).data, cl = sm && sm.creditL != null ? Math.max(0, sm.creditL) : null;
      return e('div', {key: m.devEui, onClick: () => self.setState({ppMeter: m.devEui}), style: {border: '1px solid ' + (sel && sel.devEui === m.devEui ? MPC.blue : MPC.line2), borderRadius: 8, padding: '10px 11px', display: 'flex', gap: 10, alignItems: 'flex-start', background: t ? '#fff' : MPC.bg, cursor: 'pointer'}},
        iconBox(t ? CP_IC.users : MP_IC.home, t ? MPC.blue : MPC.mute, t ? MPC.blueSoft : MPC.greyBg, 30),
        e('div', {style: {flex: 1, minWidth: 0}}, e('div', {style: {fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}, m.plot || m.label || m.meterNo),
          e('div', {style: {fontSize: 10.5, color: MPC.mute}}, m.meterNo + ' · ' + (t ? t.tenant + (t.endsOn ? ' to ' + dshort(t.endsOn) : '') : 'Vacant')),
          e('div', {style: {display: 'flex', justifyContent: 'space-between', marginTop: 5, alignItems: 'center'}}, pill(t ? 'Tenant buys' : 'You buy', t ? MPC.blue : MPC.mute, t ? MPC.blueSoft : MPC.greyBg), e('span', {style: {fontSize: 11.5, fontWeight: 600}}, cl != null ? N(cl) + ' L' : '–')))); })), null) : null;

  const tenantsTab = () => { const all = D_.tenancies || [], past = all.filter(t => !t.active);
    const tRow = t => e('tr', {key: t.id}, ['plot', 'tenant', 'phone', 'starts', 'ends', 'state', 'act'].map(c => e('td', {key: c, style: {padding: '9px 10px', borderBottom: '1px solid #F0F2F4', fontSize: 11.5, whiteSpace: 'nowrap', color: c === 'plot' || c === 'tenant' ? MPC.ink : MPC.ink2, fontWeight: c === 'tenant' ? 600 : 400}},
      c === 'plot' ? t.plot || t.devEui.toUpperCase() : c === 'tenant' ? t.tenant : c === 'phone' ? (t.phone || '') + (t.email ? ' · ' + t.email : '') : c === 'starts' ? dshort(t.startsOn) : c === 'ends' ? (t.endedAt ? 'Ended ' + dshort(t.endedAt) : t.endsOn ? dshort(t.endsOn) : 'Open-ended')
        : c === 'state' ? (t.active ? pill(t.hasLogin ? 'Active · has login' : 'Active · SMS only', MPC.okText, MPC.okBg) : pill('Moved out', MPC.mute, MPC.greyBg)) : t.active ? link('Change or end lease', () => PP.leaseForm(t)) : e('span', {style: {color: MPC.faint, fontSize: 10.5}}, t.endReason || ''))));
    const head = ['Property', 'Tenant', 'Contact', 'Lease starts', 'Lease ends', 'Status', ''].map(h => e('th', {key: h, style: {textAlign: 'left', padding: '7px 10px', fontSize: 10.5, fontWeight: 600, color: MPC.mute, background: MPC.bg, borderBottom: '1px solid ' + MPC.line2}}, h));
    const tbl = rows => e('div', {style: {overflowX: 'auto', margin: '-12px -14px'}}, e('table', {style: {width: '100%', borderCollapse: 'collapse'}}, e('thead', null, e('tr', null, head)), e('tbody', null, rows)));
    return e('div', null, e('div', {style: {marginBottom: 12}}, props),
      e('div', {style: {marginBottom: 12}}, card('Current tenants', CP_IC.users, btn('Add tenant', CP_IC.users, true, () => PP.tenantForm(), true), lettings.length ? tbl(lettings.map(tRow)) : empty('No tenants right now. Add one when a property is let; they get their own login and buy water in their own name.'))),
      card('Previous tenants', MP_IC.clock, null, past.length ? tbl(past.map(tRow)) : empty('Tenants who moved out are listed here. Their access ends with the lease; their purchase history stays theirs.')),
      e('div', {style: {fontSize: 11, color: MPC.mute, marginTop: 10, lineHeight: 1.5}}, 'A lease with an end date ends by itself the day after, and you get a reminder a week before. Ending a lease removes the meter from the tenant\'s account and you buy its water again.')); };

  // my account: profile, KYC, password, alerts
  const accountTab = () => { const k = A.kyc, req = (D_.kycRequests || [])[0], pending = req && req.status === 'pending';
    const kycPill = k.status === 'verified' ? pill('Verified', MPC.okText, MPC.okBg) : pill('Not verified yet', MPC.warnText, MPC.warnBg);
    const grid = kids => e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 14}}, kids);
    const profile = card('Profile & contact', MP_IC.user, previewId ? null : link('Edit', () => PP.contactForm(), MP_IC.edit), grid([
      e('div', {key: 1}, kv('Account number', A.accountNo)), e('div', {key: 2}, kv('Account type', (MW_KIND[A.kind] || A.kind) + ' · ' + (MW_REL[A.relationship] || A.relationship))),
      e('div', {key: 3}, kv('Mobile (tokens & alerts)', A.phone || 'Not set')), e('div', {key: 4}, kv('Email', A.email || 'Not set')),
      e('div', {key: 5}, kv('Sign-in email', (MW().user || {}).isCustomer ? MW().user.email : '—'))]));
    const kyc = card('My details (KYC)', MP_IC.shield, kycPill, e('div', null,
      grid([e('div', {key: 1}, kv('Full name', k.name)), e('div', {key: 2}, kv('ID', k.idTypeLabel ? k.idTypeLabel + ' · ' + (k.idNumber || '') : 'Not on record')),
        e('div', {key: 3}, kv('Physical address', k.physicalAddress || 'Not on record')), e('div', {key: 4}, kv('Postal address', k.postalAddress || 'Not on record'))]),
      e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, padding: '9px 11px', background: MPC.bg, border: '1px solid ' + MPC.line2, borderRadius: 7, flexWrap: 'wrap'}},
        e('span', {style: {color: MPC.blue}}, ic(MP_IC.shield, 15)),
        e('span', {style: {flex: '1 1 240px', fontSize: 11.5, color: MPC.ink2}}, pending ? 'Your update sent on ' + dshort(req.at) + ' is being reviewed by Leeroy Systems.' : req && req.status === 'rejected' ? 'Your last update was not accepted: ' + (req.note || '') : 'These details can only be changed by Leeroy Systems. Send an update with proof and we will check it.'),
        pending || previewId ? null : btn('Request an update', MP_IC.edit, false, () => PP.kycForm(), true)),
      req && req.documents && req.documents.length ? e('div', {style: {marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap'}}, req.documents.map(d => e('a', {key: d.id, href: '/api/portal/kyc/documents/' + d.id, style: {fontSize: 11, color: MPC.blue, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', gap: 4, alignItems: 'center'}}, ic(CP_IC.download, 12), d.kindLabel + ' · ' + d.filename))) : null));
    const security = card('Password', MP_IC.shield, null, e('div', {style: {display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap'}},
      e('span', {style: {flex: '1 1 240px', fontSize: 11.5, color: MPC.ink2}}, 'Change the password you sign in with. Forgot it? Use “Forgot your password?” on the sign-in page.'),
      previewId ? null : btn('Change password', MP_IC.shield, false, () => window.Mowana.myAccount(), true)));
    const notif = card('Alerts & reminders', CP_IC.bellOn, null, e('div', {style: {display: 'flex', flexDirection: 'column', gap: 10}},
      [['SMS to ' + (A.phone || 'your mobile'), al.sms, () => PP.saveAlerts({sms: !al.sms, email: al.email, low_balance_l: al.lowBalanceL})],
        ['Email to ' + (A.email || 'your email'), al.email, () => PP.saveAlerts({sms: al.sms, email: !al.email, low_balance_l: al.lowBalanceL})]].map(r => e('div', {key: r[0], style: {display: 'flex', alignItems: 'center', gap: 10, fontSize: 11.5, color: MPC.ink2}}, e('span', {style: {flex: 1}}, r[0]), toggle(r[1], r[2]))),
      e('div', {style: {display: 'flex', alignItems: 'center', gap: 10, fontSize: 11.5, color: MPC.ink2}}, e('span', {style: {flex: 1}}, 'Low balance alert below'), link(al.lowBalanceL ? N(al.lowBalanceL) + ' L' : 'Off', () => PP.thresholdForm(), MP_IC.edit)),
      e('div', {style: {fontSize: 10.5, color: MPC.mute}}, 'Leak alerts are always shown here and sent by SMS when SMS is on.')));
    return e('div', null, row([col('p', 420, 1, profile), col('s', 320, 1, [e('div', {key: 1}, security), e('div', {key: 2}, notif)])]), e('div', null, kyc)); };

  // purchases tab: full history
  const purchasesTab = () => { const all = D_.purchases || [];
    return row([col('p', 520, 2, card('Purchases & tokens', MP_IC.token, all.length ? statement : null, !all.length ? empty('Your purchases and their tokens will be listed here.') : e('div', {style: {margin: '-6px 0'}}, all.map((p, k) => pRow(p, k, k === all.length - 1))))), col('b', 320, 1, balance)], 0); };

  let body;
  if (tab === 'Usage') body = sel ? row([col('u', 560, 2, usage), col('s', 320, 1, [e('div', {key: 1}, when), e('div', {key: 2}, compare)])], 0) : noMeter;
  else if (tab === 'Purchases') body = purchasesTab();
  else if (tab === 'Support') body = e('div', null, row([col('h', 420, 1, help), col('t', 420, 1, tickets)]), alerts);
  else if (tab === 'Tenants' && A.isLandlord) body = tenantsTab();
  else if (tab === 'My account') body = accountTab();
  else body = e('div', null,
    props ? e('div', {style: {marginBottom: 12}}, props) : null,
    row([col('w', 560, 2, welcome), col('b', 320, 1, balance)]),
    sel ? row([col('u', 560, 2, usage), col('wh', 320, 1, when)]) : null,
    row([col('p', 340, 1, purchases), sel ? col('m', 300, 1, myMeter) : null, col('a', 300, 1, [e('div', {key: 1}, alerts), sel ? e('div', {key: 2}, compare) : null])].filter(Boolean), 0));

  return wrapBox([back, e('div', {key: 'app', style: Object.assign({}, box, {overflow: 'hidden'})}, topbar, roleStrip, e('div', {style: {padding: 18, background: MPC.bg}}, body))]);
}

// MOWANA: Settings > Integrations: what the customer portal is connected to.
function mwIntegCard(edit) {
  const e = React.createElement, {card, pill, kv} = mpKit(), ig = MW().integrations || {}, PP = window.MowanaPortal || {};
  const mode = m => m === 'test' ? pill('Test mode', MPC.warnText, MPC.warnBg) : m === 'live' ? pill('Connected', MPC.okText, MPC.okBg) : pill('Not connected', MPC.grey, MPC.greyBg);
  const btn = (t, go, pri) => e('span', {onClick: go, style: {padding: '6px 12px', borderRadius: 6, background: pri ? MPC.blue : '#fff', color: pri ? '#fff' : MPC.blue, border: '1px solid ' + (pri ? MPC.blue : '#B8CFE8'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'}}, t);
  const rows = [
    ['sms', 'SMS', MP_IC.phone, 'Tokens, low balance and leak alerts, tenant invitations. Every message is kept in the outbox.', [['Sender ID', (ig.sms || {}).sender]], btn('SMS outbox', () => PP.smsOutbox && PP.smsOutbox())],
    ['vending', 'Vending system', MP_IC.token, 'Validates the meter and issues the STS token after payment.', [['Tariff (test)', 'P ' + ((ig.vending || {}).tariff || 0).toFixed(2) + ' per 1,000 L'], ['Purchase limits', 'P ' + (ig.vending || {}).min + ' – P ' + Number((ig.vending || {}).max || 0).toLocaleString('en-US')]]],
    ['payment', 'Payment gateway', MP_IC.wallet, 'Card and mobile money payments for water bought in the portal.', []],
    ['crm', 'CRM (support tickets)', CP_IC.chat, 'Support requests from the portal. Until it is connected they wait in Mowana and are sent on when it is.', [], btn('Support requests', () => PP.staffTickets && PP.staffTickets())]];
  return e('div', {style: {display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 860}},
    e('div', {style: {fontSize: 11.5, color: MPC.ink2, lineHeight: 1.5, background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 8, padding: '10px 14px'}},
      'The customer portal (', e('b', null, MW().portalHost || 'myaccount'), ') uses these connections. Each can run in ', e('b', null, 'test mode'), ' until its API is supplied: the whole flow works, but no SMS is delivered, no money is taken and tokens are marked TEST.'),
    rows.map(r => e('div', {key: r[0]}, card(r[1], r[2], mode((ig[r[0]] || {}).mode), e('div', null,
      e('div', {style: {fontSize: 11.5, color: MPC.ink2, lineHeight: 1.5, marginBottom: r[4].length ? 10 : 12}}, r[3]),
      r[4].length ? e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 12}}, r[4].map(x => e('div', {key: x[0]}, kv(x[0], x[1])))) : null,
      e('div', {style: {display: 'flex', gap: 8, flexWrap: 'wrap'}}, edit ? btn('Change', () => PP.integrationForm && PP.integrationForm(r[0]), true) : null, r[5] || null))))));
}


// ================================================================ MOWANA: Lesira SPMC prepaid meters
// The ChirpStack codec does not decode Lesira frames; Mowana decodes them (app/Support/Meters/Lesira.php) and adds
// d.lesira (reading, usage, battery, temperature) to the device record. These replace the generic tiles and data card.
function mwLesiraTiles(d, on) {
  const e = React.createElement, {ic} = mpKit(), x = d.lesira, r = x.reading;
  const L = v => v == null ? '—' : N(v) + ' L';
  const dayNote = s => s === 'exact' ? 'midnight to midnight' : s === 'so-far' ? 'since midnight, to the last reading' : s === 'waiting' ? 'no reading since midnight yet' : s === 'partial' ? 'part of the day measured' : 'no readings';
  const batt = x.batteryPct, bTone = batt == null ? MPC.mute : batt < 20 ? MPC.bad : batt < 40 ? MPC.warn : MPC.ok;
  const tiles = [
    ['Meter reading', MP_IC.gauge, r ? fmtM3(r.m3) + ' m³' : '—', r ? N(r.litres) + ' L · meter clock ' + (r.meterTimeLocal || '').slice(0, 16) : 'No reading frame yet', MPC.teal],
    ['Used today', MP_IC.drop, L(x.todayL), dayNote(x.todayState), MPC.blue],
    ['Used yesterday', MP_IC.drop, L(x.yesterdayL), dayNote(x.yesterdayState), MPC.blue],
    ['Last 7 days', MP_IC.chart || MP_IC.drop, L(x.last7L), x.avgDayL != null ? 'average full day ' + N(x.avgDayL) + ' L · ' + x.fullDays + ' days' : x.last7Days + ' days with readings', MPC.blue],
    ['Battery', MP_IC.battery, batt == null ? '—' : batt + '%', 'reported by the meter', bTone, batt != null && batt < 20 ? MPC.bad : null],
    ['Temperature', MP_IC.drop, x.temperatureC == null ? '—' : x.temperatureC + ' °C', 'meter, at the last reading', MPC.teal],
    ['Last contact', MP_IC.clock, relTime(d.device.lastSeenAt), on ? 'Online · reports at midnight' : 'No uplink for over a day', on ? MPC.ok : MPC.bad, on ? null : MPC.bad]
  ];
  return e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 10}}, tiles.map(t => e('div', {key: t[0], style: {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 8, padding: '11px 13px', minWidth: 0}},
    e('div', {style: {display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: MPC.mute, marginBottom: 6}}, ic(t[1], 13, t[4]), t[0]),
    e('div', {style: {fontSize: 17, fontWeight: 600, letterSpacing: '-.4px', color: t[5] || MPC.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}, t[2]),
    e('div', {style: {fontSize: 10.5, color: MPC.mute, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}, title: t[3]}, t[3]))));
}
function mwLesiraData(d, card, kv) {
  const e = React.createElement, x = d.lesira, r = x.reading;
  const rep = (d.events || []).find(u => u.type === 'up' && u.object && u.object.decoded);
  const o = rep ? rep.object : null;
  return card('Meter data', MP_IC.gauge, r ? e('span', {style: {fontSize: 10.5, color: MPC.mute}}, (r.kind === 'midnight' ? 'Midnight data' : 'Live data') + ' · received ' + fmtDT(r.receivedAt)) : null,
    e('div', null,
      r ? e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '10px 12px'}},
        kv('Total reading', fmtM3(r.m3) + ' m³'), kv('Total reading (litres)', N(r.litres) + ' L'), kv('Meter clock', (r.meterTimeLocal || '—') + ' (local)'),
        kv('Battery', x.batteryPct == null ? '—' : x.batteryPct + '%'), kv('Temperature', x.temperatureC == null ? '—' : x.temperatureC + ' °C'),
        kv('Average full day', x.avgDayL != null ? N(x.avgDayL) + ' L' : '—'), kv('Status bytes', x.statusHex ? x.statusHex.toUpperCase() : '—'),
        kv('Frames stored', N(x.framesStored) + (x.since ? ' since ' + fmtDT(x.since).slice(0, 12) : '')))
        : e('div', {style: {fontSize: 11.5, color: MPC.mute, padding: '10px 0'}}, 'No reading frame received yet. The meter sends its reading just after midnight (fPort 60) and on request (fPort 61).'),
      x.ports && x.ports.length ? e('div', {style: {marginTop: 12}}, e('div', {style: {fontSize: 11, fontWeight: 600, color: MPC.mute, marginBottom: 6}}, 'Frames from this meter'),
        e('div', {style: {display: 'flex', flexWrap: 'wrap', gap: 6}}, x.ports.map(p => e('span', {key: p.fPort, title: 'last ' + fmtDT(p.last), style: {fontSize: 10.5, padding: '3px 8px', borderRadius: 12, background: MPC.blueSoft, color: MPC.blue}}, 'p' + p.fPort + ' · ' + p.label + ' ×' + p.count)))) : null,
      e('div', {style: {fontSize: 10.5, color: MPC.mute, marginTop: 10, lineHeight: 1.5}}, 'Decoded by Mowana: the Lesira device profile in ChirpStack does not decode this meter’s frames. Reading (litres), meter clock, battery and temperature come from the midnight and live data frames; the status bytes are shown raw until their meaning is confirmed with Lesira.' + (o ? '' : ''))), {height: '100%'});
}
function mwLesiraPicture(card) {
  const e = React.createElement;
  return card('Device picture', MP_IC.camera, null, e('div', null,
    e('div', {style: {background: '#F7F8FA', border: '1px solid ' + MPC.line2, borderRadius: 6, height: 230, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden'}},
      e('img', {src: 'assets/lesira-meter.webp', alt: 'Lesira SPMC prepaid water meter', style: {maxWidth: '100%', maxHeight: 220, objectFit: 'contain', display: 'block'}})),
    e('div', {style: {marginTop: 9, fontSize: 10.5, color: MPC.mute}}, 'Lesira · SPMC prepaid water meter'),
    e('div', {style: {marginTop: 2, fontSize: 10.5, color: MPC.faint}}, 'Product image. An installation photo can replace it once taken on site.')), {height: '100%'});
}
