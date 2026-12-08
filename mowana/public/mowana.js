// Mowana: connects the Leeroy MDMS front end to the Laravel back end (sign-out, users, roles, modules, customer accounts).
// window.__MOWANA__ is written into the page by the server. After every change we reload it from /api/bootstrap and
// re-render the app, so what you see is always what the database holds.
(function () {
  'use strict';
  const D = () => window.__MOWANA__ || {};
  const css = `
.mw-ov{position:fixed;inset:0;background:rgba(16,24,40,.42);z-index:5000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:48px 14px;font-family:Roboto,system-ui,sans-serif}
.mw-dlg{background:#fff;border-radius:10px;width:100%;max-width:520px;box-shadow:0 12px 40px rgba(16,24,40,.25);color:#181D23}
.mw-dlg h3{margin:0;font-size:15px;font-weight:600;padding:15px 18px;border-bottom:1px solid #ECEEF1}
.mw-bd{padding:14px 18px;display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}
.mw-bd .full{grid-column:1/-1}
.mw-bd label{display:block;font-size:11.5px;font-weight:600;color:#3A424C;margin-bottom:4px}
.mw-bd input,.mw-bd select,.mw-bd textarea{width:100%;box-sizing:border-box;height:34px;border:1px solid #D2D6DC;border-radius:6px;padding:0 9px;font:inherit;font-size:12.5px;background:#fff}
.mw-bd textarea{height:auto;padding:7px 9px;font-family:ui-monospace,Menlo,monospace;font-size:11.5px}
.mw-bd input:focus,.mw-bd select:focus,.mw-bd textarea:focus{outline:2px solid #00468C33;border-color:#00468C}
.mw-hint{font-size:10.5px;color:#767E89;margin-top:3px;line-height:1.4}
.mw-sec{grid-column:1/-1;font-size:11px;font-weight:600;color:#767E89;padding-top:6px;border-top:1px solid #F0F2F4;margin-top:2px}
.mw-err{grid-column:1/-1;background:#FAE8E6;color:#8E1F18;border:1px solid #F0C4C0;border-radius:6px;padding:8px 10px;font-size:12px;display:none}
.mw-ft{padding:12px 18px;border-top:1px solid #ECEEF1;display:flex;gap:8px;align-items:center}
.mw-btn{height:34px;padding:0 14px;border-radius:6px;border:1px solid #D2D6DC;background:#fff;color:#2B323A;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.mw-btn.pri{background:#00468C;border-color:#00468C;color:#fff}.mw-btn.bad{color:#B3261E;border-color:#F0C4C0}
.mw-btn[disabled]{opacity:.55;cursor:default}
.mw-toast{position:fixed;right:18px;bottom:18px;z-index:6000;padding:10px 14px;border-radius:7px;font:600 12.5px Roboto,system-ui,sans-serif;color:#fff;background:#237A48;box-shadow:0 6px 20px rgba(16,24,40,.2);max-width:360px}
.mw-toast.bad{background:#B3261E}
.mw-cust [data-lm-aside],.mw-cust main>header{display:none!important}
.mw-banner{position:fixed;left:50%;transform:translateX(-50%);bottom:10px;z-index:1300;background:#FAF0DC;color:#965A00;font:600 11px Roboto,system-ui,sans-serif;padding:4px 10px;border-radius:12px;border:1px solid #EFDDB8;pointer-events:none}`;

  function ready(fn) { document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn(); }
  ready(() => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    if ((D().user || {}).isCustomer) document.body.classList.add('mw-cust'); // customers: the portal fills the page
    const b = document.createElement('div'); b.className = 'mw-banner'; b.textContent = D().onPortalHost ? 'Pre-production test site · purchases and SMS in test mode' : 'Mowana test environment · live data'; document.body.appendChild(b);
  });

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  function toast(msg, bad) {
    document.querySelectorAll('.mw-toast').forEach(x => x.remove());
    const t = document.createElement('div'); t.className = 'mw-toast' + (bad ? ' bad' : ''); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 2800);
  }

  async function api(method, url, body) {
    const r = await fetch(url, {method, credentials: 'same-origin', headers: {'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': D().csrf || '', 'X-Requested-With': 'XMLHttpRequest'}, body: body ? JSON.stringify(body) : undefined});
    if (r.status === 401) { location.href = '/login'; throw new Error('Signed out'); }
    if (r.status === 419) { throw new Error('Your session expired. Reload the page and try again.'); }
    let j = null; try { j = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) {
      const errs = j && j.errors ? Object.values(j.errors).flat() : null;
      const err = new Error(errs && errs.length ? errs.join(' ') : (j && (j.error || j.message)) || 'Request failed (HTTP ' + r.status + ')');
      err.errors = j && j.errors; throw err;
    }
    return j;
  }

  async function refresh() {
    const j = await api('GET', '/api/bootstrap');
    window.__MOWANA__ = j;
    const self = window.__mowanaSelf;
    if (self) self.setState({mwv: Date.now()});
  }

  // ---- generic dialog: fields [{name,label,type,value,options,full,hint,section}] ----
  function dialog(title, fields, actions) {
    const ov = document.createElement('div'); ov.className = 'mw-ov';
    const field = f => {
      if (f.section) return `<div class="mw-sec">${esc(f.section)}</div>`;
      const id = 'mw-' + f.name, full = f.full ? ' full' : '';
      let input;
      if (f.type === 'select') input = `<select id="${id}" name="${f.name}">${f.options.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(f.value) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
      else if (f.type === 'textarea') input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" spellcheck="false">${esc(f.value)}</textarea>`;
      else input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value)}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''} autocomplete="${f.autocomplete || (f.type === 'password' ? 'new-password' : 'off')}"${f.readonly ? ' readonly' : ''}${f.max ? ` max="${esc(f.max)}"` : ''}>`;
      return `<div class="${full.trim()}" data-for="${f.name}"><label for="${id}">${esc(f.label)}</label>${input}${f.hint ? `<div class="mw-hint">${esc(f.hint)}</div>` : ''}</div>`;
    };
    ov.innerHTML = `<div class="mw-dlg" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><form class="mw-bd" novalidate>${fields.map(field).join('')}<div class="mw-err"></div></form>
      <div class="mw-ft">${actions.filter(a => a.left).map((a, i) => `<button type="button" class="mw-btn ${a.cls || ''}" data-l="${i}">${esc(a.label)}</button>`).join('')}<span style="flex:1"></span>
      <button type="button" class="mw-btn" data-x="1">Cancel</button>${actions.filter(a => !a.left).map((a, i) => `<button type="button" class="mw-btn ${a.cls || 'pri'}" data-r="${i}">${esc(a.label)}</button>`).join('')}</div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    const form = ov.querySelector('form'), err = ov.querySelector('.mw-err');
    const values = () => Object.fromEntries([...form.elements].filter(x => x.name).map(x => [x.name, x.value]));
    const run = async (a, btn) => {
      err.style.display = 'none';
      ov.querySelectorAll('button').forEach(x => x.disabled = true);
      try { const keep = await a.run(values(), ov); if (keep !== true) close(); }
      catch (e) { err.textContent = e.message; err.style.display = 'block'; }
      finally { ov.querySelectorAll('button').forEach(x => x.disabled = false); }
    };
    ov.querySelector('[data-x]').onclick = close;
    actions.filter(a => a.left).forEach((a, i) => { ov.querySelector(`[data-l="${i}"]`).onclick = e => run(a, e.target); });
    actions.filter(a => !a.left).forEach((a, i) => { ov.querySelector(`[data-r="${i}"]`).onclick = e => run(a, e.target); });
    form.addEventListener('submit', e => { e.preventDefault(); });
    const first = form.querySelector('input,select,textarea'); if (first) first.focus();
    return {ov, form, values};
  }

  // ---- users ----
  function userForm(u) {
    const d = D(), isNew = !u, cust = u && u.isCustomer, roles = (d.roles || []).filter(r => cust ? r.isCustomer : !r.isCustomer);
    const fields = [
      {name: 'name', label: 'Full name', value: u ? u.name : ''},
      {name: 'email', label: 'Email (sign-in)', type: 'email', value: u ? u.email : ''},
      {name: 'title', label: 'Job title', value: u ? u.title : '', placeholder: 'e.g. Revenue Analyst'},
      {name: 'scope', label: 'Scope / zones', value: u ? u.scope : '', placeholder: 'e.g. Gaborone'},
      {name: 'role_id', label: 'Role', type: 'select', value: u ? u.roleId : (roles.find(r => r.slug === 'viewer') || roles[0] || {}).id, options: roles.map(r => [r.id, r.name])},
      {name: 'status', label: 'Status', type: 'select', value: u ? u.status : 'active', options: [['active', 'Active'], ['suspended', 'Suspended']]},
      cust ? {name: 'customer_account_id', label: 'Customer account', type: 'select', value: u.accountId, full: true, options: (d.accounts || []).map(a => [a.id, a.name + ' · ' + a.accountNo])} : null,
      {name: 'password', label: isNew ? 'Password' : 'New password', type: 'password', value: '', full: true,
        hint: isNew ? 'At least 10 characters. Share it with the user securely; they sign in at this site.' : 'Leave empty to keep the current password. At least 10 characters.'}
    ].filter(Boolean);
    const actions = [{label: isNew ? 'Create user' : 'Save changes', run: async v => {
      const body = {name: v.name, email: v.email, title: v.title, scope: v.scope, role_id: +v.role_id, status: v.status};
      if (cust) body.customer_account_id = +v.customer_account_id;
      if (v.password) body.password = v.password;
      await api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/users' : '/api/admin/users/' + u.id, body);
      await refresh(); toast(isNew ? 'User created' : 'User saved');
    }}];
    if (!isNew) actions.push({label: 'Reset link', left: true, run: async () => { await resetLink(u); }});
    if (!isNew && u.id !== (d.user || {}).id) actions.push({label: 'Delete user', left: true, cls: 'bad', run: async () => {
      if (!confirm('Delete ' + u.name + '? They will no longer be able to sign in.')) return true;
      await api('DELETE', '/api/admin/users/' + u.id); await refresh(); toast('User deleted');
    }});
    dialog(isNew ? 'Invite user' : 'Edit ' + u.name, fields, actions);
  }

  // ---- roles ----
  function roleForm(r) {
    const d = D(), isNew = !r;
    const fields = [
      {name: 'name', label: 'Role name', value: r ? r.name : '', full: true},
      {name: 'description', label: 'Description', value: r ? r.description : '', full: true}
    ];
    if (isNew) fields.push({name: 'copy_from', label: 'Start with the permissions of', type: 'select', value: '', full: true,
      options: [['', 'Nothing (no access)']].concat((d.roles || []).filter(x => !x.isCustomer).map(x => [x.id, x.name]))});
    const actions = [{label: isNew ? 'Create role' : 'Save', run: async v => {
      const body = {name: v.name, description: v.description};
      if (isNew && v.copy_from) body.copy_from = +v.copy_from;
      await api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/roles' : '/api/admin/roles/' + r.id, body);
      await refresh(); toast(isNew ? 'Role created' : 'Role saved');
    }}];
    if (!isNew && !r.isSystem) actions.push({label: 'Delete role', left: true, cls: 'bad', run: async () => {
      if (!confirm('Delete the ' + r.name + ' role?')) return true;
      await api('DELETE', '/api/admin/roles/' + r.id); await refresh(); toast('Role deleted');
    }});
    dialog(isNew ? 'New role' : 'Role: ' + r.name, fields, actions);
  }

  async function setLevel(role, key, level) {
    try { await api('PUT', '/api/admin/roles/' + role.id, {levels: {[key]: level}}); await refresh(); }
    catch (e) { toast(e.message, true); }
  }

  // ---- modules ----
  async function setModule(m) {
    const off = m.enabled;
    if (off && m.key === 'portal' && !confirm('Switch off the customer portal? Customers will be signed out and cannot sign in until it is switched on again.')) return;
    try { await api('PUT', '/api/admin/modules/' + m.key, {enabled: !off}); await refresh(); toast(m.name + (off ? ' switched off' : ' switched on')); }
    catch (e) { toast(e.message, true); }
  }

  // ---- customer accounts ----
  // Meters are edited one per line: DEVEUI | label | plot | owner/occupant | vend yes/no
  const meterLines = a => (a ? a.meters : []).map(m => [m.devEui.toUpperCase(), m.label || '', m.plot || '', m.link, m.canVend ? 'yes' : 'no'].concat(m.stsNo ? [m.stsNo] : []).join(' | ')).join('\n');
  function parseMeters(txt) {
    return txt.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => {
      const p = l.split('|').map(x => x.trim());
      if (!/^[0-9a-fA-F]{16}$/.test(p[0] || '')) throw new Error('Meter line ' + (i + 1) + ': the first value must be the 16-character DevEUI.');
      const link = (p[3] || 'owner').toLowerCase();
      if (['owner', 'occupant'].indexOf(link) < 0) throw new Error('Meter line ' + (i + 1) + ': the 4th value must be owner or occupant.');
      if (p[5] && !/^\d{11,20}$/.test(p[5])) throw new Error('Meter line ' + (i + 1) + ': the 6th value is the STS number (11 to 20 digits).');
      return {dev_eui: p[0], label: p[1] || null, plot: p[2] || null, link, can_vend: !/^(no|n|false|0)$/i.test(p[4] || 'yes'), sts_no: p[5] || null};
    });
  }
  function accountForm(a, kind) {
    const isNew = !a, hasLogin = a && a.logins && a.logins.length;
    const fields = [
      {name: 'account_no', label: 'Account number', value: a ? a.accountNo : '', placeholder: 'e.g. DOM-204137'},
      {name: 'name', label: 'Customer name', value: a ? a.name : ''},
      {name: 'kind', label: 'Type', type: 'select', value: a ? a.kind : (kind || 'domestic'), options: [['domestic', 'Domestic'], ['business', 'Business'], ['government', 'Government']]},
      {name: 'relationship', label: 'Relationship', type: 'select', value: a ? a.relationship : (kind && kind !== 'domestic' ? 'owner_occupier' : 'tenant'), options: [['tenant', 'Tenant'], ['landlord', 'Landlord'], ['owner_occupier', 'Owner-occupier'], ['property_owner', 'Property owner']]},
      {name: 'phone', label: 'Mobile (SMS)', value: a ? a.phone : '', placeholder: '+267 …'},
      {name: 'email', label: 'Email', type: 'email', value: a ? a.email : ''},
      {section: 'KYC · customers can only ask for changes; they are reviewed under KYC requests'},
      {name: 'id_type', label: 'ID type', type: 'select', value: a ? a.idType || '' : '', options: [['', '—'], ['omang', 'Omang'], ['passport', 'Passport'], ['company_reg', 'Company registration'], ['government', 'Government entity']]},
      {name: 'id_number', label: 'ID number', value: a ? a.idNumber : ''},
      {name: 'physical_address', label: 'Physical address', value: a ? a.physicalAddress : ''},
      {name: 'postal_address', label: 'Postal address', value: a ? a.postalAddress : ''},
      {name: 'kyc_status', label: 'KYC status', type: 'select', value: a ? a.kycStatus || 'pending' : 'pending', options: [['pending', 'Not verified'], ['verified', 'Verified']], full: true},
      {section: 'Meters'},
      {name: 'meters', label: 'Meters (one per line)', type: 'textarea', value: meterLines(a), full: true, rows: 4,
        hint: 'DEVEUI | label | plot | owner or occupant | vend yes/no | STS number (optional, needed to buy tokens) — e.g. 004A7701240C2033 | Office meter 1 | Gaborone office | owner | yes | 04100012345. Live meters: ' + ['004A7701240C1FC9', '004A7701240C2033', '8695311001828500', '9CD9CB00000344B0'].join(', ')},
      {section: hasLogin ? 'Portal logins: ' + a.logins.map(l => l.email).join(', ') + ' · add another below (optional)' : 'Portal login (optional): lets the customer sign in to see this account'},
      {name: 'login_name', label: 'Login name', value: ''},
      {name: 'login_email', label: 'Login email', type: 'email', value: ''},
      {name: 'login_password', label: 'Login password', type: 'password', value: '', full: true, hint: 'At least 10 characters. Share it with the customer securely.'}
    ];
    const actions = [{label: isNew ? 'Create account' : 'Save account', run: async v => {
      const body = {account_no: v.account_no, name: v.name, kind: v.kind, relationship: v.relationship, phone: v.phone || null, email: v.email || null,
        id_type: v.id_type || null, id_number: v.id_number || null, physical_address: v.physical_address || null, postal_address: v.postal_address || null, kyc_status: v.kyc_status, meters: parseMeters(v.meters)};
      if (v.login_email || v.login_password) body.login = {name: v.login_name || v.name, email: v.login_email, password: v.login_password};
      await api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/accounts' : '/api/admin/accounts/' + a.id, body);
      await refresh(); toast(isNew ? 'Client account created' : 'Client account saved');
    }}];
    if (!isNew) actions.push({label: 'Delete account', left: true, cls: 'bad', run: async () => {
      if (!confirm('Delete ' + a.name + ' and its portal logins?')) return true;
      await api('DELETE', '/api/admin/accounts/' + a.id); await refresh(); toast('Customer account deleted');
    }});
    dialog(isNew ? 'New ' + ({domestic: 'domestic', business: 'business', government: 'government'}[kind] || '') + ' client account' : 'Client account: ' + a.name, fields, actions);
  }

  // ---- my account: change my own password ----
  function myAccount() {
    const u = D().user || {};
    dialog('My account · ' + (u.name || ''), [
      {section: u.email + (u.role ? ' · ' + u.role : '')},
      {name: 'current_password', label: 'Current password', type: 'password', value: '', full: true, autocomplete: 'current-password'},
      {name: 'password', label: 'New password', type: 'password', value: '', hint: 'At least 10 characters.'},
      {name: 'password_confirmation', label: 'Repeat new password', type: 'password', value: ''}
    ], [{label: 'Change password', run: async v => {
      if (v.password !== v.password_confirmation) throw new Error('The two new passwords do not match.');
      await api('PUT', '/api/me/password', v);
      toast('Password changed');
    }}]);
  }

  // ---- administrator: a one-hour reset link for someone who forgot their password ----
  async function resetLink(u) {
    const j = await api('POST', '/api/admin/users/' + u.id + '/reset-link');
    const box = dialog('Password reset link for ' + u.name, [
      {section: (j.emailed ? 'Emailed to ' + u.email + '. ' : 'Email is not set up (Settings › Email), so nothing was sent. ') + 'You can also send this link yourself. It works once, for ' + j.expiresMinutes + ' minutes.'},
      {name: 'url', label: 'Reset link', value: j.url, full: true, readonly: true}
    ], [{label: 'Copy link', run: async v => { try { await navigator.clipboard.writeText(v.url); } catch (e) { box.form.querySelector('input').select(); document.execCommand('copy'); } toast('Link copied'); }}]);
    box.form.querySelector('input').select();
  }

  // ---- Settings > Email: SMTP server for password reset emails ----
  function mailForm() {
    const m = D().mail || {};
    dialog('Outgoing email', [
      {section: 'Used to email password reset links. Leave the server empty to switch email off.'},
      {name: 'host', label: 'SMTP server', value: m.host, placeholder: 'e.g. smtp.hostinger.com'},
      {name: 'port', label: 'Port', type: 'number', value: m.port || 587},
      {name: 'encryption', label: 'Encryption', type: 'select', value: m.encryption || 'tls', options: [['tls', 'STARTTLS (port 587)'], ['ssl', 'SSL/TLS (port 465)'], ['none', 'None']]},
      {name: 'username', label: 'Username', value: m.username, placeholder: 'usually the mailbox address'},
      {name: 'password', label: 'Password', type: 'password', value: '', full: true, hint: m.hasPassword ? 'A password is saved. Leave empty to keep it.' : 'The mailbox password. It is stored encrypted and never shown again.'},
      {name: 'from_address', label: 'From address', type: 'email', value: m.fromAddress, placeholder: 'no-reply@leeroysystems.cloud'},
      {name: 'from_name', label: 'From name', value: m.fromName || 'Leeroy MDMS'}
    ], [{label: 'Save', run: async v => {
      await api('PUT', '/api/admin/mail', Object.assign({}, v, {port: v.port ? +v.port : null}));
      await refresh(); toast(v.host ? 'Email settings saved' : 'Email switched off');
    }}]);
  }
  async function mailTest() {
    try { const j = await api('POST', '/api/admin/mail/test'); toast('Test email sent to ' + j.sent); } catch (e) { toast(e.message, true); }
  }

  // ---- Assets > Bulk meters ----
  const bulkOpt = () => D().bulkOptions || {roles: {}, sizes: [], types: [], statuses: [], accounts: []};
  async function bulkForm(m) {
    const o = bulkOpt(), isNew = !m, today = new Date().toISOString().slice(0, 10);
    const cs = await csOptions();
    const fields = [
      {section: 'Meter'},
      {name: 'meter_no', label: 'Meter number *', value: m ? m.meterNo : '', placeholder: 'e.g. BM-GAB-0142'},
      {name: 'name', label: 'Name / location *', value: m ? m.name : '', placeholder: 'e.g. Block 8 reservoir outlet'},
      {name: 'role', label: 'Role *', type: 'select', value: m ? m.role : 'dma_inlet', options: Object.entries(o.roles)},
      {name: 'status', label: 'Status *', type: 'select', value: m ? m.status : 'pending', options: o.statuses.map(x => [x, x[0].toUpperCase() + x.slice(1)])},
      {name: 'size', label: 'Size *', type: 'select', value: m ? m.size : 'DN100', options: o.sizes.map(x => [x, x])},
      {name: 'meter_type', label: 'Meter type *', type: 'select', value: m ? m.meterType : 'Woltman', options: o.types.map(x => [x, x])},
      {name: 'dev_eui', label: 'LoRaWAN DevEUI', value: m ? (m.devEui || '').toUpperCase() : '', placeholder: '16 hex characters, if it has a radio', full: true,
        hint: 'Optional. With a DevEUI the meter links to its live data in ChirpStack.'},
      {name: 'cs_mode', label: 'In ChirpStack', type: 'select', value: 'existing', full: true,
        options: [['existing', 'Already in ChirpStack: link it'], ['register', 'Register a new device in ChirpStack now']],
        hint: m && m.devEui ? 'Only used when you change the DevEUI. ' + (m.profile ? 'Registered with ' + m.profile + '.' : '') : 'Checked against ChirpStack when you save.'},
      {name: 'cs_device_profile_id', label: 'Device profile *', type: 'select', value: '', full: true, reg: 1,
        options: [['', cs.profiles ? 'Choose a device profile…' : (cs.error || 'ChirpStack is not available')]].concat((cs.profiles || []).map(p => [p.id, profLabel(p)]))},
      {name: 'cs_application_id', label: 'ChirpStack application *', type: 'select', value: cs.defaultApplication || ((cs.applications || []).length === 1 ? cs.applications[0].id : ''), full: true, reg: 1,
        options: [['', 'Choose an application…']].concat((cs.applications || []).map(a => [a.id, a.name]))},
      {name: 'join_eui', label: 'JoinEUI *', value: '', placeholder: '16 hex characters', reg: 1},
      {name: 'app_key', label: 'AppKey *', type: 'password', value: '', placeholder: '32 hex characters', reg: 1, hint: 'Sent to ChirpStack only; Mowana does not keep it.'},
      {section: 'Location and supply'},
      {name: 'dma', label: 'DMA / zone', value: m ? m.dma : '', placeholder: 'e.g. DMA-08 Block 8'},
      {name: 'suburb', label: 'Suburb', value: m ? m.suburb : '', placeholder: 'e.g. Block 8'},
      {name: 'latitude', label: 'Latitude', value: m && m.lat != null ? m.lat : '', placeholder: '-24.6273'},
      {name: 'longitude', label: 'Longitude', value: m && m.lng != null ? m.lng : '', placeholder: '25.9420'},
      {name: 'installed_on', label: 'Installed on', type: 'date', value: m ? m.installedOn || '' : '', max: today},
      {name: 'customer_account_id', label: 'Bulk customer account', type: 'select', value: m ? m.accountId || '' : '',
        options: [['', 'None (utility-owned)']].concat(o.accounts.map(a => [a.id, a.name + ' · ' + a.accountNo]))},
      {name: 'notes', label: 'Notes', type: 'textarea', value: m ? m.notes || '' : '', full: true, rows: 2}
    ];
    const actions = [{label: isNew ? 'Add bulk meter' : 'Save', run: async v => {
      const body = Object.assign({}, v, {dev_eui: v.dev_eui.trim() || null, cs_device_profile_id: v.cs_device_profile_id || null, cs_application_id: v.cs_application_id || null, latitude: v.latitude === '' ? null : +v.latitude, longitude: v.longitude === '' ? null : +v.longitude,
        installed_on: v.installed_on || null, customer_account_id: v.customer_account_id ? +v.customer_account_id : null});
      await api(isNew ? 'POST' : 'PUT', isNew ? '/api/bulk-meters' : '/api/bulk-meters/' + m.id, body);
      await refresh(); toast(isNew ? 'Bulk meter ' + v.meter_no + ' added' + (v.dev_eui && v.cs_mode === 'register' ? ' and registered in ChirpStack' : '') : 'Bulk meter saved');
      if (v.dev_eui && v.cs_mode === 'register') csOptions(true);
    }}];
    if (isNew) actions.push({label: 'Import a list…', left: true, run: async () => { setTimeout(bulkImport, 0); }});
    else actions.push({label: 'Delete', left: true, cls: 'bad', run: async () => {
      if (!confirm('Remove bulk meter ' + m.meterNo + ' from the register?')) return true;
      await api('DELETE', '/api/bulk-meters/' + m.id); await refresh(); toast('Bulk meter removed');
    }});
    const box = dialog(isNew ? 'Add bulk meter' : 'Bulk meter ' + m.meterNo, fields, actions);
    // the ChirpStack fields only show when there is a DevEUI; the registration fields only for "Register"
    const regKeys = fields.filter(f => f.reg).map(f => f.name);
    const sync = () => { const v = box.values(), has = !!v.dev_eui.trim(), changed = !m || (m.devEui || '') !== v.dev_eui.trim().toLowerCase();
      box.form.querySelector('[data-for="cs_mode"]').style.display = has && changed ? '' : 'none';
      regKeys.forEach(k => { box.form.querySelector('[data-for="' + k + '"]').style.display = has && changed && v.cs_mode === 'register' ? '' : 'none'; }); };
    box.form.addEventListener('input', sync); box.form.addEventListener('change', sync); sync();
  }
  // several at once: meter no | name | size | type | role | DMA | DevEUI
  function bulkImport() {
    const o = bulkOpt(), roleKey = t => { t = (t || '').trim().toLowerCase(); return Object.keys(o.roles).find(k => k === t || o.roles[k].toLowerCase() === t) || ''; };
    dialog('Import bulk meters', [
      {name: 'rows', label: 'One meter per line', type: 'textarea', value: '', full: true, rows: 8,
        hint: 'meter number | name | size | type | role | DMA | DevEUI (optional). Example: BM-GAB-0142 | Block 8 reservoir outlet | DN150 | Woltman | DMA inlet | DMA-08 | 004A7701240C1FC9. Roles: ' + Object.values(o.roles).join(', ') + '. Sizes ' + o.sizes[0] + '–' + o.sizes[o.sizes.length - 1] + '. Types: ' + o.types.join(', ') + '.'}
    ], [{label: 'Import', run: async v => {
      const meters = v.rows.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => {
        const p = l.split(/\s*[|\t;]\s*/);
        if (p.length < 5) throw new Error('Line ' + (i + 1) + ': give at least meter number, name, size, type and role.');
        const role = roleKey(p[4]);
        if (!role) throw new Error('Line ' + (i + 1) + ': unknown role "' + p[4] + '".');
        return {meter_no: p[0], name: p[1], size: (p[2] || '').toUpperCase(), meter_type: o.types.find(t => t.toLowerCase() === (p[3] || '').toLowerCase()) || p[3],
          role, dma: p[5] || null, dev_eui: p[6] || null, status: 'pending'};
      });
      if (!meters.length) throw new Error('Paste at least one line.');
      const j = await api('POST', '/api/bulk-meters/import', {meters});
      await refresh(); toast(j.created + (j.created === 1 ? ' bulk meter' : ' bulk meters') + ' imported');
    }}]);
  }

  // ---- ChirpStack: options for the forms (device profiles, applications, gateways), loaded once ----
  let csP = null;
  function csOptions(force) {
    if (!force && csP) return csP;
    window.__mwCs = {status: 'loading'};
    csP = fetch('/api/chirpstack/options', {credentials: 'same-origin', headers: {Accept: 'application/json'}})
      .then(r => r.json().then(j => { window.__mwCs = r.ok ? Object.assign({status: 'ok'}, j) : {status: 'error', configured: j.configured, error: j.error || 'ChirpStack is unavailable (HTTP ' + r.status + ').'}; if (!r.ok) csP = null; return window.__mwCs; }))
      .catch(e => { csP = null; return (window.__mwCs = {status: 'error', error: 'Could not load the ChirpStack lists: ' + e.message}); });
    return csP;
  }
  const profLabel = p => p.name + ' · ' + p.region + ' · LoRaWAN ' + p.mac + (p.classC ? ' · class C' : '');

  // ---- Network > Gateways > Add gateway: created in ChirpStack ----
  function gatewayForm(onDone) {
    dialog('Add gateway to ChirpStack', [
      {section: 'The gateway is created in ChirpStack straight away. Point its packet forwarder at the network server; it shows as never seen until it connects.'},
      {name: 'gateway_id', label: 'Gateway ID (EUI-64) *', value: '', placeholder: 'e.g. C0BA1FFFFE055AFA', full: true, hint: '16 hexadecimal characters, printed on the gateway label or shown in its web page.'},
      {name: 'name', label: 'Name *', value: '', placeholder: 'e.g. UG67 Block 8 Reservoir'},
      {name: 'site', label: 'Site', value: '', placeholder: 'e.g. Block 8'},
      {name: 'description', label: 'Description', value: '', full: true, placeholder: 'Mounting, power, backhaul…'},
      {name: 'latitude', label: 'Latitude *', value: '', placeholder: '-24.6273'},
      {name: 'longitude', label: 'Longitude *', value: '', placeholder: '25.9420'},
      {name: 'altitude', label: 'Altitude (m)', value: '', placeholder: '1010'},
      {name: 'stats_interval', label: 'Stats interval (s) *', type: 'number', value: 30, hint: 'How often the gateway reports its statistics.'}
    ], [{label: 'Add to ChirpStack', run: async v => {
      await api('POST', '/api/gateways', Object.assign({}, v, {latitude: v.latitude === '' ? null : +v.latitude, longitude: v.longitude === '' ? null : +v.longitude,
        altitude: v.altitude === '' ? null : +v.altitude, stats_interval: +v.stats_interval || 30}));
      toast('Gateway ' + v.name + ' added to ChirpStack'); csOptions(true);
      if (onDone) onDone();
    }}]);
  }

  // ---- Settings > ChirpStack ----
  function csForm() {
    const c = D().chirpstack || {};
    dialog('ChirpStack connection', [
      {section: 'Used to list device profiles and to add gateways and meters. Create an API key in ChirpStack (Tenant › API keys, with admin rights for the tenant).'},
      {name: 'url', label: 'Server address *', value: c.url || 'https://teemane.leeroysystems.co.bw', full: true},
      {name: 'token', label: 'API key', type: 'password', value: '', full: true, hint: c.hasToken ? 'A key is saved. Leave empty to keep it.' : 'Stored encrypted; it is never shown again.'},
      {name: 'tenant_id', label: 'Tenant ID', value: c.tenantId, full: true, hint: 'From the ChirpStack tenant page (a UUID). Left empty, Mowana looks it up when the key may list tenants.'},
      {name: 'application_id', label: 'Default application ID', value: c.applicationId, full: true, hint: 'Optional: preselected for new meters.'}
    ], [{label: 'Save and test', run: async v => {
      await api('PUT', '/api/admin/chirpstack', {url: v.url, token: v.token, tenant_id: v.tenant_id.trim() || null, application_id: v.application_id.trim() || null});
      await refresh();
      const t = await api('POST', '/api/admin/chirpstack/test');
      csOptions(true);
      toast('Connected: ' + t.profiles + ' device profiles, ' + t.applications + ' applications, ' + t.gateways + ' gateways');
    }}]);
  }
  async function csTest() {
    try { const t = await api('POST', '/api/admin/chirpstack/test'); toast('Connected: ' + t.profiles + ' device profiles, ' + t.applications + ' applications, ' + t.gateways + ' gateways'); }
    catch (e) { toast(e.message, true); }
  }
  async function csChanges() {
    try {
      const list = await api('GET', '/api/chirpstack/changes');
      const what = {'gateway.create': 'Gateway added', 'device.create': 'Device added'};
      dialog('Changes made in ChirpStack from Mowana', list.length ? list.map(c => ({section: new Date(c.at).toLocaleString('en-GB') + ' · ' + (what[c.action] || c.action) + ' · ' + c.id.toUpperCase() + (c.name ? ' (' + c.name + ')' : '') + ' · by ' + (c.by || 'unknown')}))
        : [{section: 'Nothing has been added to ChirpStack from Mowana yet.'}], []);
    } catch (e) { toast(e.message, true); }
  }

  function signOut() {
    const f = document.createElement('form'); f.method = 'POST'; f.action = '/logout';
    f.innerHTML = '<input type="hidden" name="_token" value="' + esc(D().csrf) + '">';
    document.body.appendChild(f); f.submit();
  }

  window.Mowana = {api, refresh, toast, dialog, esc, userForm, roleForm, setLevel, setModule, accountForm, signOut, myAccount, resetLink, mailForm, mailTest, bulkForm, bulkImport, csOptions, profLabel, gatewayForm, csForm, csTest, csChanges};
})();
