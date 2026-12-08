// Mowana customer portal (myaccount): data loading and the portal's dialogs. The screens themselves are drawn by
// mwPortal() in the front end (tools/frontend_extra.js), in the look of the live customer portal design.
(function () {
  'use strict';
  const M = () => window.Mowana;
  const D = () => window.__MOWANA__ || {};
  const st = window.__mwP = window.__mwP || {status: 'idle', sum: {}, cons: {}};
  const redraw = () => { const s = window.__mowanaSelf; if (s) s.setState({mwv: Date.now()}); };
  const q = () => (st.preview ? '?account=' + st.preview : '');
  const P = n => 'P ' + Number(n || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const L = n => Number(n || 0).toLocaleString('en-US') + ' L';
  const data = () => st.data || {};
  const preview = () => { if (st.preview) { M().toast('Preview: only the customer can do this from their own login.', true); return true; } return false; };

  // ---- loading ----
  function load(account, force) {
    const want = account || null;
    if (!force && st.preview === want && (st.status === 'loading' || (st.status === 'ok' && Date.now() - st.at < 60000))) return;
    if (st.preview !== want) { st.data = null; st.sum = {}; st.status = 'idle'; }
    st.preview = want; st.status = 'loading';
    return M().api('GET', '/api/portal' + q()).then(j => { st.data = j; st.status = 'ok'; st.at = Date.now(); st.error = null; redraw(); },
      e => { st.status = 'error'; st.error = e.message; redraw(); });
  }
  function set(j) { if (j) { st.data = j; st.at = Date.now(); } redraw(); }

  function summary(eui) {
    const c = st.sum[eui];
    if (c && (c.status === 'loading' || Date.now() - c.at < 60000)) return c;
    st.sum[eui] = {status: 'loading', at: Date.now(), data: c && c.data};
    M().api('GET', '/api/portal/meters/' + eui + '/summary' + q()).then(j => { st.sum[eui] = {status: 'ok', at: Date.now(), data: j}; redraw(); },
      e => { st.sum[eui] = {status: 'error', at: Date.now(), error: e.message}; redraw(); });
    return st.sum[eui];
  }

  function consumption(eui, unit, count) {
    const k = eui + ':' + unit + ':' + count, c = st.cons[k];
    if (c && (c.status === 'loading' || Date.now() - c.at < 120000)) return c;
    st.cons[k] = {status: 'loading', at: Date.now(), data: c && c.data};
    M().api('GET', '/api/devices/' + eui + '/consumption?unit=' + unit + '&count=' + count).then(j => { st.cons[k] = {status: 'ok', at: Date.now(), data: j}; redraw(); },
      e => { st.cons[k] = {status: 'error', at: Date.now(), error: e.message}; redraw(); });
    return st.cons[k];
  }

  // ---- buying water ----
  function vendable() { return (data().meters || []).filter(m => m.canVend); }
  function buy(devEui, amount) {
    if (preview()) return;
    const d = data(), v = (d.integrations || {}).vending || {}, own = vendable();
    if (!(d.integrations || {}).canBuy) { M().toast('Buying water online opens once the payment gateway and vending system are connected.', true); return; }
    const pick = own.find(m => m.devEui === devEui) || own[0];
    const methods = Object.entries(d.options.payMethods);
    const box = M().dialog('Buy water', [
      {name: 'meter', label: 'Meter', type: 'select', full: true, value: pick ? pick.devEui : 'other',
        options: own.map(m => [m.devEui, (m.label || m.meterNo) + (m.plot ? ' · ' + m.plot : '') + (m.stsNo ? '' : ' (no STS number yet)')]).concat([['other', 'Another meter (enter its number)']])},
      {name: 'other', label: 'Meter or STS number', full: true, value: '', placeholder: 'e.g. 04100012345', hint: 'The 11-digit STS number or the meter number printed on the meter.'},
      {name: 'amount', label: 'Amount (Pula)', type: 'number', value: amount || 100, hint: 'P ' + v.min + ' to P ' + Number(v.max).toLocaleString('en-US') + '. About ' + L(Math.floor(1000 / v.tariff * 100)) + ' per P 100.'},
      {name: 'method', label: 'Pay with', type: 'select', value: 'orange', options: methods},
      {name: 'phone', label: 'Mobile money number', full: true, value: (d.account.phone || '').replace(/^\+267/, ''), placeholder: '71 234 567'}
    ], [{label: 'Continue', run: async val => {
      const meter = val.meter === 'other' ? val.other.trim() : (own.find(m => m.devEui === val.meter) || {}).stsNo || val.meter;
      if (!meter) throw new Error('Enter the meter or STS number.');
      const m = await M().api('POST', '/api/portal/meters/validate', {meter});
      confirmBuy(meter, m, +val.amount, val.method, val.phone);
    }}]);
    const sync = () => { const f = box.form, other = f.meter.value === 'other', card = f.method.value === 'card';
      f.querySelector('[data-for="other"]').style.display = other ? '' : 'none';
      f.querySelector('[data-for="phone"]').style.display = card ? 'none' : ''; };
    box.form.meter.onchange = sync; box.form.method.onchange = sync; sync();
  }
  function confirmBuy(meter, m, amount, method, phone) {
    const d = data(), litres = Math.floor(amount / m.tariff * 1000), test = ((d.integrations || {}).payment || {}).mode === 'test';
    M().dialog('Confirm your purchase', [
      {section: 'Meter checked: ' + m.meterNo + (m.stsNo ? ' · STS ' + m.stsNo : '') + (m.own ? (m.plot ? ' · ' + m.plot : '') : (m.holder ? ' · registered to ' + m.holder : ''))},
      {name: 'x1', label: 'You pay', value: P(amount), readonly: true},
      {name: 'x2', label: 'You get about', value: L(litres), readonly: true},
      {name: 'x3', label: 'Paid with', value: d.options.payMethods[method] + (method === 'card' ? '' : ' · ' + phone), readonly: true, full: true},
      test ? {section: 'Test mode: no money is taken and the token is a TEST token that will not load on the meter.'} : null
    ].filter(Boolean), [{label: 'Pay ' + P(amount), run: async () => {
      const j = await M().api('POST', '/api/portal/purchases', {meter, amount, method, phone: method === 'card' ? null : phone});
      set(j.portal); tokenDialog(j.purchase);
    }}]);
  }
  function tokenDialog(p) {
    const box = M().dialog(p.test ? 'Your TEST token' : 'Your token', [
      {section: (p.test ? 'Test mode: this token will not load on a meter. ' : '') + 'Meter ' + p.meterNo + ' · ' + P(p.amount) + ' · ' + L(p.litres || 0) + ' · reference ' + p.reference},
      {name: 'token', label: 'Token', value: p.token || '—', readonly: true, full: true, hint: 'Also sent to you by SMS. Smart meters load it automatically; you can also enter it on the meter keypad.'}
    ], [{label: 'Copy token', run: async v => { try { await navigator.clipboard.writeText(v.token.replace(/\s/g, '')); } catch (e) { box.form.token.select(); document.execCommand('copy'); } M().toast('Token copied'); return true; }}]);
    box.form.token.style.cssText += ';font-size:17px;font-weight:600;letter-spacing:1px;height:42px';
  }

  // ---- support ----
  function ticket(category, devEui) {
    if (preview()) return;
    const d = data(), meters = d.meters || [];
    M().dialog('Contact support', [
      {name: 'category', label: 'What is it about?', type: 'select', value: category || 'meter', options: Object.entries(d.options.ticketCategories)},
      {name: 'dev_eui', label: 'Meter', type: 'select', value: devEui || (meters[0] || {}).devEui || '', options: [['', 'Not about a meter']].concat(meters.map(m => [m.devEui, (m.label || m.meterNo) + (m.plot ? ' · ' + m.plot : '')]))},
      {name: 'subject', label: 'Subject', full: true, value: '', placeholder: 'e.g. Water running at night'},
      {name: 'body', label: 'Tell us more', type: 'textarea', rows: 5, full: true, value: '', hint: 'Where, since when, and anything you have tried. For a burst pipe also call +267 395 0000.'}
    ], [{label: 'Send to support', run: async v => {
      const j = await M().api('POST', '/api/portal/tickets', Object.assign({}, v, {dev_eui: v.dev_eui || null}));
      set(j.portal); M().toast('Sent. Your reference is ' + j.ticket.reference);
    }}]);
  }

  // ---- landlord: tenants ----
  function tenantForm(devEui) {
    if (preview()) return;
    const d = data(), letting = (d.tenancies || []).filter(t => t.active).map(t => t.devEui);
    const free = (d.meters || []).filter(m => m.link === 'owner' && letting.indexOf(m.devEui) < 0);
    if (!free.length) { M().toast('All your properties have a tenant. End a lease first.', true); return; }
    M().dialog('Add a tenant', [
      {name: 'dev_eui', label: 'Property', type: 'select', full: true, value: devEui || free[0].devEui, options: free.map(m => [m.devEui, (m.plot || m.label || m.meterNo) + ' · meter ' + m.meterNo])},
      {name: 'name', label: 'Tenant name', value: ''},
      {name: 'phone', label: 'Tenant mobile', value: '', placeholder: '71 234 567'},
      {name: 'email', label: 'Tenant email (for their login)', type: 'email', value: '', full: true, hint: 'With an email the tenant gets their own login and an SMS link to set a password. Without one, they only get SMS.'},
      {name: 'starts_on', label: 'Lease starts', type: 'date', value: new Date().toISOString().slice(0, 10)},
      {name: 'ends_on', label: 'Lease ends (optional)', type: 'date', value: '', hint: 'The tenant loses access to the meter the day after.'},
      {section: 'While the lease runs the tenant buys water for this property in their own name; you can still follow its balance.'}
    ], [{label: 'Add tenant', run: async v => {
      set(await M().api('POST', '/api/portal/tenancies', Object.assign({}, v, {email: v.email || null, ends_on: v.ends_on || null})));
      M().toast(v.name + ' added. They were sent an SMS.');
    }}]);
  }
  function leaseForm(t) {
    if (preview()) return;
    M().dialog('Lease: ' + t.tenant, [
      {section: (t.plot || '') + ' · since ' + t.startsOn},
      {name: 'ends_on', label: 'Lease ends', type: 'date', value: t.endsOn || '', full: true, hint: 'Leave empty for no end date.'}
    ], [{label: 'Save', run: async v => { set(await M().api('PUT', '/api/portal/tenancies/' + t.id, {ends_on: v.ends_on || null})); M().toast('Lease updated'); }},
      {label: 'End lease now', left: true, cls: 'bad', run: async () => {
        if (!confirm('End ' + t.tenant + '\'s lease now? They lose access to this meter today and you buy its water again.')) return true;
        set(await M().api('POST', '/api/portal/tenancies/' + t.id + '/end', {reason: 'Ended by the landlord'})); M().toast('Lease ended');
      }}]);
  }

  // ---- my account ----
  function contactForm() {
    if (preview()) return;
    const a = data().account;
    M().dialog('Contact details', [
      {section: 'Where we send your tokens, alerts and messages.'},
      {name: 'phone', label: 'Mobile number', value: (a.phone || '').replace(/^\+267/, ''), placeholder: '71 234 567'},
      {name: 'email', label: 'Email', type: 'email', value: a.email || ''}
    ], [{label: 'Save', run: async v => { set(await M().api('PUT', '/api/portal/contact', v)); M().toast('Contact details saved'); }}]);
  }
  function kycForm() {
    if (preview()) return;
    const d = data(), k = d.account.kyc, kinds = Object.entries(d.options.docKinds);
    if ((d.kycRequests || []).some(r => r.status === 'pending')) { M().toast('Your last update is still being reviewed.', true); return; }
    const box = M().dialog('Update my details (KYC)', [
      {section: 'Your details are checked by Leeroy Systems before they change. Fill in only what has changed and attach proof.'},
      {name: 'name', label: 'Full name', value: '', placeholder: k.name, full: true},
      {name: 'id_type', label: 'ID type', type: 'select', value: '', options: [['', 'No change']].concat(Object.entries(d.options.idTypes))},
      {name: 'id_number', label: 'ID number', value: '', placeholder: 'No change'},
      {name: 'physical_address', label: 'Physical address', value: '', placeholder: k.physicalAddress || 'No change', full: true},
      {name: 'postal_address', label: 'Postal address', value: '', placeholder: k.postalAddress || 'No change', full: true},
      {name: 'kind1', label: 'Document', type: 'select', value: 'id_copy', options: kinds}, {name: 'file1', label: 'File (PDF, JPG or PNG, 5 MB)', type: 'file', value: ''},
      {name: 'kind2', label: 'Second document', type: 'select', value: 'proof_of_address', options: kinds}, {name: 'file2', label: 'File', type: 'file', value: ''},
      {name: 'message', label: 'Note for Leeroy Systems (optional)', type: 'textarea', rows: 2, full: true, value: ''}
    ], [{label: 'Send for review', run: async v => {
      const fd = new FormData();
      ['name', 'id_type', 'id_number', 'physical_address', 'postal_address', 'message'].forEach(f => { if (v[f]) fd.append(f, v[f]); });
      let n = 0;
      [1, 2].forEach(i => { const f = box.form['file' + i].files[0]; if (f) { fd.append('documents[' + n + '][kind]', v['kind' + i]); fd.append('documents[' + n + '][file]', f); n++; } });
      const r = await fetch('/api/portal/kyc', {method: 'POST', credentials: 'same-origin', body: fd, headers: {Accept: 'application/json', 'X-CSRF-TOKEN': D().csrf || '', 'X-Requested-With': 'XMLHttpRequest'}});
      let j = null; try { j = await r.json(); } catch (e) { /* empty */ }
      if (!r.ok) throw new Error(j && j.errors ? Object.values(j.errors).flat().join(' ') : (j && (j.message || j.error)) || 'Could not send (HTTP ' + r.status + ')');
      set(j); M().toast('Sent for review. We will let you know here.');
    }}]);
    box.form.querySelectorAll('input[type=file]').forEach(x => { x.accept = '.pdf,.jpg,.jpeg,.png'; x.style.paddingTop = '6px'; });
  }
  async function saveAlerts(v) {
    if (preview()) return;
    try { set(await M().api('PUT', '/api/portal/alerts', v)); M().toast('Alert settings saved'); } catch (e) { M().toast(e.message, true); }
  }
  function thresholdForm() {
    if (preview()) return;
    const a = data().account.alerts;
    M().dialog('Low balance alert', [
      {name: 'low_balance_l', label: 'Alert me when less than (litres) is left', type: 'number', value: a.lowBalanceL, full: true, hint: 'A household of 4 uses about 500 L a day. Set 0 to switch the alert off.'}
    ], [{label: 'Save', run: async v => saveAlerts({sms: a.sms, email: a.email, low_balance_l: +v.low_balance_l || 0})}]);
  }
  function readAlerts() {
    if (st.preview || !(data().alerts || []).some(x => !x.read)) return;
    M().api('POST', '/api/portal/alerts/read', {}).then(() => { (data().alerts || []).forEach(x => { x.read = true; }); redraw(); }, () => {});
  }


  // ---- staff (Mowana): KYC review, support requests, integrations, SMS outbox ----
  const FIELD = {name: 'Full name', id_type: 'ID type', id_number: 'ID number', physical_address: 'Physical address', postal_address: 'Postal address'};
  async function kycReview() {
    try {
      const list = await M().api('GET', '/api/admin/kyc?status=pending'), edit = ((D().perms || {})['customers.manage'] || 0) >= 2;
      if (!list.length) { M().dialog('KYC requests', [{section: 'No KYC updates are waiting for review.'}], []); return; }
      const r = list[0];
      const box = M().dialog('KYC request ' + 1 + ' of ' + list.length + ' · ' + r.account.name + ' (' + r.account.accountNo + ')', [
        {section: 'Sent ' + new Date(r.at).toLocaleString() + (r.by ? ' by ' + r.by : '') + (r.message ? ' · “' + r.message + '”' : '')}
      ].concat(r.changes.map(c => ({name: 'c_' + c.field, label: FIELD[c.field] + (c.from ? ' (now: ' + c.from + ')' : ''), value: c.to, readonly: true, full: true})))
        .concat(r.documents.length ? [{section: 'Documents'}] : [{section: 'No documents attached.'}])
        .concat(edit ? [{name: 'note', label: 'Note to the customer (needed to reject)', full: true, value: ''}] : []),
        edit ? [{label: 'Approve', run: async () => { await M().api('POST', '/api/admin/kyc/' + r.id, {decision: 'approve'}); await M().refresh(); M().toast('Approved: the details were updated'); if (list.length > 1) setTimeout(kycReview, 50); }},
          {label: 'Reject', left: true, cls: 'bad', run: async v => { await M().api('POST', '/api/admin/kyc/' + r.id, {decision: 'reject', note: v.note}); await M().refresh(); M().toast('Rejected'); if (list.length > 1) setTimeout(kycReview, 50); }}] : []);
      const docs = document.createElement('div'); docs.className = 'full';
      docs.innerHTML = r.documents.map(d => '<a href="/api/portal/kyc/documents/' + d.id + '" style="display:block;font-size:12px;font-weight:600;color:#00468C;margin:2px 0">' + M().esc(d.kindLabel + ' · ' + d.filename + ' (' + Math.round(d.size / 1024) + ' KB)') + '</a>').join('');
      const secs = box.form.querySelectorAll('.mw-sec'); secs[secs.length - 1].after(docs);
    } catch (e) { M().toast(e.message, true); }
  }
  async function staffTickets() {
    try {
      const list = await M().api('GET', '/api/admin/tickets');
      const ig = (D().integrations || {}).crm || {};
      M().dialog('Support requests from the portal', list.length ? [{section: (ig.mode === 'off' ? 'The CRM is not connected: requests wait here and are sent when it is (Settings › Integrations). ' : '') + list.length + ' most recent'}]
        .concat(list.slice(0, 40).map(t => ({name: 't' + t.id, label: t.reference + ' · ' + t.categoryLabel + ' · ' + (t.account || '') + ' · ' + new Date(t.at).toLocaleDateString() + ' · ' + (t.crm === 'sent' ? 'in CRM ' + (t.crmRef || '') : 'waiting for CRM'),
          type: 'textarea', rows: 2, value: t.subject + ' — ' + t.body, full: true})))
        : [{section: 'No support requests yet.'}], []);
    } catch (e) { M().toast(e.message, true); }
  }
  function integrationForm(name) {
    const ig = (D().integrations || {})[name] || {}, modes = [['off', 'Not connected'], ['test', 'Test mode (no real SMS, money or tokens)']];
    const fields = [{name: 'mode', label: 'Mode', type: 'select', value: ig.mode, options: modes, full: true,
      hint: 'The real ' + {sms: 'SMS provider', vending: 'vending system', payment: 'payment gateway', crm: 'CRM'}[name] + ' is added here once its API details are supplied.'}];
    if (name === 'sms') fields.push({name: 'sender', label: 'Sender ID', value: ig.sender, hint: 'Up to 11 letters or digits.'});
    if (name === 'vending') fields.push({name: 'tariff', label: 'Test tariff: Pula per 1,000 L', type: 'number', value: ig.tariff},
      {name: 'min', label: 'Smallest purchase (P)', type: 'number', value: ig.min}, {name: 'max', label: 'Largest purchase (P)', type: 'number', value: ig.max});
    M().dialog({sms: 'SMS', vending: 'Vending system', payment: 'Payment gateway', crm: 'CRM (support tickets)'}[name], fields, [{label: 'Save', run: async v => {
      const j = await M().api('PUT', '/api/admin/integrations/' + name, v); await M().refresh();
      M().toast('Saved' + (j.ticketsSent ? ': ' + j.ticketsSent + ' waiting requests sent to the CRM' : ''));
    }}]);
  }
  async function smsOutbox() {
    try {
      const list = await M().api('GET', '/api/admin/sms'), label = {sent: 'sent', test: 'test mode, not delivered', not_sent: 'not sent: SMS not connected', failed: 'failed'};
      M().dialog('SMS outbox', list.length ? [{section: list.length + ' most recent messages'}].concat(list.slice(0, 50).map(m => ({name: 's' + m.id, type: 'textarea', rows: 2, full: true,
        label: new Date(m.at).toLocaleString() + ' · ' + m.to + ' · ' + m.purpose.replace('_', ' ') + ' · ' + (label[m.status] || m.status), value: m.body}))) : [{section: 'No SMS messages yet.'}], []);
    } catch (e) { M().toast(e.message, true); }
  }

  window.MowanaPortal = {kycReview, staffTickets, integrationForm, smsOutbox, state: st, load, summary, consumption, buy, tokenDialog, ticket, tenantForm, leaseForm, contactForm, kycForm, saveAlerts, thresholdForm, readAlerts, vendable};
})();
