# Putting MechaSpare online for free

The website and API run as one free service on [Render](https://render.com), with a
free [MongoDB Atlas](https://www.mongodb.com/atlas) database. You get an address like
`https://mechaspare.onrender.com`. For a paid server with no such limits, see
[DEPLOY.md](DEPLOY.md).

## What the free plans mean
- **It sleeps.** After 15 minutes without visitors, the next one waits about a minute.
- **No texts.** There is no free SMS service, so phone numbers aren't confirmed.
- **512 MB** for the whole database, including uploaded photos and voice notes.
- **No automatic backups.** Make them yourself, see below.
- Payment is cash only until you add provider keys.

## 1. Database (MongoDB Atlas)
1. Sign up and create a **Free** cluster (Singapore or Mumbai is closest to Pakistan).
2. **Database Access**: add a user with a long generated password (letters and digits only,
   so it needs no escaping in the address).
3. **Network Access**: allow `0.0.0.0/0`. Free Render services have no fixed address of
   their own, so the password is what protects the database.
4. **Connect → Drivers**: copy the address, put your password in, and add `mechaspare`
   before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/mechaspare?retryWrites=true&w=majority`

## 2. Website and API (Render)
1. Sign up with your GitHub account.
2. **New → Blueprint**, and choose the `MechaSpare` repository. Render reads `render.yaml`.
3. Fill in the values it asks for:

   | Setting | Value |
   | --- | --- |
   | `MONGODB_URI` | The address from step 1 |
   | `FRONTEND_URL` | The website's address: Vercel's, or this service's own |
   | `BREVO_API_KEY` | Your [Brevo](https://www.brevo.com) key, for password reset emails (free, 300 a day) |
   | `EMAIL_FROM` | A sender you confirmed in Brevo |
   | `FCM_SERVICE_ACCOUNT` | The Firebase service account key, for Android notifications |

   For a brand-new shop with no admin yet, also add `ADMIN_EMAIL` and `ADMIN_PASSWORD`
   (at least 10 characters) under the service's Environment.

4. Apply. The first start adds the parts catalogue, and your admin account if you set one.
5. Once you've signed in at `/admin/login`, change the password in Settings, then delete
   `ADMIN_PASSWORD` in Render.

Every push to `main` on GitHub then updates the site by itself.

## Optional, under the service's Environment
| Setting | What it adds |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Browser notifications. Make a pair with `npx web-push generate-vapid-keys`. |
| `SMS_PROVIDER` and its keys, then `REQUIRE_PHONE_VERIFICATION=true` | Phone confirmation by text (paid). |
| `JAZZCASH_*`, `EASYPAISA_*`, `STRIPE_SECRET_KEY` | Online payments. |

## Website on Vercel (optional, non-commercial use only on its free plan)
Render can serve the website by itself. To serve it from [Vercel](https://vercel.com) instead:
1. **Add New → Project**, choose the repository, and set **Root Directory** to `mechaspare-frontend`.
2. Add `REACT_APP_API_BASE_URL` = `https://<your Render address>/api`, then deploy.
3. In Render, set `FRONTEND_URL` to the Vercel address, without a slash at the end.

## Backups
From your own computer, with the Atlas address:
```powershell
$env:MONGODB_URI='<your Atlas address>'; npm run backup --prefix mechaspare-backend
```
It's saved in `mechaspare-backend/backups`. Close that window afterwards, so nothing else
you run there uses the live database.

## Mobile apps
Run the **Mobile build** workflow on GitHub with `https://<your address>/api`.
