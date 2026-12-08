# Mowana: Laravel test site for Leeroy MDMS

`mowana.leeroysystems.cloud` is the pre-production test copy of the Leeroy MDMS. It uses **Laravel** for sign-in and
for everything the live app only mocks: users, roles & permissions, modules and customer portal accounts. Its front end
is a copy of the live app's (`project/Amplified IoT.dc.html` on the live branch), wired to the Laravel API.

**The live app is not changed.** Mowana has its own code (this folder, on its own branch), its own containers and
its own database. It reads live meter and gateway data from the live API (`https://leeroysystems.cloud/api/...`) with
GET requests only, so it shows the same live information without being able to change it.

## What works

| Area | How |
|---|---|
| Sign-in | Email and password, sessions, CSRF, 5 attempts a minute, suspended users signed out at once |
| Users | Settings › Users: invite, edit, suspend, delete, reset password (staff and customer logins) |
| Roles & permissions | Settings › Roles & permissions: click a cell to change it (— / Limited / Full); new roles, rename, delete. Screens a role may open are in the same matrix |
| Modules | Settings › Modules: switching a module off hides its screens and withdraws its capabilities for everyone (e.g. LoRaWAN network server hides LoRaWAN and Gateways; Customer portal signs customers out) |
| Passwords | Everyone changes their own password from the key icon next to their name (bottom of the sidebar). "Forgot your password?" on the sign-in page emails a one-hour reset link once Settings › Email has an SMTP server; until then an admin opens the user in Settings › Users and clicks Reset link, which gives a link to pass on |
| Email | Settings › Email: SMTP server, stored encrypted in the database (no redeploy needed), with a test-email button |
| Client accounts | Clients › Domestic / Business / Government: the accounts stored in Mowana of that type, above the design sample list. Add a client, link live meters (DevEUI), add portal logins. Customers sign in at the same address and see only their own meters, with live data |
| Bulk meters | Assets › Bulk meters: Add bulk meter form (meter number, role, size, type, DMA, DevEUI, location, bulk customer) or Import list (one per line). Needs full Commission a meter |
| Data pipeline | Meter data › Data pipeline: the collect → store → validate → analyse → VEE → report → vending cycle, hourly reads and retention (design sample figures), plus today's real uplinks for the live meters |
| Live data | `/api/gateways`, `/api/devices/{eui}[/consumption|battery|reports|valve]` are forwarded to the live API after a permission check; customers only reach their own meters |

The seed loads the live app's roles (Admin, Ops, Finance, Vendor, Field, plus Viewer and Customer), its staff list,
its nine modules, and the live client Leeroy Systems with meter 004A7701240C2033. Seeded staff have no known password:
an admin sets one in Settings › Users. Only the first admin (from the environment) can sign in at the start.

## Customer portal: myaccount.leeroysystems.cloud

The same Mowana app answers on `myaccount.leeroysystems.cloud` (set `MOWANA_PORTAL_HOST` to change it). There only
customers can sign in; staff are told to use the Mowana address. Customers get the live portal design, filled with
their own account:

- **Overview / Usage**: water left, reading, battery and usage (hourly, daily, monthly) of their meters, from the live data.
- **Purchases**: buy water (the meter is validated against Assets and the client accounts first), every purchase and
  token, CSV statement.
- **Support**: requests (leak, meter problem, token, billing…) with a reference; sent to the CRM when it is connected.
- **Tenants** (landlords): add a tenant to a property with lease dates. The tenant gets their own login (SMS link to set
  a password, valid 7 days) and buys the water while the lease runs; ending the lease, by the landlord or on its end
  date, removes the meter from the tenant and gives buying back to the landlord.
- **My account**: contact details, password, alert settings. KYC details are shown but only changed by a request with
  documents, which staff approve under Clients › KYC requests.

Alerts: every 30 minutes `portal:alerts` compares each meter's water left with the customer's threshold (and checks
the leak flags) and raises at most one alert per meter per day, in the portal and by SMS. `portal:daily` ends expired
leases, reminds landlords a week before, and sends waiting tickets to the CRM. The container runs the scheduler.

**Settings › Integrations**: SMS, vending system, payment gateway and CRM. Each is *Not connected* or *Test mode*
until its API is supplied: test mode runs the whole flow, but no SMS is delivered (see the SMS outbox), no money is
taken and tokens are marked TEST. The real providers plug into `app/Support/Portal/{Sms,Vending,Payments,Crm}.php`.

## Deploy on the VPS (next to the live app)

1. **DNS** (Hostinger › Domains › leeroysystems.cloud › DNS): add an `A` record `mowana` → the VPS IP address.
2. On the VPS, check out this branch somewhere separate from the live stack, e.g. `/opt/mowana`:
   ```bash
   git clone -b claude/optimistic-albattani-8y01dv https://github.com/Oteesworld/mdms.git /opt/mowana
   ```
3. Fill in the settings:
   ```bash
   cp /opt/mowana/mowana/deploy/.env.example /opt/mowana/mowana/deploy/.env
   ```
   Set `MOWANA_APP_KEY` (`echo "base64:$(openssl rand -base64 32)"`), `MOWANA_DB_PASSWORD`, `MOWANA_ADMIN_EMAIL`,
   `MOWANA_ADMIN_PASSWORD`, and `LIVE_DOCKER_NETWORK` (the live stack's network, from `docker network ls`).
4. Start it:
   ```bash
   cd /opt/mowana && docker compose -p mowana --env-file mowana/deploy/.env -f mowana/deploy/docker-compose.yml up -d --build
   ```
   Check it on the VPS: `curl -I http://127.0.0.1:8095/login` should answer `200`.
5. **Route the subdomain.** Ports 80 and 443 belong to the live stack's Caddy, so it must pass the new host name on.
   Add the block in `mowana/deploy/Caddyfile.mowana` to the Caddyfile that Caddy runs. This only adds a host name;
   `leeroysystems.cloud` is untouched. Caddy fetches the HTTPS certificate itself.

To update: `git pull` in `/opt/mowana` and run step 4 again. Migrations run at start; the seed only adds missing rows,
so changes made in Settings are kept.

## Develop locally

```bash
composer install
cp .env.example .env && php artisan key:generate
touch database/database.sqlite && php artisan migrate --seed   # set MOWANA_ADMIN_EMAIL/PASSWORD in .env first
php artisan serve
php artisan test
```

## Updating the front end from the live app

```bash
git show "origin/claude/zealous-planck-yrq4tv:project/Amplified IoT.dc.html" > "resources/frontend/Amplified IoT.dc.html"
python3 tools/patch_frontend.py
```
Mowana's own screens (data pipeline, client and bulk panels) are in `tools/frontend_extra.js`, which the script inserts.
The patch script stops with an error if the live file changed where Mowana hooks in, rather than patching the wrong place.

## Layout

- `app/Support/Catalog.php`: screens, capabilities, roles, modules and staff taken from the live app
- `app/Support/Access.php`: effective permissions (role grants minus switched-off modules)
- `app/Http/Controllers/LiveController.php`: read-only forwarding to the live API
- `resources/frontend/`: the live front end pages, served by `AppController` with the user's data injected
- `public/mowana.js`: sign-out and the Settings dialogs
- `deploy/`: Docker image start-up, compose file, Caddy site block
