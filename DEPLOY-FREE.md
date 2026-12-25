# Putting MechaSpare online for free

The website and the API run as two free projects on [Vercel](https://vercel.com), with a
free [MongoDB Atlas](https://www.mongodb.com/atlas) database. No card is needed. Vercel's
free plan is for personal, non-commercial use only. [Render](#instead-of-vercel-render) also
works, but may ask for a card. For a paid server with no such limits, see [DEPLOY.md](DEPLOY.md).

## What the free plans mean
- **The API only runs while someone uses it.** The first visit after a quiet spell is a
  little slower. Reminders and email retries go out the next time anyone uses the site.
- **Live connections restart** about every five minutes. The site reconnects by itself and
  gets what it missed.
- **A monthly allowance** of running time. If it runs out, Vercel pauses the API until it resets.
- **No texts.** There is no free SMS service, so phone numbers aren't confirmed.
- **512 MB** for the whole database, including uploaded photos and voice notes, unless you
  keep files in [Supabase](#more-room-for-files-supabase) (1 GB more).
- **No automatic backups.** Make them yourself, see below.
- Payment is cash only until you add provider keys.

## 1. Database (MongoDB Atlas)
1. Sign up and create a **Free** cluster (Singapore or Mumbai is closest to Pakistan).
2. **Database Access**: add a user with a long generated password (letters and digits only,
   so it needs no escaping in the address).
3. **Network Access**: allow `0.0.0.0/0`. The free hosts have no fixed address of
   their own, so the password is what protects the database.
4. **Connect → Drivers**: copy the address, put your password in, and add `mechaspare`
   before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/mechaspare?retryWrites=true&w=majority`

## 2. API (Vercel)
1. Sign up with your GitHub account.
2. **Add New → Project**, choose the `MechaSpare` repository, name it `mechaspare-api` and set
   **Root Directory** to `mechaspare-backend`. Its `vercel.json` runs it in Singapore.
3. Add these under **Environment Variables**, then deploy:

   | Setting | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | A long random string (32 characters or more) |
   | `REQUIRE_PHONE_VERIFICATION` | `false` |
   | `FRONTEND_URL` | The website's address from step 3, without a slash at the end |
   | `MONGODB_URI` | The address from step 1 |
   | `BREVO_API_KEY` | Your [Brevo](https://www.brevo.com) key, for password reset emails (free, 300 a day) |
   | `EMAIL_FROM` | A sender you confirmed in Brevo |
   | `FCM_SERVICE_ACCOUNT` | The Firebase service account key, for Android notifications |

A brand-new shop also needs its catalogue and first admin. Run this once on your own computer,
with `MONGODB_URI`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` set: `npm run prepare-hosted --prefix mechaspare-backend`

## 3. Website (Vercel)
1. **Add New → Project** again, same repository, named `mechaspare`, with **Root Directory**
   `mechaspare-frontend`.
2. Add `REACT_APP_API_BASE_URL` = `https://<your API address>/api`, then deploy.

Every push to `main` on GitHub then updates both by itself.

## More room for files: Supabase
Optional. Photos, voice notes, documents and videos then go to [Supabase](https://supabase.com)
instead of the database. Files uploaded before the switch keep working. Supabase pauses a free
project after a week without use; files can't be opened until you resume it.
1. In a Supabase project, open **Storage** and make two buckets: `mechaspare-public`
   (**Public** on) and `mechaspare-private` (**Public** off, for ID documents).
2. **Storage → S3 → New access key**. The secret is shown only once.
3. Add these to the API's settings, then redeploy:

   | Setting | Value |
   | --- | --- |
   | `STORAGE_DRIVER` | `s3` |
   | `S3_BUCKET` | `mechaspare-public` |
   | `S3_PRIVATE_BUCKET` | `mechaspare-private` |
   | `S3_ENDPOINT`, `S3_REGION` | As shown on the S3 page |
   | `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The access key from step 2 |
   | `S3_PUBLIC_URL` | `https://<project>.supabase.co/storage/v1/object/public/mechaspare-public` |

The backups below cover the database only, not files kept in Supabase.

## Instead of Vercel: Render
One service for both the website and API. It sleeps after 15 minutes without visitors.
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

## Optional settings
| Setting | What it adds |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Browser notifications. Make a pair with `npx web-push generate-vapid-keys`. |
| `SMS_PROVIDER` and its keys, then `REQUIRE_PHONE_VERIFICATION=true` | Phone confirmation by text (paid). |
| `JAZZCASH_*`, `EASYPAISA_*`, `STRIPE_SECRET_KEY` | Online payments. |

## Backups
From your own computer, with the Atlas address:
```powershell
$env:MONGODB_URI='<your Atlas address>'; npm run backup --prefix mechaspare-backend
```
It's saved in `mechaspare-backend/backups`. Close that window afterwards, so nothing else
you run there uses the live database.

## Mobile apps
Run the **Mobile build** workflow on GitHub with `https://<your address>/api`.
