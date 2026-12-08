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
| Customer portal | Settings › Customer accounts: create an account, link live meters (DevEUI), add a portal login. Customers sign in at the same address and see only their own meters, with live data. Staff can open any account's portal from that tab |
| Live data | `/api/gateways`, `/api/devices/{eui}[/consumption|battery|reports|valve]` are forwarded to the live API after a permission check; customers only reach their own meters |

The seed loads the live app's roles (Admin, Ops, Finance, Vendor, Field, plus Viewer and Customer), its staff list,
its nine modules, and the live client Leeroy Systems with meter 004A7701240C2033. Seeded staff have no known password:
an admin sets one in Settings › Users. Only the first admin (from the environment) can sign in at the start.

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
The patch script stops with an error if the live file changed where Mowana hooks in, rather than patching the wrong place.

## Layout

- `app/Support/Catalog.php`: screens, capabilities, roles, modules and staff taken from the live app
- `app/Support/Access.php`: effective permissions (role grants minus switched-off modules)
- `app/Http/Controllers/LiveController.php`: read-only forwarding to the live API
- `resources/frontend/`: the live front end pages, served by `AppController` with the user's data injected
- `public/mowana.js`: sign-out and the Settings dialogs
- `deploy/`: Docker image start-up, compose file, Caddy site block
