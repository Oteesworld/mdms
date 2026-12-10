"""Wire the copied live front end (resources/frontend/Amplified IoT.dc.html) to the Mowana Laravel API.

Run once after copying a fresh "Amplified IoT.dc.html" from the live branch:
    python3 tools/patch_frontend.py
Every anchor must match exactly once, so a changed live file fails loudly instead of patching the wrong place.
"""
import pathlib, re, sys

P = pathlib.Path(__file__).resolve().parent.parent / 'resources/frontend/Amplified IoT.dc.html'
s = P.read_text(encoding='utf-8')
if 'MOWANA PATCH' in s:
    sys.exit('already patched')

def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        sys.exit(f'anchor found {n}x (expected {count}): {old[:90]!r}')
    s = s.replace(old, new)

def rep_block(start, end, new):
    """Replace from the line starting with `start` up to and including the first following line equal to `end`."""
    global s
    i = s.index(start)
    assert s.count(start) == 1, start
    j = s.index(end, i) + len(end)
    s = s[:i] + new + s[j:]

# ---------------------------------------------------------------- sidebar footer: the signed-in user + sign out
rep('''<div style="width:26px;height:26px;border-radius:50%;background:#EEF0F2;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;color:#49515C">LK</div>
<div style="flex:1;min-width:0"><div style="font-size:11.5px;color:#181D23;font-weight:600">Leeroy Kgosi</div><div style="font-size:9.5px;color:#767E89">Network administrator</div></div>''',
'''<div style="width:26px;height:26px;border-radius:50%;background:#EEF0F2;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;color:#49515C;flex:none">{{ meIni }}</div>
<div onClick="{{ myAccount }}" title="My account · change password" style="flex:1;min-width:0;cursor:pointer"><div style="font-size:11.5px;color:#181D23;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{{ meName }}</div><div style="font-size:9.5px;color:#767E89;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{{ meTitle }}</div></div>
<div onClick="{{ myAccount }}" title="My account · change password" style="flex:none;cursor:pointer;padding:4px;border-radius:5px;display:flex" style-hover="background:#EBF1F8"><svg viewBox="0 0 24 24" width="15" height="15" style="fill:none;stroke:#00468C;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round"><path d="M14.5 9.5a4 4 0 1 1-1.2-2.8M13.3 6.7 20 13.4l-2 2-1.5-1.5-1.5 1.5-1.5-1.5"/></svg></div>
<div onClick="{{ signOut }}" title="Sign out" style="flex:none;font-size:11px;font-weight:600;color:#00468C;cursor:pointer;padding:4px 6px;border-radius:5px" style-hover="background:#EBF1F8">Sign out</div>''')

# ---------------------------------------------------------------- settings markup
rep_block('<sc-if value="{{ isSettings }}" hint-placeholder-val="{{ false }}">', '</sc-if>\n</div>\n</sc-if>', '''<sc-if value="{{ isSettings }}" hint-placeholder-val="{{ false }}">
<div>
<div style="display:flex;gap:7px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
<sc-for list="{{ setTabs }}" as="t" hint-placeholder-count="4"><div onClick="{{ t.go }}" style="padding:7px 14px;border-radius:6px;font-size:12px;font-weight:{{ t.weight }};cursor:pointer;background:{{ t.bg }};color:{{ t.color }};border:1px solid {{ t.border }}">{{ t.label }}</div></sc-for>
<div style="flex:1"></div><span style="font-size:11px;color:#767E89">{{ setNote }}</span>
</div>
<sc-if value="{{ setIsUsers }}" hint-placeholder-val="{{ true }}">
<div style="background:#fff;border:1px solid #E0E3E7;border-radius:8px;overflow:auto">
<div style="padding:11px 14px;border-bottom:1px solid #ECEEF1;display:flex;align-items:center"><span style="font-size:12.5px;font-weight:600;flex:1">Users · {{ userCount }} accounts</span><sc-if value="{{ canEditUsers }}" hint-placeholder-val="{{ true }}"><span onClick="{{ inviteUser }}" style="padding:6px 12px;border-radius:6px;background:#00468C;color:#fff;font-size:11.5px;font-weight:600;cursor:pointer">+ Invite user</span></sc-if></div>
<table style="width:100%;border-collapse:collapse;min-width:720px">
<thead><tr><sc-for list="{{ userHead }}" as="h" hint-placeholder-count="6"><th style="text-align:{{ h.align }};padding:7px 14px;font-size:11.5px;font-weight:600;color:#767E89;background:#FAFBFC;border-bottom:1px solid #ECEEF1">{{ h.label }}</th></sc-for></tr></thead>
<tbody><sc-for list="{{ users }}" as="u" hint-placeholder-count="8">
<tr style-hover="background:#FAFBFC"><td style="padding:9px 14px;border-bottom:1px solid #F0F2F4"><div style="display:flex;align-items:center;gap:9px"><span style="width:24px;height:24px;border-radius:50%;background:#ECEEF1;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:11px;color:#49515C">{{ u.ini }}</span><div><div style="font-size:11.5px;font-weight:600">{{ u.name }}</div><div style="font-size:10px;color:#767E89">{{ u.email }}</div></div></div></td><td style="padding:9px 14px;font-size:11.5px;border-bottom:1px solid #F0F2F4">{{ u.role }}<div style="font-size:10px;color:#767E89">{{ u.title }}</div></td><td style="padding:9px 14px;font-size:11px;color:#767E89;border-bottom:1px solid #F0F2F4">{{ u.scope }}</td><td style="padding:9px 14px;font-weight:500;font-size:10.5px;color:#767E89;border-bottom:1px solid #F0F2F4">{{ u.seen }}</td><td style="padding:9px 14px;text-align:right;border-bottom:1px solid #F0F2F4"><span style="font-weight:600;font-size:11px;background:{{ u.bg }};color:{{ u.tone }};padding:2px 7px;border-radius:4px">{{ u.status }}</span></td><td style="padding:9px 14px;text-align:right;font-size:11px;border-bottom:1px solid #F0F2F4"><span onClick="{{ u.edit }}" style="color:#00468C;font-weight:600;cursor:pointer">{{ u.editLabel }}</span></td></tr>
</sc-for></tbody>
</table>
</div>
</sc-if>
<sc-if value="{{ setIsRoles }}" hint-placeholder-val="{{ false }}">
<div style="background:#fff;border:1px solid #E0E3E7;border-radius:8px;overflow:auto">
<div style="padding:11px 14px;border-bottom:1px solid #ECEEF1;display:flex;align-items:center;gap:10px"><span style="font-size:11.5px;color:#767E89;flex:1">{{ roleHint }}</span><sc-if value="{{ canEditUsers }}" hint-placeholder-val="{{ true }}"><span onClick="{{ newRole }}" style="padding:6px 12px;border-radius:6px;background:#00468C;color:#fff;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap">+ New role</span></sc-if></div>
<table style="width:100%;border-collapse:collapse;min-width:820px">
<thead><tr><th style="text-align:left;padding:9px 14px;font-size:11.5px;font-weight:600;color:#767E89;background:#FAFBFC;border-bottom:1px solid #ECEEF1">Capability</th><sc-for list="{{ roleCols }}" as="c" hint-placeholder-count="6"><th onClick="{{ c.go }}" title="{{ c.tip }}" style="text-align:center;padding:9px 10px;font-size:11.5px;font-weight:600;color:#181D23;background:#FAFBFC;border-bottom:1px solid #ECEEF1;cursor:{{ c.cursor }}">{{ c.name }}<div style="font-size:9.5px;font-weight:500;color:#767E89">{{ c.sub }}</div></th></sc-for></tr></thead>
<tbody><sc-for list="{{ roleRows }}" as="r" hint-placeholder-count="12">
<tr style-hover="background:#FAFBFC"><td style="padding:{{ r.pad }};font-size:{{ r.size }};font-weight:{{ r.weight }};border-bottom:1px solid #F0F2F4;color:{{ r.color }};background:{{ r.bg }}">{{ r.cap }}</td><sc-for list="{{ r.cells }}" as="c" hint-placeholder-count="6"><td onClick="{{ c.go }}" style="padding:{{ r.pad }};text-align:center;border-bottom:1px solid #F0F2F4;cursor:{{ c.cursor }};background:{{ r.bg }}"><span style="font-size:11px;color:{{ c.color }};font-weight:600">{{ c.mark }}</span></td></sc-for></tr>
</sc-for></tbody>
</table>
</div>
</sc-if>
<sc-if value="{{ setIsModules }}" hint-placeholder-val="{{ false }}">
<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
<sc-for list="{{ modules }}" as="m" hint-placeholder-count="9">
<div style="background:#fff;border:1px solid #E0E3E7;border-radius:8px;padding:13px 14px">
<div style="display:flex;align-items:center;gap:9px;margin-bottom:7px"><span style="font-size:12.5px;font-weight:600;flex:1">{{ m.name }}</span><span onClick="{{ m.go }}" title="{{ m.tip }}" style="width:30px;height:16px;border-radius:9px;background:{{ m.sw }};position:relative;cursor:{{ m.cursor }};flex:none"><span style="position:absolute;top:2px;left:{{ m.knob }};width:12px;height:12px;border-radius:50%;background:#fff"></span></span></div>
<div style="font-size:11px;color:#767E89;line-height:1.45">{{ m.desc }}</div>
<div style="margin-top:9px;padding-top:8px;border-top:1px solid #F0F2F4;display:flex;align-items:center;gap:7px"><span style="font-weight:500;font-size:11px;color:#767E89;flex:1">{{ m.meta }}</span><span style="font-size:10.5px;font-weight:600;color:{{ m.stateTone }}">{{ m.state }}</span></div>
</div>
</sc-for>
</div>
</sc-if>
<sc-if value="{{ setIsMail }}" hint-placeholder-val="{{ false }}"><div>{{ mailPage }}</div></sc-if>
<sc-if value="{{ setIsAccounts }}" hint-placeholder-val="{{ false }}">
<div style="background:#fff;border:1px solid #E0E3E7;border-radius:8px;overflow:auto">
<div style="padding:11px 14px;border-bottom:1px solid #ECEEF1;display:flex;align-items:center;gap:10px"><span style="font-size:12.5px;font-weight:600;flex:1">Customer portal accounts · {{ acctCount }}</span><sc-if value="{{ canEditAccounts }}" hint-placeholder-val="{{ true }}"><span onClick="{{ newAccount }}" style="padding:6px 12px;border-radius:6px;background:#00468C;color:#fff;font-size:11.5px;font-weight:600;cursor:pointer">+ New account</span></sc-if></div>
<table style="width:100%;border-collapse:collapse;min-width:760px">
<thead><tr><sc-for list="{{ acctHead }}" as="h" hint-placeholder-count="7"><th style="text-align:{{ h.align }};padding:7px 14px;font-size:11.5px;font-weight:600;color:#767E89;background:#FAFBFC;border-bottom:1px solid #ECEEF1">{{ h.label }}</th></sc-for></tr></thead>
<tbody><sc-for list="{{ accounts }}" as="a" hint-placeholder-count="4">
<tr style-hover="background:#FAFBFC"><td style="padding:9px 14px;font-size:11px;border-bottom:1px solid #F0F2F4;color:#49515C">{{ a.no }}</td><td style="padding:9px 14px;font-size:11.5px;font-weight:600;border-bottom:1px solid #F0F2F4">{{ a.name }}</td><td style="padding:9px 14px;font-size:11.5px;border-bottom:1px solid #F0F2F4">{{ a.kind }}</td><td style="padding:9px 14px;font-size:11.5px;border-bottom:1px solid #F0F2F4">{{ a.rel }}</td><td style="padding:9px 14px;font-size:11px;color:#49515C;border-bottom:1px solid #F0F2F4">{{ a.meters }}</td><td style="padding:9px 14px;font-size:11px;color:#49515C;border-bottom:1px solid #F0F2F4">{{ a.logins }}</td><td style="padding:9px 14px;text-align:right;font-size:11px;border-bottom:1px solid #F0F2F4;white-space:nowrap"><span onClick="{{ a.open }}" style="color:#00468C;font-weight:600;cursor:pointer;margin-right:12px">Open portal</span><span onClick="{{ a.edit }}" style="color:#00468C;font-weight:600;cursor:pointer">{{ a.editLabel }}</span></td></tr>
</sc-for></tbody>
</table>
<sc-if value="{{ acctEmpty }}" hint-placeholder-val="{{ false }}"><div style="padding:26px;text-align:center;color:#767E89;font-size:11.5px">No customer accounts yet.</div></sc-if>
</div>
</sc-if>
</div>
</sc-if>''')

# ---------------------------------------------------------------- helpers, next to the navigation table
rep("const NAV = [\n", '''// ---- MOWANA PATCH: data and permissions come from the Laravel back end (window.__MOWANA__, see public/mowana.js)
const MW = () => window.__MOWANA__ || {screens: [], perms: {}, user: {}, modules: []};
const mwCan = (k, min) => ((MW().perms || {})[k] || 0) >= (min || 1);
const mwCust = () => !!(MW().user || {}).isCustomer;
const mwStart = s => { const a = MW().screens || []; return a.indexOf(s) >= 0 ? s : (a[0] || 'portal'); };
// navigation limited to the screens the user may open; a group heading only shows when it has items
const mwNav = () => { const ok = MW().screens || [], items = NAV.filter(n => n[0] === 'g' || ok.indexOf(n[0]) >= 0);
  return items.filter((n, i) => n[0] !== 'g' || (items[i + 1] && items[i + 1][0] !== 'g')); };
const mwRel = t => { if (!t) return 'Never'; const m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 2 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 2880 ? 'Yesterday' : Math.round(m / 1440) + ' days ago'; };
const MW_REL = {tenant: 'Tenant', landlord: 'Landlord', owner_occupier: 'Owner-occupier', property_owner: 'Property owner'};
const MW_KIND = {domestic: 'Domestic', business: 'Business', government: 'Government'};
const NAV = [
''')

# start on a screen the user may open
rep("state = {screen: this.props.startScreen || 'dash',", "state = {screen: mwStart(this.props.startScreen || 'dash'),")

# render method: remember the component, keep the user on screens they may open, filtered nav, user footer
rep("    const st = this.state, go = s => () => this.setState({screen: s, sel: null, navMobile: false, meterSel: null, gwSel: null, orgSel: null, bulkSel: null, bulkFrom: null});",
"""    window.__mowanaSelf = this;
    if ((MW().screens || []).indexOf(this.state.screen) < 0) setTimeout(() => this.setState({screen: mwStart(this.state.screen)}), 0);
    const st = this.state, go = s => () => this.setState({screen: s, sel: null, navMobile: false, meterSel: null, gwSel: null, orgSel: null, bulkSel: null, bulkFrom: null, cpAcct: null});
    const me = MW().user || {};""")
rep("      nav: NAV.map(n => n[0] === 'g'", """      meName: me.name || '', meTitle: (me.title || me.role || '') + (me.role && me.title && me.role !== me.title ? ' · ' + me.role : ''),
      meIni: (me.name || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase(), signOut: () => window.Mowana && window.Mowana.signOut(), myAccount: () => window.Mowana && window.Mowana.myAccount(),
      nav: mwNav().map(n => n[0] === 'g'""")

# ---------------------------------------------------------------- settings logic
rep_block("    if (s === 'settings') {", "      return out;\n    }", r"""    if (s === 'settings') {
      const D = MW(), manage = mwCan('users.manage'), edit = mwCan('users.manage', 2), accts = mwCan('customers.manage'), editAcct = mwCan('customers.manage', 2);
      const tabs = [manage && 'Users', manage && 'Roles & permissions', manage && 'Modules', manage && 'Email', manage && 'ChirpStack'].filter(Boolean);
      const cur = tabs.indexOf(st.setTab) >= 0 ? st.setTab : tabs[0];
      const tab = t => ({label: t, go: () => this.setState({setTab: t}), weight: cur === t ? 600 : 500, bg: cur === t ? '#00468C' : '#fff', color: cur === t ? '#fff' : '#49515C', border: cur === t ? '#00468C' : '#E0E3E7'});
      out.setTabs = tabs.map(tab);
      out.setNote = tabs.length ? 'Changes are saved immediately' : 'You do not have access to any settings.';
      out.setIsUsers = cur === 'Users'; out.setIsRoles = cur === 'Roles & permissions'; out.setIsModules = cur === 'Modules'; out.setIsAccounts = false; out.setIsMail = cur === 'Email' || cur === 'ChirpStack';
      out.mailPage = cur === 'Email' ? mwMailCard(edit) : cur === 'ChirpStack' ? mwCsCard(edit) : null;
      out.canEditUsers = edit; out.canEditAccounts = editAcct;
      const M = window.Mowana || {};
      const staff = D.users || []; // staff and customer portal logins
      out.userCount = staff.length;
      out.inviteUser = () => M.userForm && M.userForm(null);
      out.userHead = [{label: 'User', align: 'left'}, {label: 'Role', align: 'left'}, {label: 'Scope', align: 'left'}, {label: 'Last seen', align: 'left'}, {label: 'Status', align: 'right'}, {label: '', align: 'right'}];
      out.users = staff.map(u => { const stt = u.status === 'active' ? 'Active' : 'Suspended';
        return {ini: u.name.split(' ').map(x => x[0]).slice(0, 2).join(''), name: u.name, email: u.email, role: u.role || 'No role', title: u.title || '', scope: u.scope || '—', seen: mwRel(u.lastSeen), status: stt, tone: ST[stt][0], bg: ST[stt][1],
          editLabel: edit ? 'Edit' : '', edit: () => edit && M.userForm && M.userForm(u)}; });
      const roles = D.roles || [], perms = D.permissions || [];
      out.roleHint = edit ? 'Click a cell to change it: — → Limited → Full. Click a role name to rename or delete it. Admin always has full access.' : 'Read-only: you can view roles but not change them.';
      out.newRole = () => M.roleForm && M.roleForm(null);
      out.roleCols = roles.map(r => ({name: r.name, sub: r.users + (r.users === 1 ? ' user' : ' users'), tip: r.description || '', cursor: edit && !r.locked ? 'pointer' : 'default', go: () => edit && !r.locked && M.roleForm && M.roleForm(r)}));
      const row = (p, isScreen) => ({cap: isScreen ? 'Open: ' + p.label : p.label, pad: '8px 14px', size: '11.5px', weight: 400, color: '#181D23', bg: 'transparent',
        cells: roles.map(r => { const v = (r.levels || {})[p.key] || 0, can = edit && !r.locked && (!r.isCustomer || p.key === 'screen.portal');
          const next = isScreen ? (v ? 0 : 2) : (v + 1) % 3;
          return {mark: isScreen ? (v ? 'Yes' : '—') : v === 2 ? 'Full' : v === 1 ? 'Limited' : '—', color: v === 2 ? '#181D23' : v === 1 ? '#767E89' : '#C9CED6', cursor: can ? 'pointer' : 'default',
            go: () => can && M.setLevel && M.setLevel(r, p.key, next)}; })});
      const head = l => ({cap: l, pad: '7px 14px', size: '10.5px', weight: 600, color: '#767E89', bg: '#FAFBFC', cells: roles.map(() => ({mark: '', color: '#fff', cursor: 'default', go: () => {}}))});
      out.roleRows = [head('Capabilities')].concat(perms.filter(p => p.group === 'capabilities').map(p => row(p, false)), [head('Screens')], perms.filter(p => p.group === 'screens').map(p => row(p, true)));
      out.modules = (D.modules || []).map(m => ({name: m.name, desc: m.description, meta: m.meta || '', tip: edit ? (m.enabled ? 'Switch off' : 'Switch on') : 'Only users with full Manage users & roles can change modules',
        state: m.enabled ? 'On' : 'Off', stateTone: m.enabled ? '#237A48' : '#767E89', cursor: edit ? 'pointer' : 'default',
        go: () => edit && M.setModule && M.setModule(m), sw: m.enabled ? '#00468C' : '#C9CED6', knob: m.enabled ? '16px' : '2px'}));
      const acc = D.accounts || [];
      out.acctCount = acc.length; out.acctEmpty = !acc.length;
      out.newAccount = () => M.accountForm && M.accountForm(null);
      out.acctHead = [{label: 'Account', align: 'left'}, {label: 'Name', align: 'left'}, {label: 'Type', align: 'left'}, {label: 'Relationship', align: 'left'}, {label: 'Meters', align: 'left'}, {label: 'Portal logins', align: 'left'}, {label: '', align: 'right'}];
      out.accounts = acc.map(a => ({no: a.accountNo, name: a.name, kind: MW_KIND[a.kind] || a.kind, rel: MW_REL[a.relationship] || a.relationship,
        meters: a.meters.length ? a.meters.map(m => m.label || m.devEui.toUpperCase()).join(', ') : 'None', logins: (a.logins || []).length ? a.logins.map(l => l.email).join(', ') : 'None',
        editLabel: editAcct ? 'Edit' : '', edit: () => editAcct && M.accountForm && M.accountForm(a),
        open: () => this.setState({screen: 'portal', cpAcct: a.id, cpMeter: null})}));
      return out;
    }""")

# ---------------------------------------------------------------- customer portal
rep("      out.portalPage = renderCustomerPortal(this);", """      if (mwCust()) out.portalPage = renderMyPortal(this, MW().account);
      else { const acc = (MW().accounts || []), open = st.cpAcct && acc.find(a => a.id === st.cpAcct);
        out.portalPage = open ? renderMyPortal(this, open, () => this.setState({cpAcct: null})) : React.createElement('div', null, mwAcctStrip(this, acc), renderCustomerPortal(this)); }""")

rep("function renderCustomerPortal(self) {", r"""// MOWANA: the customer portal for a real account, showing live data for the account's own meters.
function mwAcctStrip(self, acc) {
  const e = React.createElement;
  if (!acc.length) return null;
  return e('div', {style: {maxWidth: 1240, margin: '0 auto 12px', background: '#fff', border: '1px solid #E0E3E7', borderRadius: 8, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap'}},
    e('span', {style: {fontSize: 11.5, fontWeight: 600, color: '#49515C', marginRight: 4}}, 'Open a real customer account (live data):'),
    acc.map(a => e('span', {key: a.id, onClick: () => self.setState({cpAcct: a.id, cpMeter: null}), style: {padding: '4px 10px', borderRadius: 14, border: '1px solid #B8CFE8', background: '#EBF1F8', color: '#00468C', fontSize: 11.5, fontWeight: 600, cursor: 'pointer'}}, a.name + ' · ' + a.accountNo)),
    e('span', {style: {flex: 1}}), e('span', {style: {fontSize: 11, color: '#767E89'}}, 'Below: the design preview with sample data'));
}
function renderMyPortal(self, acct, onBack) {
  const e = React.createElement, st = self.state;
  const {ic, card, pill, empty} = mpKit();
  const wrap = kids => e('div', {style: {maxWidth: 1240, margin: '0 auto'}}, kids);
  const back = onBack ? e('div', {onClick: onBack, style: {display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: MPC.blue, cursor: 'pointer', marginBottom: 10}}, ic(MP_IC.back, 14), 'Customer portal') : null;
  if (!acct) return wrap([back, e('div', {key: 'n', style: {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 10}}, empty('This login is not linked to a customer account yet. Please contact Leeroy Systems.'))]);
  const meters = acct.meters || [], sel = meters.find(m => m.devEui === st.cpMeter) || meters[0];
  const first = (MW().user && MW().user.isCustomer ? MW().user.name : acct.name).split(' ')[0];
  const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const head = e('div', {style: {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 10, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 10}},
    e('img', {src: 'assets/leeroy-logo.png', alt: 'Leeroy MDMS', style: {height: 38, width: 'auto', display: 'block'}}),
    e('div', {style: {flex: '1 1 220px', minWidth: 0}}, e('div', {style: {fontSize: 17, fontWeight: 600}}, greet + ', ' + first),
      e('div', {style: {fontSize: 11.5, color: MPC.mute, marginTop: 2}}, acct.name + ' · Account ' + acct.accountNo + ' · ' + (MW_KIND[acct.kind] || acct.kind) + ' · ' + (MW_REL[acct.relationship] || acct.relationship))),
    pill(meters.length + (meters.length === 1 ? ' meter' : ' meters'), MPC.blue, MPC.blueSoft));
  const chips = meters.length > 1 ? e('div', {style: {display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10}}, meters.map(m => { const on = sel && m.devEui === sel.devEui;
    return e('span', {key: m.devEui, onClick: () => { self.setState({cpMeter: m.devEui}); liveLoad(self, false, m.devEui); }, style: {padding: '6px 12px', borderRadius: 7, cursor: 'pointer', fontSize: 12, fontWeight: on ? 600 : 500, background: on ? MPC.blue : '#fff', color: on ? '#fff' : MPC.ink2, border: '1px solid ' + (on ? MPC.blue : MPC.line)}}, (m.label || m.devEui.toUpperCase()) + (m.plot ? ' · ' + m.plot : '')); })) : null;
  const strip = sel ? e('div', {style: {display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '9px 12px', background: MPC.bg, border: '1px solid ' + MPC.line2, borderRadius: 8, marginBottom: 10, fontSize: 11.5, color: MPC.ink2}},
    pill(sel.link === 'owner' ? 'Owner' : 'Occupant', MPC.blue, MPC.blueSoft),
    e('span', {style: {flex: '1 1 300px'}}, (sel.link === 'owner' ? 'You own this meter' : 'You occupy this property; ownership stays with the owner') + (sel.plot ? ' at ' + sel.plot : '') + '. ' + (sel.canVend ? 'You may buy water on this meter in your own name.' : 'Water for this meter is bought by the owner.'))) : null;
  const purchases = card('Purchases', MP_IC.token, null, empty('Token purchases will appear here once vending is connected to this environment.'));
  const body = sel ? renderLiveMeter(self, sel.devEui) : e('div', {style: {background: '#fff', border: '1px solid ' + MPC.line, borderRadius: 10}}, empty('No meters are linked to this account yet.'));
  return wrap([back, e('div', {key: 'h'}, head), e('div', {key: 'c'}, chips), e('div', {key: 's'}, strip), e('div', {key: 'b'}, body), e('div', {key: 'p', style: {marginTop: 12}}, purchases)]);
}

function renderCustomerPortal(self) {""")

# live meter view: no staff-only navigation for customers or inside the portal
i = s.index('function renderLiveMeter(self, eui) {'); j = s.index('\n}\n', i)
body = s[i:j]
assert body.count("const back = e('div', {onClick: () => self.setState({meterSel: null})") == 1
body = body.replace("const back = e('div', {onClick: () => self.setState({meterSel: null})", "const back = (mwCust() || st.screen === 'portal') ? null : e('div', {onClick: () => self.setState({meterSel: null})")
assert body.count("e('a', {href: CS_CONSOLE + ") == 3
body = body.replace("e('a', {href: CS_CONSOLE + ", "mwCust() ? null : e('a', {href: CS_CONSOLE + ")
assert body.count("const LA = LIVE_ASSIGN[eui]") == 1
body = body.replace("const LA = LIVE_ASSIGN[eui]", "const mwPortalView = mwCust() || st.screen === 'portal', LA = mwPortalView ? null : LIVE_ASSIGN[eui]")
# the staff "Client details / Assign client" card is not shown in the customer portal
assert body.count(", [client, 1, 300]])") == 3
body = body.replace(", [client, 1, 300]])", "].concat(mwPortalView ? [] : [[client, 1, 300]]))")
s = s[:i] + body + s[j:]

# ---------------------------------------------------------------- live data always goes through Mowana's own (permission-checked) proxy
s, n = re.subn(r"const MDMS_API = \(\(\) => \{.*?\}\)\(\);", "const MDMS_API = location.origin; // MOWANA: Laravel forwards /api/gateways and /api/devices to the live API", s, count=1)
assert n == 1, 'MDMS_API'
rep("      if (r.ok && j) return j;", "      if (r.status === 401) { location.href = '/login'; return new Promise(() => {}); }\n      if (r.ok && j) return j;")

# ================================================================ release 2: data pipeline, client accounts, bulk meters, email
EXTRA = (pathlib.Path(__file__).resolve().parent / 'frontend_extra.js').read_text(encoding='utf-8')
rep("// MOWANA: the customer portal for a real account", EXTRA + r"""// MOWANA: Settings > Email card
function mwMailCard(edit) {
  const e = React.createElement, {card, kv, pill} = mpKit(), m = MW().mail || {}, M = window.Mowana || {};
  const btn = (t, go, pri) => e('span', {onClick: go, style: {padding: '6px 12px', borderRadius: 6, background: pri ? MPC.blue : '#fff', color: pri ? '#fff' : MPC.blue, border: '1px solid ' + (pri ? MPC.blue : '#B8CFE8'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer'}}, t);
  return card('Outgoing email', MP_IC.mail, m.configured ? pill('Set up', MPC.okText, MPC.okBg) : pill('Not set up', MPC.warnText, MPC.warnBg),
    e('div', null,
      e('div', {style: {fontSize: 11.5, color: MPC.ink2, lineHeight: 1.5, marginBottom: 12}}, 'Used for “Forgot your password?” emails. Without it, users who forget their password ask an administrator, who opens the user in Settings › Users and clicks Reset link.'),
      m.configured ? e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14}},
        kv('SMTP server', m.host + ':' + m.port), kv('Encryption', m.encryption === 'ssl' ? 'SSL/TLS' : m.encryption === 'tls' ? 'STARTTLS' : 'None'), kv('Username', m.username || '—'), kv('From', (m.fromName ? m.fromName + ' <' : '') + m.fromAddress + (m.fromName ? '>' : ''))) : null,
      edit ? e('div', {style: {display: 'flex', gap: 8}}, btn(m.configured ? 'Change settings' : 'Set up email', () => M.mailForm && M.mailForm(), true), m.configured ? btn('Send me a test email', () => M.mailTest && M.mailTest()) : null) : null), {maxWidth: 760});
}

// MOWANA: the customer portal for a real account""")

rep("  portal: 'M3.5 4.5h17V16h-17zM8.5 20h7M12 16v4',\n", "  portal: 'M3.5 4.5h17V16h-17zM8.5 20h7M12 16v4',\n  mdm: 'M19.5 12a7.5 7.5 0 0 1-12.8 5.3M4.5 12a7.5 7.5 0 0 1 12.8-5.3M17.5 3.5v3.3h-3.3M6.5 20.5v-3.3h3.3',\n")
rep("['dash', 'Dashboard'], ['map', 'Network map'], ['reports', 'Reports'],\n", "['dash', 'Dashboard'], ['map', 'Network map'], ['reports', 'Reports'],\n  ['g', 'Meter data'], ['mdm', 'Data pipeline'],\n")
rep("  reports: ['Analytics', 'Reports'], network:", "  reports: ['Analytics', 'Reports'], mdm: ['Meter data', 'Meter data pipeline'], network:")
rep("    const out = {isTable: false, isReports:", "    const out = {mwTop: null, isTable: false, isReports:")
rep("    if (s === 'gateways') {\n", "    if (s === 'mdm') { out.mp = renderPipeline(this); return out; }\n    if (s === 'gateways') {\n")
rep("    const cfg = TABLES[s];\n    if (!cfg) return out;\n", "    const cfg = TABLES[s];\n    if (!cfg) return out;\n    out.mwTop = s === 'bulk' ? mwBulkPanel(this) : ['domestic', 'business', 'gov'].indexOf(s) >= 0 ? mwClientsPanel(this, s) : null;\n")
rep('<sc-if value="{{ isTable }}" hint-placeholder-val="{{ false }}">\n<div>\n', '<sc-if value="{{ isTable }}" hint-placeholder-val="{{ false }}">\n<div>\n<sc-if value="{{ mwTop }}" hint-placeholder-val="{{ false }}"><div style="margin-bottom:12px">{{ mwTop }}</div></sc-if>\n')

# ================================================================ release 3: ChirpStack (add gateway, add meter with a device profile)
# meters screen: panel of meters added from Mowana; only users with full "Commission a meter" get the Add meter button
rep("out.mwTop = s === 'bulk' ? mwBulkPanel(this) :", "out.mwTop = s === 'meters' ? mwMetersPanel(this) : s === 'bulk' ? mwBulkPanel(this) :")
rep("      add: isM ? () => this.setState({addMeter: true, mfDone: null}) : false,",
    "      add: isM && mwCan('meter.commission', 2) ? () => { mwCsLoad(this); this.setState({addMeter: true, mfDone: null, mfSrv: null}); } : false,")
# the add-meter form: device profile and application from ChirpStack (required), real client accounts and gateways
rep("    {k: 'appkey', label: 'AppKey', kind: 'text', req: 1, rx: 'hex32', type: 'password', mono: 1, span: '1 / -1', hint: 'Stored in the vault, never shown again.'},\n    {k: 'dclass', label: 'Device class', kind: 'seg', req: 1, opts: ['A', 'C']}]},",
    "    {k: 'appkey', label: 'AppKey', kind: 'text', req: 1, rx: 'hex32', type: 'password', mono: 1, span: '1 / -1', hint: 'Sent to ChirpStack only; Mowana does not keep it.'},\n    {k: 'dclass', label: 'Device class', kind: 'seg', req: 1, opts: ['A', 'C']},\n    {k: 'profile', label: 'Device profile (ChirpStack)', kind: 'select', req: 1, opts: mwProfiles().map(x => x.label), span: '1 / -1', hint: 'Required. The device is created in ChirpStack with this profile.'},\n    {k: 'app', label: 'ChirpStack application', kind: 'select', req: 1, opts: (mwCs().applications || []).map(a => a.name), span: '1 / -1'}]},")
rep("    {k: 'client', label: 'Client', kind: 'select', req: 1, opts: CLIENT_NAMES, span: '1 / -1'},",
    "    {k: 'client', label: 'Client account', kind: 'select', opts: (MW().clients || []).map(mwAcctLabel), span: '1 / -1', hint: 'Optional. Links the meter to the client’s portal.'},")
rep("    {k: 'gw', label: 'Gateway', kind: 'select', req: 1, opts: GW.map(g => g.id)},", "    {k: 'gw', label: 'Serving gateway', kind: 'select', opts: (mwCs().gateways || []).map(mwGwLabel)},")
rep("    {k: 'tech', label: 'Technician', kind: 'select', req: 1, opts: ['Kabelo Moloi', 'Amogelang Dube']},", "    {k: 'tech', label: 'Technician', kind: 'text', ph: 'Name'},")
rep("      const v = Object.assign({}, MF_DEFAULT, st.mf || {}), tried = st.mfTried;",
    "      const v = Object.assign({}, MF_DEFAULT, st.mf || {}), tried = st.mfTried, csO = mwCs();\n      if (!v.app && csO.applications) { const d = csO.applications.find(a => a.id === csO.defaultApplication) || (csO.applications.length === 1 && csO.applications[0]); if (d) v.app = d.name; }")
rep("      const errs = mfErrors(v, existing);", "      const errs = Object.assign(mfErrors(v, existing), st.mfSrv || {});")
rep("      const set = (k, val) => this.setState(x => ({mf: Object.assign({}, MF_DEFAULT, x.mf || {}, {[k]: val}), mfDone: null}));",
    "      const set = (k, val) => this.setState(x => ({mf: Object.assign({}, MF_DEFAULT, x.mf || {}, {[k]: val}), mfDone: null, mfSrv: null}));")
rep("""          const m = {serial: String(v.serial).toUpperCase(), deveui: String(v.deveui).toUpperCase(), mclass: v.mclass, size: v.size, client: v.client, suburb: v.suburb, gw: v.gw, lat: v.lat, lng: v.lng};
          this.setState(x => ({newMeters: [m].concat(x.newMeters || []), mf: {}, mfTried: false, mfDone: m.serial}));""",
    """          if (st.mfBusy) return;
          mwSubmitMeter(this, v);""")
rep("        close: () => this.setState({addMeter: false, mfTried: false, mfDone: null}),",
    "        saveLabel: st.mfBusy ? 'Adding to ChirpStack…' : 'Save and add to ChirpStack',\n        note: csO.status === 'loading' ? 'Loading device profiles from ChirpStack…' : csO.status === 'error' ? csO.error : false,\n        close: () => this.setState({addMeter: false, mfTried: false, mfDone: null, mfSrv: null}),")
rep(">Save meter</div>", ">{{ mf.saveLabel }}</div>")
rep('<sc-if value="{{ mf.errCount }}" hint-placeholder-val="{{ false }}">', '<sc-if value="{{ mf.note }}" hint-placeholder-val="{{ false }}"><div style="margin:12px 14px 0;padding:8px 12px;border:1px solid #EFDDB8;background:#FAF0DC;border-radius:6px;font-size:11.5px;color:#965A00">{{ mf.note }}</div></sc-if>\n<sc-if value="{{ mf.errCount }}" hint-placeholder-val="{{ false }}">')
rep("Shows as Pending until its first uplink arrives.", "Created in ChirpStack. It shows as never seen until it joins the network.")
rep("Commission a LoRaWAN meter and link it to a client", "Registers the meter and creates its device in ChirpStack")
# gateways: add gateway bar on the list
rep("      out.gwPage = renderGatewaysPage(this);", "      out.gwPage = st.gwSel ? renderGatewaysPage(this) : React.createElement('div', null, mwGwBar(this), renderGatewaysPage(this));")

# ================================================================ release 4: customer portal (myaccount)
# customers see the full portal (Overview, Usage, Purchases, Support, Tenants, My account); staff preview a real account read-only
rep("      if (mwCust()) out.portalPage = renderMyPortal(this, MW().account);", "      if (mwCust()) out.portalPage = mwPortal(this);")
rep("out.portalPage = open ? renderMyPortal(this, open, () => this.setState({cpAcct: null}))", "out.portalPage = open ? mwPortal(this, open.id, () => this.setState({cpAcct: null}))")
# Settings > Integrations (SMS, vending, payment gateway, CRM)
rep("const tabs = [manage && 'Users', manage && 'Roles & permissions', manage && 'Modules', manage && 'Email', manage && 'ChirpStack'].filter(Boolean);",
    "const tabs = [manage && 'Users', manage && 'Roles & permissions', manage && 'Modules', manage && 'Email', manage && 'ChirpStack', manage && 'Integrations'].filter(Boolean);")
rep("out.setIsMail = cur === 'Email' || cur === 'ChirpStack';", "out.setIsMail = cur === 'Email' || cur === 'ChirpStack' || cur === 'Integrations';")
rep("out.mailPage = cur === 'Email' ? mwMailCard(edit) : cur === 'ChirpStack' ? mwCsCard(edit) : null;", "out.mailPage = cur === 'Email' ? mwMailCard(edit) : cur === 'ChirpStack' ? mwCsCard(edit) : cur === 'Integrations' ? mwIntegCard(edit) : null;")

# ================================================================ Lesira SPMC meters: reading, consumption, battery from Mowana's own decoder
# consumption: Lesira meters read at midnight, so their chart is midnight-to-midnight days (no 4-hour toggle)
rep("const hwC = isHwDev(d), cu = st.lvCons === 'day' && !hwC ? 'day' : 'interval',", "const hwC = isHwDev(d), lzC = !!d.lesira, cu = lzC ? 'day' : st.lvCons === 'day' && !hwC ? 'day' : 'interval',")
rep("hwC ? e('span', {style: {fontSize: 10.5, color: MPC.mute}}, 'per daily report · 30 days')", "hwC || lzC ? e('span', {style: {fontSize: 10.5, color: MPC.mute}}, lzC ? 'midnight to midnight · 30 days' : 'per daily report · 30 days')")
rep("const liveOnline = d => d.device.lastSeenAt && (Date.now() - new Date(d.device.lastSeenAt).getTime()) < (isHwDev(d) ? 26 : LIVE_ONLINE_HOURS) * 3600e3;",
    "const liveOnline = d => d.device.lastSeenAt && (Date.now() - new Date(d.device.lastSeenAt).getTime()) < (isHwDev(d) || d.lesira ? 26 : LIVE_ONLINE_HOURS) * 3600e3;")
rep("const devModel = d => isHwDev(d) ? 'Honeywell 869531' : isGenDev(d) ?", "const devModel = d => isHwDev(d) ? 'Honeywell 869531' : d.lesira ? 'Lesira SPMC prepaid' : isGenDev(d) ?")
rep("txt((() => { if (isHwDev(d) || isGenDev(d)) {", "txt((() => { if (d.lesira && d.lesira.batteryPct != null) return d.lesira.batteryPct + '%'; if (isHwDev(d) || isGenDev(d)) {")
rep("const gTiles = e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(165px,1fr))'", "const gTiles = d.lesira ? mwLesiraTiles(d, on) : e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(165px,1fr))'")
rep("const gData = card('Latest decoded data',", "const gData = d.lesira ? mwLesiraData(d, card, kv) : card('Latest decoded data',")
rep("row([[gData, 2, 520]].concat(mwPortalView ? [] : [[client, 1, 300]])),", "row([[gData, 2, 520]].concat(mwPortalView ? [] : [[client, 1, 300]])),\n      d.lesira ? row([[consCard, 1, 640]]) : null,")


# Lesira: product picture in the header and a "Device picture" card (public/assets/lesira-meter.webp)
rep("e('div', {style: {width: 46, height: 46, borderRadius: 9, background: MPC.blueSoft, color: MPC.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}, ic(MP_IC.chip, 24)),",
    "d.lesira ? e('div', {style: {width: 46, height: 46, borderRadius: 9, background: '#F7F8FA', border: '1px solid ' + MPC.line2, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', overflow: 'hidden'}}, e('img', {src: 'assets/lesira-meter.webp', alt: 'Lesira SPMC prepaid water meter', style: {maxWidth: 40, maxHeight: 42, objectFit: 'contain', display: 'block'}})) : e('div', {style: {width: 46, height: 46, borderRadius: 9, background: MPC.blueSoft, color: MPC.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}, ic(MP_IC.chip, 24)),")
rep("row([[gInfo, 1, 380], [traffic, 2, 520]]),", "row((d.lesira ? [[mwLesiraPicture(card), 1, 280]] : []).concat([[gInfo, 1, 380], [traffic, 2, 520]])),")


P.write_text(s, encoding='utf-8')
print('patched', P.name)
