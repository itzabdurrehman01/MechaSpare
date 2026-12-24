# Putting MechaSpare online

This is for a paid server. To host it for free, see [DEPLOY-FREE.md](DEPLOY-FREE.md).

One server runs everything with Docker: MongoDB, Redis, the API, the website, and
[Caddy](https://caddyserver.com), which gets and renews the HTTPS certificate for
your domain automatically.

## What you need
- A Linux server (Ubuntu 24.04, at least 2 GB RAM and 25 GB disk) from any host:
  DigitalOcean, Hetzner, Vultr, Linode, AWS Lightsail…
- A domain, e.g. `mechaspare.pk`, with an **A record** pointing at the server’s IP.
- Ports 80 and 443 open.
- An SMS account (Twilio or a Pakistani gateway). New customers can’t book, and
  mechanics can’t send offers, until they confirm their phone with a texted code.
- An email account that can send (e.g. Gmail with an app password), for password resets.

## First deploy
On the server, signed in as root:
```bash
# with 2 GB of memory, add swap so building the website can't run out
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

curl -fsSL https://get.docker.com | sh
git clone https://github.com/itzabdurrehman01/MechaSpare.git && cd MechaSpare
bash deploy.sh mechaspare.pk
```
`deploy.sh` creates `mechaspare-backend/.env.production` with strong random keys,
builds and starts everything, and adds the sample parts catalogue (parts only, never
the demo accounts). Open `https://mechaspare.pk`; the first visit can take a few
seconds while the certificate is issued.

Create your admin account:
```bash
docker compose -f docker-compose.prod.yml exec backend npm run create-admin -- you@yourdomain.com "Your Name"
```
It prints a random password once; change it after signing in at `/admin/login`.

Then add your SMS and email settings and apply them:
```bash
nano mechaspare-backend/.env.production   # see below
bash deploy.sh
```

## `.env.production`
| Setting | What it is |
| --- | --- |
| `JWT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Made by `deploy.sh`. Keep them: changing `JWT_SECRET` signs everyone out, and new VAPID keys stop existing browser notifications. |
| `VAPID_SUBJECT` | `mailto:` address that browser makers can contact about notifications. |
| `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_FROM` | Password reset and address confirmation emails. Without them none are sent. |
| `SMS_PROVIDER` + its keys | Texts for phone confirmation: `twilio` or `http` (any Pakistani SMS gateway). See `services/smsService.js`. |
| `JAZZCASH_*`, `EASYPAISA_*`, `STRIPE_SECRET_KEY` | Payment methods; each turns on when its keys are set. Use the providers’ sandbox keys first. |
| `S3_*`, `STORAGE_DRIVER=s3` | Store photos and documents in S3, Cloudflare R2 or Backblaze instead of the server’s disk. |
| `BACKUP_S3_BUCKET` | Copy every nightly database backup off the server. Strongly recommended. |
| `SENTRY_DSN` | Crash reports from the API. Set `SENTRY_DSN_WEB` when running compose for the website’s. |
| `FCM_SERVICE_ACCOUNT`, `APNS_*` | Push notifications in the Android and iPhone apps. |
| `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` | Lets in-app calls connect on strict mobile networks (e.g. a coturn server). |

`NODE_ENV`, `TRUST_PROXY`, `MONGODB_URI`, `REDIS_URL`, `FRONTEND_URL` and `BACKEND_PUBLIC_URL` are set by the
compose file from `DOMAIN`.

## Updating
```bash
git pull && bash deploy.sh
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
