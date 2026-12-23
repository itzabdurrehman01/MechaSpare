# Putting MechaSpare online

One server runs everything with Docker: MongoDB, Redis, the API, the website, and
[Caddy](https://caddyserver.com), which gets and renews the HTTPS certificate for
your domain automatically.

## What you need
- A Linux server (Ubuntu 24.04, 2 GB RAM is enough to start) from any host:
  DigitalOcean, Hetzner, Vultr, Linode, AWS Lightsail…
- A domain, e.g. `mechaspare.pk`, with an **A record** pointing at the server’s IP.
- Ports 80 and 443 open.

## First deploy
```bash
# on the server
curl -fsSL https://get.docker.com | sh
git clone https://github.com/itzabdurrehman01/MechaSpare.git && cd MechaSpare

cp mechaspare-backend/.env.example mechaspare-backend/.env.production
nano mechaspare-backend/.env.production   # fill in, see below

DOMAIN=mechaspare.pk docker compose -f docker-compose.prod.yml up -d --build
```
Open `https://mechaspare.pk`. The first visit can take a few seconds while the
certificate is issued.

Add the sample parts catalogue and create your admin account:
```bash
export DOMAIN=mechaspare.pk
docker compose -f docker-compose.prod.yml exec backend npm run seed
docker compose -f docker-compose.prod.yml exec backend npm run create-admin -- you@yourdomain.com "Your Name"
```
The second command prints a random password once; change it after signing in at
`/admin/login`. In production the seed adds parts only, never the demo accounts.

## `.env.production`
| Setting | What it is |
| --- | --- |
| `JWT_SECRET` | Long random string. `openssl rand -base64 48`. The server won’t start without a strong one. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Browser notifications: `npx web-push generate-vapid-keys`. |
| `SMS_PROVIDER` + its keys | Texts for phone confirmation: `twilio` or `http` (any Pakistani SMS gateway). See `services/smsService.js`. |
| `JAZZCASH_*`, `EASYPAISA_*`, `STRIPE_SECRET_KEY` | Payment methods; each turns on when its keys are set. Use the providers’ sandbox keys first. |
| `S3_*`, `STORAGE_DRIVER=s3` | Store photos and documents in S3, Cloudflare R2 or Backblaze instead of the server’s disk. |
| `BACKUP_S3_BUCKET` | Copy every nightly database backup off the server. Strongly recommended. |
| `SENTRY_DSN` | Crash reports from the API. Set `SENTRY_DSN_WEB` when running compose for the website’s. |
| `FCM_SERVICE_ACCOUNT`, `APNS_*` | Push notifications in the Android and iPhone apps. |
| `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` | Lets in-app calls connect on strict mobile networks (e.g. a coturn server). |

`MONGODB_URI`, `REDIS_URL`, `FRONTEND_URL` and `BACKEND_PUBLIC_URL` are set by the
compose file from `DOMAIN`.

## Updating
```bash
git pull
DOMAIN=mechaspare.pk docker compose -f docker-compose.prod.yml up -d --build
```

## Backups
The API backs up the database every night (and copies it off-site when
`BACKUP_S3_BUCKET` is set). To restore:
```bash
docker compose -f docker-compose.prod.yml exec backend npm run restore -- --list
docker compose -f docker-compose.prod.yml exec backend npm run restore -- <name> --yes
```

## The mobile apps
Build them against the live address:
```bash
cd mechaspare-mobile
MOBILE_API_URL=https://mechaspare.pk/api npm run apk          # Android
MOBILE_API_URL=https://mechaspare.pk/api npm run build:web && npx cap sync ios   # iPhone (on a Mac)
```
Or run the **Mobile build** workflow on GitHub with the API address filled in.
Publishing needs a Google Play developer account and an Apple Developer account.
