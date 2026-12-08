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
      td(a.accountNo, {mono: true, color: MPC.ink2}), td(a.name, {bold: true}), td(MW_REL[a.relationship] || a.relationship), td(a.phone || '—', {color: MPC.mute}),
      td(a.meters.length ? a.meters.map(m => m.label || m.devEui.toUpperCase()).join(', ') : 'None', {color: MPC.ink2}),
      td(a.logins ? (a.logins.length ? a.logins.map(l => l.email).join(', ') : pill('No login', MPC.grey, MPC.greyBg)) : String(a.portalLogins || 0), {color: MPC.ink2}),
      td(e('span', null, portal ? link('Open portal', () => self.setState({screen: 'portal', cpAcct: a.id, cpMeter: null})) : null, edit ? link('Edit', () => M.accountForm && M.accountForm((MW().accounts || []).find(x => x.id === a.id) || a, kind)) : null), {align: 'right'}))))))
    : empty('No ' + label.toLowerCase() + ' client accounts yet.' + (edit ? ' Add one to link the client’s meters and give them a portal login.' : ''));
  return card(label + ' client accounts · ' + rows.length, ICON[screen === 'gov' ? 'gov' : screen], e('span', {style: {display: 'flex', alignItems: 'center', gap: 10}}, e('span', {style: {fontSize: 11, color: MPC.mute}}, 'Stored in Mowana · the register below is the design sample'), btn), body);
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

