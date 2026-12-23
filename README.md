# app-comi

![The ranking, the home screen and a member's door pass, side by side](.github/media/hero.png)

A PWA for a university student association: events, QR check-in, points and
rankings. It is built for phones, and the junta screens also have a wider layout
for laptops. It was made for the Comissió Cultural i de Festes del TecnoCampus
and is MIT-licensed so other campus associations can fork it.

It is meant to keep members coming in the second term, with a ranking by
contribution, a public "yes" list and scheduled reveals.

It is live at <https://comi-app.pages.dev>. Getting in needs an invitation from
the committee, so a visitor only reaches the door. The screenshots below come
from the local seed, where members are named after the NATO alphabet and
addresses are `@example.test`. No real member appears in this repository, and CI
fails the build if one does.

## What it does

Events are published straight away, or scheduled to reveal themselves at a time
the committee picks, with a countdown in between. Members say yes, and the yes is
public. At the door somebody from the committee scans the pass, and the points
and the attendance are saved in the same transaction. A member can also check in
by location, and the server decides whether they are close enough.

Points come from a scale the committee edits in the app. Turning up is worth
something and carrying tables is worth more. The ranking shows schools first and
people second, filtered by term. Badges are awarded and never taken back.
Streaks are computed on every read and never stored, so undoing a check-in also
corrects them.

There are also ideas that members propose and vote on, car sharing where only the
driver sees a phone number, a gallery that only the people who came can add to, a
treasure hunt whose photo proofs the committee validates one at a time, and an
arrival and departure diptych for each night.

The app has a light and a dark theme. It follows the phone, and each member can
change it in their profile (_Ajustos_ → _Aspecte_: _Automàtic_, _Clar_ or
_Fosc_). The scanner and full-screen photos are always dark.

The junta area opens on _Per fer_ (what is waiting), _Plans_, _Reunions_, _Gent_
and _Configuració_.

Four things work without signal: scanning someone in, checking yourself in,
submitting a proof and posting an idea. They are written to an IndexedDB queue
before the network is touched, and the server functions are idempotent on an id
the client generates once.

<table>
<tr>
<td width="25%"><img src=".github/media/event.png" alt="An event: date, venue, price, places left, and who is going"></td>
<td width="25%"><img src=".github/media/points.png" alt="The points screen: a person, and a reason worth twenty points"></td>
<td width="25%"><img src=".github/media/payments.png" alt="Who is coming and who has paid"></td>
<td width="25%"><img src=".github/media/badges.png" alt="The stickers a member has earned, and the ones still missing"></td>
</tr>
<tr>
<td>An event, with its price and the places left.</td>
<td>After the door: mark who did the work and tap the reason.</td>
<td><em>Qui ve i pagaments</em>: who has paid. Amber is pending.</td>
<td>Badges, including the ones not earned yet and how to get them.</td>
</tr>
</table>

![The committee statistics: who is drifting away, and what to do about it](.github/media/dashboard.png)

_Estadístiques_, under _Configuració_, is meant to be read on a laptop.

## Stack

|          |                                                                 |
| -------- | --------------------------------------------------------------- |
| Frontend | React 19 + TypeScript + Vite 8                                  |
| Styling  | Tailwind v4 over CSS custom properties. Light and dark themes   |
| PWA      | `vite-plugin-pwa` (Workbox), installable, `display: standalone` |
| Backend  | Supabase: Postgres, RLS, Auth, Edge Functions                   |
| i18n     | react-i18next: Catalan (default), Spanish, English              |
| Hosting  | Cloudflare Pages                                                |

## Getting started

Requires Node 24 (see `.nvmrc`), npm, and Docker Desktop for the local Supabase
stack.

```
npm ci
cp .env.example .env      # fill it in — see the note on hex colours inside
npm run dev
```

## Database

Migrations are versioned in this repo and applied with the Supabase CLI. Don't
edit the schema through the dashboard.

```
npm run db:start          # Postgres, Auth and PostgREST in Docker
npm run db:reset          # re-applies every migration, then the seeds
npm run db:new -- nom     # a new migration file
npm run db:test           # the pgTAP policy tests
npm run test:rls          # the same policies, through PostgREST
npm run db:types          # regenerate src/lib/database.types.ts
npm run db:types:check    # fail if that file no longer matches the schema
npm run db:lint
npm run db:stop
```

Run `npm run db:types` after any migration that changes a table, a view or a
function signature, and commit the result. CI runs `db:types:check` against a
database built from the migrations in the commit and fails if the two disagree.

Applying to a hosted project:

```
npx supabase link --project-ref <ref>
npm run db:push
```

`supabase/seed/` is applied by `db:start` and `db:reset` and never by
`db:push`, so the test helpers live there.

### Term dates, and moving them every year

The chips above the ranking (the whole course, first term, second, third) are
rows in `public.ranking_periods`. The committee changes them in the app, with no
developer and no deploy.

In the junta area, open _Configuració_ → _Els períodes del rànquing_. The screen
asks for the day each term starts and the day the course ends, and saves them
together. A term ends when the next one begins.

A point counts in the term the event happened in. Setup points for September's
party entered in October still count in September.

## Signing in

Sign in with Google. There is no association domain, so there is no verified
sender, and Supabase's built-in SMTP allows two messages an hour. The first event
of the year brings about a hundred sign-ups in one evening.

A Google account is enough to get a profile, but the profile arrives as
`pendent`. To get in, a member redeems an invitation code (`redeem_invite()`) or
the junta accepts them.

Signing in by email is still in the codebase behind `VITE_AUTH_EMAIL_FALLBACK`,
along with its templates. Set it to `true` and the email field, the magic link
and the six-digit code come back next to the Google button. It is off because the
emails can't be delivered.

### Checking the iPhone round trip

Do this on a real iPhone before the first event. It takes ten minutes, anyone on
the committee can do it, and it can't be checked from a laptop.

A web app added to the iPhone home screen has its own storage, separate from
Safari, so a session created in one doesn't exist in the other. That broke the
old magic link: tapped in Mail, it opened Safari and the installed app stayed
signed out. The email carries a six-digit code for that reason.

With Google, the app navigates away and Google redirects back to our own origin,
which is inside the manifest scope. Since iOS 12.2 an out-of-scope navigation
from an installed app opens in an in-app browser, and a redirect back into scope
returns to the app. The PKCE verifier stays in the context that started the trip.

It has been run on a real iPhone against the deployed app (installed from the
icon, Safari closed) and it comes back inside the app with a session. iOS has
changed this behaviour before, and it also depends on the Google client being
configured for the origin you are testing. Run it at the start of each year and
after any change to the redirect URLs.

The test:

1. On an iPhone, in Safari, open the app and add it to the home screen.
2. Close Safari completely. Open the app from the icon.
3. Tap _Entra amb Google_ and complete the Google sign-in.
4. Watch where you end up.

Pass: you land back inside the app, full screen, with no Safari address bar, and
you are signed in.

Fail, and what each looks like:

| What you see                                                                                   | What it means                                                                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| You end up in Safari with an address bar, signed in there, and the icon is still signed out    | iOS sent the round trip to Safari instead of the in-app browser. This is the important one.       |
| The app reopens showing _"Sembla que has entrat però la sessió s'ha quedat al navegador"_      | The same thing, caught by the app. That message only ever appears in this case.                   |
| Google shows an error about a disallowed browser or user agent                                 | Google is refusing the in-app browser as an embedded webview.                                     |
| Everything works, but it asks for your Google password even though you are signed in elsewhere | Not a failure. The in-app browser does not share Safari's cookies. Mildly annoying, nothing more. |

If it fails, the installed app can't sign anybody in. Do these two things, in
this order:

1. Set `VITE_AUTH_EMAIL_FALLBACK=true` and redeploy. The email path with the
   six-digit code works from the icon. It will hit the SMTP rate limit, so pair
   it with a real SMTP provider or a bought domain.
2. Until that is sorted, stop showing the install screen on iOS.

Report the result either way: an issue on the repo, or a note wherever the
committee keeps decisions.

## Deploying

Do these in order. The Cloudflare URL doesn't exist until the first build, and
Supabase needs it afterwards.

`<ref>` is the Supabase project ref (the subdomain of the project URL) and
`<project>` is the Cloudflare Pages project name.

### 1. Supabase — enable pg_cron, before anything else

Dashboard → Database → Extensions → search `pg_cron` → enable.

Do this first. The retention migration needs it, and creating the extension from
a migration on a hosted project can leave the schema grants half-set even when
the dashboard reports it active.

Enable `pg_net` too. Migration 47 needs it to send the reveal notification, and
it raises `0A000` with instructions if it is missing.

### 2. Supabase — push the schema

```
npx supabase link --project-ref <ref>
npm run db:push
```

Do not run `supabase config push`. `supabase/config.toml` is set up for local
development: it would set the project's Site URL to `http://127.0.0.1:5173` and
overwrite the Google credentials with the local test client. Auth settings are
done in the dashboard, in the steps below.

`db push` sends migrations and nothing else: no seeds, no auth config, no email
templates.

There are two projects, staging and production, and staging is kept level with
production. Every migration goes to staging first, gets checked there, and then
goes to production. Staging once fell four migrations behind, so check it is
level.

```
# staging first, always
npx supabase link --project-ref <staging-ref> && npm run db:push
# look at it, then
npx supabase link --project-ref <production-ref> && npm run db:push
```

Take a backup before each round. The commands are in [Backups](#backups).

### 3. Google Cloud — the production OAuth client

APIs & Services → Credentials → Create credentials → OAuth client ID → Web
application.

Authorized redirect URI: exactly one, and it is Supabase's callback, not the
app's address.

```
https://<ref>.supabase.co/auth/v1/callback
```

Leave Authorized JavaScript origins empty. The app never talks to Google
directly; Supabase does the exchange.

On the OAuth consent screen, the application name is what people see on the
Google page as _"Continue to …"_. Put the association's name there.

### 4. Supabase — turn Google on

Authentication → Providers → Google → enable, and paste the client ID and secret
from the previous step.

### 5. Cloudflare Pages — connect and build

Workers & Pages → Create → Pages → Connect to Git → pick the repository.

| Setting                | Value           |
| ---------------------- | --------------- |
| Framework preset       | None            |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Root directory         | `/`             |

Environment variables, for both Production and Preview:

| Variable                 | Value                                        |
| ------------------------ | -------------------------------------------- |
| `NODE_VERSION`           | `24`                                         |
| `VITE_APP_NAME`          | the association's full name                  |
| `VITE_APP_SHORT_NAME`    | the short one, what shows under the icon     |
| `VITE_APP_LOGO`          | `comi` for the official mark, empty for text |
| `VITE_APP_DESCRIPTION`   | one line                                     |
| `VITE_APP_TAGLINE`       | shown under the wordmark on the door         |
| `VITE_THEME_COLOR`       | `#fff9ef`                                    |
| `VITE_BACKGROUND_COLOR`  | `#fff9ef`                                    |
| `VITE_DEFAULT_LOCALE`    | `ca`                                         |
| `VITE_TIME_ZONE`         | `Europe/Madrid`                              |
| `VITE_SUPABASE_URL`      | `https://<ref>.supabase.co`                  |
| `VITE_SUPABASE_ANON_KEY` | the project's anon key, public by design     |
| `VITE_WHATSAPP_URL`      | the group invite link; public, may be empty  |
| `VITE_SITE_URL`          | `https://<project>.pages.dev`, no slash      |

`VITE_SITE_URL` only feeds the link-preview image (`og:image` must be an
absolute URL). If it is empty, the build works and the preview has no picture.
The image is `public/og-image.png`, rendered from the same local SVG. Run
`node scripts/make-og-image.mjs --icons` with Node 24 and Chrome or Chromium to
regenerate all PNGs. Set `CHROME_PATH` if needed. For a fork, set `APP_ICON_SVG`
to a local SVG with a six-digit root fill and `APP_ICON_BACKGROUND` to its
six-digit hex background. Without `--icons` the script updates only the preview.

The artwork is opt-in. With `VITE_APP_LOGO=comi` the interface and shared cards
use the local cream vector. With an empty or unknown value they use
`VITE_APP_SHORT_NAME` (including `CI`). Changing the name alone never selects a
logo. Forks should also replace the static icons and preview image. The two Latin
WOFF2 subsets are served locally. The font packages include their OFL licences.

Paste the hex colours plain, with no quotes. The quoting rule in `.env.example`
is a dotenv quirk and doesn't apply here.

If `VITE_APP_NAME`, `VITE_APP_SHORT_NAME`, `VITE_SUPABASE_URL` or
`VITE_SUPABASE_ANON_KEY` is missing, the build stops and names it.

`public/_headers` is copied into `dist` and picked up automatically. It stops the
HTTP cache holding a stale `index.html` or `sw.js`, which would show pre-reveal
content after a reveal. There is no `_redirects` file: see the comment in
`_headers`.

Deploy. Note the URL: `https://<project>.pages.dev`.

### 6. Supabase — point auth at the real address

Authentication → URL Configuration.

Site URL:

```
https://<project>.pages.dev
```

Redirect URLs. The second line covers preview deploys, which get a different
hostname on every pull request.

```
https://<project>.pages.dev/**
https://*.<project>.pages.dev/**
```

No rebuild is needed. The app takes its redirect from `window.location.origin` at
run time.

### 7. GitHub — the keepalive URLs and keys

Settings → Secrets and variables → Actions. The URLs go under Variables, the anon
keys under Secrets:

| Name                        | Kind     | Value                                   |
| --------------------------- | -------- | --------------------------------------- |
| `SUPABASE_URL`              | Variable | production, `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY`         | Secret   | production's anon key                   |
| `STAGING_SUPABASE_URL`      | Variable | Staging, `https://<ref>.supabase.co`    |
| `STAGING_SUPABASE_ANON_KEY` | Secret   | Staging's anon key                      |

Free-tier projects pause after a week without activity, which will happen over
the summer. The workflow runs every day and reads one row from each project,
production and Staging separately, so the run turns red showing which one is
down. An empty variable or secret fails the job with a message naming it. A key
saved in the wrong tab reads as empty.

To check it, run `gh workflow run keepalive.yml` (it only works once the file is
on `main`) and open the run: both `ping (production)` and `ping (staging)` must
be green and print `production: HTTP 200` / `staging: HTTP 200`.

GitHub also disables scheduled workflows in a public repository after 60 days
with no commits, and emails the owner. Act on that email, or the databases will
pause.

### 8. Supabase — make the first person the owner

Sign in through the app with Google first, so the profile row exists. Then, in
the SQL editor:

```sql
-- Once, for the first person. Everything after this happens in the app.
update public.profiles
   set estat = 'actiu',
       role  = 'owner'
 where id = (select id from auth.users where email = 'you@example.com');
```

This is the one step that can't be done from the app. `admin_set_member_role`
refuses anybody who is not an admin, and only an owner can grant the `owner`
role. The SQL editor runs as `postgres`, and the trigger that protects `role` and
`estat` only fires for `authenticated`.

Make the first account `owner`. If it is only an admin, the installation can
never have an owner. After this, an owner or an admin names the rest of the junta
from _La junta_ (under _Configuració_), and every change goes to `audit_log`.
This first one does not.

If somebody signs in and sees "La junta t'ha d'acceptar", they are `pendent`
until the junta accepts them from _Invitacions_, or until they enter an
invitation code. A pending member can see the calendar but can't sign up for
anything and has no QR.

### 9. Supabase — the reveal notification (optional)

The app works without this. «Avisa'm» records the interest either way, and
whoever pressed it finds the event at the top of their home screen the first time
they open the app after the reveal. This step makes the phone buzz on the day.

On iOS a PWA only receives notifications if the person has added it to their home
screen.

Generate a key pair. The public half ships in the bundle. The private half signs
and must never be in this repo.

```
npx web-push generate-vapid-keys
```

Then:

1. Cloudflare Pages → the build environment → `VITE_VAPID_PUBLIC_KEY` = the
   public key. Without it the app never asks for the permission.

2. Deploy the function. Until then nothing shows under Edge Functions in the
   dashboard.

   ```
   npx supabase functions deploy reveal-push
   ```

3. Set the secrets. They belong to the project, not to one function: Supabase →
   Project Settings → Edge Functions → Secrets, or from here with
   `npx supabase secrets set NAME=value`. Every function sees all of them.

   | Name                | Value                                    |
   | ------------------- | ---------------------------------------- |
   | `VAPID_PUBLIC_KEY`  | the public key                           |
   | `VAPID_PRIVATE_KEY` | the private key                          |
   | `VAPID_SUBJECT`     | `mailto:` and an address the junta reads |
   | `REVEAL_PUSH_TOKEN` | a long random string you invent          |
   | `APP_ORIGIN`        | the site's address, no trailing slash    |

   `SUPABASE_URL` and `SUPABASE_ANON_KEY` are not in that list because the
   runtime injects them, and `reveal-push` uses neither.

4. Supabase → SQL editor, so the cron can reach the function. Do this last: it is
   what arms the job. Use the same token, and the function's URL.

   ```sql
   select vault.create_secret('<REVEAL_PUSH_TOKEN>', 'reveal_push_token');
   select vault.create_secret(
     'https://<ref>.supabase.co/functions/v1/reveal-push', 'reveal_push_url');
   ```

The anon key is public, so `verify_jwt` can't tell our cron from a stranger.
`reveal-push` is the only function with `verify_jwt = false` and checks
`REVEAL_PUSH_TOKEN` instead. It holds no database credential: it only encrypts
and sends what arrives in the request body.

Until the two `vault` secrets exist, the cron logs a warning every minute and
sends nothing.

### 10. Test it on an iPhone

See [Checking the iPhone round trip](#checking-the-iphone-round-trip). Do it
before the first event.

### If you ever turn the email fallback back on

`VITE_AUTH_EMAIL_FALLBACK=true` is only half of it. The email templates in
`supabase/templates/` are wired up in `config.toml`, which is local-only, so they
also have to be pasted into Authentication → Emails in the dashboard. Otherwise
new members get Supabase's English default. Turn _Confirm email_ off there too,
so the sign-in link is the confirmation.

## Security

The anon key is public by design. It ships in the JavaScript bundle and is
visible in devtools. Row Level Security is the only boundary, so every table has
policies and every policy has a test.

The `service_role` key is not in this repo, not in `.env.example`, not commented
out, and never in the frontend. It bypasses every policy in `supabase/`. It lives
as a Supabase Functions secret, and the platform injects it into Edge Functions
automatically. `reveal-push`, the only Edge Function here, doesn't use it: it has
no Supabase client.

There are two test layers:

- pgTAP (`supabase/tests/`) checks what has no HTTP signature: RLS enabled, views
  that are `security_invoker`, definer functions with a pinned `search_path`, the
  partial unique index the check-in depends on.
- Vitest through PostgREST (`tests/rls/`) checks what has no SQL signature:
  resource embedding, the filtered `count=exact`, the status codes the UI
  branches on, and the real GoTrue signup path.

Two things to know before writing a query:

- `select('*')` on `profiles` works and returns nothing sensitive. The check-in
  credential is in `profile_secret` (own row only, admins can't read it) and the
  phone number in `profile_contact` (own row plus the junta). They are separate
  tables because revoking columns made `*` fail.
- Scheduled content is filtered with Postgres `now()`. An `if` in React hides
  nothing, because the response is in the network tab.

### The audit trail, and answering a subject access request

`audit_log` records role changes, membership approvals and payment marks: who did
what to whom.

It is kept for 24 months and then deleted. A `pg_cron` job runs
`private.purge_audit_log()` nightly at 04:30. Nobody can run it by hand, not even
an admin.

A member doesn't see their own rows in the app. If someone exercises their right
of access under GDPR, the association still has to hand over what it holds about
them, and the app has no screen for that.

An owner runs this in the Supabase SQL editor. Replace the uuid on the first line
with the person's profile id. It is plain SQL, because the SQL editor doesn't
support psql meta-commands.

```sql
-- Everything the association holds about one person.
-- Run as the project owner. Give them the output, not the query.
with subject as (select '00000000-0000-0000-0000-000000000000'::uuid as id)
select 'perfil' as font, to_jsonb(p) as dades
  from public.profiles p, subject s where p.id = s.id
union all
select 'contacte', to_jsonb(c)
  from public.profile_contact c, subject s where c.id = s.id
union all
select 'inscripcions', to_jsonb(a)
  from public.attendances a, subject s where a.user_id = s.id
union all
select 'punts', to_jsonb(l)
  from public.points_log l, subject s where l.user_id = s.id
union all
select 'propostes', to_jsonb(pr)
  from public.proposals pr, subject s where pr.user_id = s.id
union all
select 'vots', to_jsonb(v)
  from public.proposal_votes v, subject s where v.user_id = s.id
union all
select 'invitacio_usada', to_jsonb(iu)
  from public.invite_uses iu, subject s where iu.user_id = s.id
union all
select 'dades_viatger', to_jsonb(v)
  from public.dades_viatger v, subject s where v.user_id = s.id
union all
-- Who on the committee opened their traveller details. Those rows name the
-- event as target and list the people in `detall`, so `target_id` misses them.
select 'consultes_dades_viatger', to_jsonb(al)
  from public.audit_log al, subject s
 where al.accio = 'consulta_viatgers' and al.detall->'persones' ? s.id::text
union all
-- Both directions: rows about them, and rows recording what they did while on
-- the committee. Somebody asking what is held about them is owed both.
select 'registre_sobre_ell', to_jsonb(al)
  from public.audit_log al, subject s where al.target_id = s.id
union all
select 'registre_fet_per_ell', to_jsonb(al)
  from public.audit_log al, subject s where al.actor_id = s.id;
```

`profile_secret` is left out. It holds a QR token, and anybody holding it could
be checked in as that person. If they ask for it, rotate it first.

Still to do before launch: the GDPR notice has to name traceability as a purpose
for processing, and it has to be written before the first sign-up.

## Backups

This is a free-tier project, so there is no PITR and there are no managed
backups. There is no nightly job either, because it would need the `service_role`
key as a GitHub Actions secret. See the monthly checklist below.

Take a full backup before every round of migrations, download it and keep it
outside this repository. A full backup is three SQL files and the bucket files.

### The database

```
npx supabase db dump --linked -s public,private,auth -f <somewhere>/<date>-schema.sql
npx supabase db dump --linked --data-only -s public,private,auth -f <somewhere>/<date>-data.sql
npx supabase db dump --linked --role-only -f <somewhere>/<date>-roles.sql
```

Include `auth`. `public.profiles.id` references `auth.users(id)`, so a
`public`-only dump doesn't restore.

Include `private`. `private.event_geo` holds the coordinates of every event.
PostgREST doesn't expose that schema, so no screen shows they are missing, and
without them check-in by location stops working.

Do not add `storage` to the list. It would dump the rows of `storage.objects`
without the files, and those rows would collide with the buckets the migrations
create. The files are copied separately, and uploading them recreates the rows.

The data file starts with `set session_replication_role = replica`, so triggers
and foreign keys don't fire while it loads.

Check the dump: `grep -c 'private"."event_geo"'` on the data file, and count the
tuples of `profiles` and `events` against the project.

### The bucket files

There are five buckets, from `supabase/config.toml` and the storage migrations:
`event-covers`, `door-photos`, `event-photos`, `gimcana-photos`, `avatars`. All
are private. The CLI copies one path at a time, so copy each bucket recursively:

```
for b in event-covers door-photos event-photos gimcana-photos avatars; do
  npx supabase storage cp -r --linked "ss:///$b" "<somewhere>/<date>-storage/$b"
done
```

`npx supabase storage ls -r --linked ss:///<bucket>` lists a bucket, to compare
file counts afterwards. If a migration adds a bucket, add it to the loop;
`grep -rn "storage.buckets" supabase/migrations` finds them.

### What a dump does not carry

The Vault, where `reveal_push_url` and `reveal_push_token` live. After restoring
into a new project, reveal notifications stop until both secrets are put back by
hand (step 9).

The `pg_cron` jobs: `purge-audit-log`, `send-reveal-pushes`,
`purga-avis-pendents` and `purga-dades-viatger`. They live in the `cron` schema,
which is not in the dump. Migrations 10, 47, 87 and 90 create them, so a restore
that skips the migrations has no jobs.

### Restoring

Order matters.

1. A new project, with `pg_cron` and `pg_net` enabled first (deploy step 1).
2. Roles: `psql … -f <date>-roles.sql`. One line may fail on a role that only the
   managed platform has (`supabase_realtime_admin`). The `ALTER ROLE` lines
   before it are the ones that matter.
3. Schema: `<date>-schema.sql`, then data: `<date>-data.sql`. Use
   `supabase_admin` locally; on a hosted project you have the `postgres` role. A
   hosted project already has its own `auth` tables, so expect "already exists"
   and "multiple primary keys" errors from the `auth` part of the schema file.
   Ignore those. Errors about `public` or `private` are real.
4. The bucket files, bucket by bucket, the other way round:
   `npx supabase storage cp -r --linked "<somewhere>/<date>-storage/<bucket>" "ss:///<bucket>"`.
5. The Vault secrets, and the four cron jobs if the migrations didn't run.
6. Check: row counts of `profiles`, `events` and `auth.users`, that
   `private.event_geo` is populated, `select jobname from cron.job`, and one
   cover photo that opens in the app.

This was rehearsed locally, from a dump of the shared development database into
an empty database in a throwaway container of the same Postgres image. The schema
and data files loaded with zero errors and the counts matched (59 profiles, 12
events, 59 users and 59 identities). A dump taken from the restored database had
`private.event_geo` with a row in it, and the same dump without `private` in `-s`
did not. Not tested: the bucket copy (the CLI call was checked against `--help`,
not run), a restore into a real hosted project, and the Vault and cron steps
beyond creating a secret and a job by hand.

### Monthly checklist

- Dump the three SQL files above and the five buckets.
- Count `private.event_geo` and `storage.objects` in the dump against the
  project.
- Open the newest dump in a text editor and check it is not empty.
- Keep the last three and delete older ones.
- Once a term, restore the newest into the Staging project and open the app.

Automating this is undecided: a private repository in the organisation with an
`age`-encrypted dump taken by a read-only role, or this checklist by hand each
month. It is tracked in
[#24](https://github.com/Comissio-Cultural-i-de-Festes/app/issues/24), and until
then the checklist is the policy.

## Handover

The committee changes every year. This section is what the incoming one needs:
what exists, who must own it and what to do in June. It links to the sections
that explain how each thing works.

### Accounts and services

Each account is owned by a role (the treasurer, the secretary), not by a person.
Every credential below also has a copy in the committee's shared password
manager.

| Service                            | What it is                                                                                                                                                            | Owner (role)                            | Where the credential lives                                                           | If it is lost                                                                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub organisation                | The code, CI and the daily keepalive ([step 7](#7-github--the-keepalive-urls-and-keys)). Two-factor authentication must be required of every member ([#33][i33]).     | Two or more organisation owners, always | Each person's own account, with 2FA; recovery codes in the shared manager            | If the only owner leaves, nobody can add the next one and the repository is frozen.                                                                            |
| Supabase, production and Staging   | The database, auth, storage and the Edge Function. Two projects, each with its own `<project-ref>`.                                                                   | The technology role                     | The account's login; the database passwords and both anon keys in the shared manager | Nobody can push a migration, take a backup or read the logs. Support can recover an account only if the sign-up address still receives mail.                   |
| Google Cloud                       | The OAuth client behind _Entra amb Google_ ([step 3](#3-google-cloud--the-production-oauth-client)). The consent screen must read _In production_ ([#32][i32]).       | The same role as Supabase               | The Google account that owns the project; client ID and secret in the shared manager | Nobody can sign in. If the screen says _Testing_, only accounts added by hand can sign in, with no explanation.                                                |
| Cloudflare Pages                   | Hosting and the build. Holds every `VITE_*` variable of `.env.example` (`VITE_APP_NAME`, `VITE_SUPABASE_URL`, `VITE_SITE_URL`, `VITE_VAPID_PUBLIC_KEY` and the rest). | The same role as Supabase               | The account's login; a copy of the variables list in the shared manager              | The site cannot be rebuilt. The live one keeps working until the next deploy. The values are public, but keep the list.                                        |
| VAPID keys and `REVEAL_PUSH_TOKEN` | The private key that signs the reveal notifications, and the token the cron presents to `reveal-push` ([step 9](#9-supabase--the-reveal-notification-optional)).      | The same role as Supabase               | Supabase secrets and the shared manager. The private half is nowhere else.           | Not recoverable. A new pair can be generated, but every subscription made with the old public key stops working and members have to allow notifications again. |
| WhatsApp group                     | Where the committee reaches members, and where `VITE_WHATSAPP_URL` points: "ask for an invitation there".                                                             | The president or the secretary          | The admin role inside the group; the invite link in the shared manager               | The invite link on the door screen stops working, so people who need an invitation have nowhere to ask. A new link means changing `VITE_WHATSAPP_URL`.         |

[i32]: https://github.com/Comissio-Cultural-i-de-Festes/app/issues/32
[i33]: https://github.com/Comissio-Cultural-i-de-Festes/app/issues/33

Two of these still have to be checked, in the first June:

- Google Cloud belongs to the association and not to a person. Open the project
  in the console and see whose it is, then _Google Auth Platform → Audience_ and
  check the publishing status. With only the basic sign-in scopes, _In
  production_ costs nothing and needs no verification ([#32][i32]).
- The private VAPID key and `REVEAL_PUSH_TOKEN` are in the shared manager.
  Supabase shows that a secret exists but not its value ([#32][i32]).

### The June handover

Do this when the new junta takes over, with the old one if possible, and before
the summer. In July and August nobody is watching for a paused project or a
disabled workflow.

1. Roles in the app. The outgoing owner hands over ownership from _La junta_
   (under _Configuració_), with _Traspassa la propietat_
   (`admin_transfer_owner`). It takes two steps, there is always exactly one
   owner, and the old one becomes an admin. The new owner then names the rest of
   the junta, demotes whoever left and reads the latest changes on the same
   screen. If the owner's Google account is gone before the handover, it has to
   be fixed in the database: see
   [step 8](#8-supabase--make-the-first-person-the-owner).
2. People who are leaving the association. The junta sets their status to `baixa`
   in the app instead of deleting them. They lose access, and their points and
   attendances stay in the history of the course. For their data, see item 11.
3. The new course. Set the term dates in the app, as in
   [Term dates, and moving them every year](#term-dates-and-moving-them-every-year).
   Do it in June for the dates already known and again in September for the rest.
4. The accounts above. Add the new people to the GitHub organisation (and check
   it still requires 2FA), Supabase, Google Cloud and Cloudflare, and then remove
   the old ones. Remove them from the shared manager too, or rotate what they
   could read, above all the database password and the `service_role` key.
5. The iPhone round trip. Run
   [Checking the iPhone round trip](#checking-the-iphone-round-trip) on a real
   phone.
6. The keepalive. Open Actions → _keepalive_ and check that the last run has both
   `ping (production)` and `ping (staging)` green. The four names
   (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `STAGING_SUPABASE_URL`,
   `STAGING_SUPABASE_ANON_KEY`) are in
   [step 7](#7-github--the-keepalive-urls-and-keys). Then look at the date of the
   last commit: GitHub switches scheduled workflows off after 60 days without
   one, and only emails the owner, so the new owner needs an address they read.
   If it is off, make a commit or re-enable it from the Actions tab.
7. A backup and a restore. Take the full backup in [Backups](#backups) and keep
   it outside the repository. At least once a year, restore it into Staging and
   open the app.
8. Secrets. Check the shared manager against the table above: the database
   passwords, the Google client secret, the VAPID private key and
   `REVEAL_PUSH_TOKEN` are all there and open. Rotate whatever a leaving person
   could read. Rotating `REVEAL_PUSH_TOKEN` means changing it in the Supabase
   secrets and in the Vault entry `reveal_push_token`
   ([step 9](#9-supabase--the-reveal-notification-optional)), or the function
   rejects the cron and only the logs say so.
9. Storage. In Supabase → Storage look at the five buckets listed in
   [The bucket files](#the-bucket-files). `gimcana-photos` grows fastest, one
   photo per proof. The app deletes them thirty days after a treasure hunt
   closes, so copy them before then if you want to keep them.
10. Free-plan limits. In each Supabase project's usage page, check database size,
    storage, egress and monthly active users against the current free-plan limits
    on the provider's pricing page. A project over a limit starts refusing
    requests, possibly in the middle of an event. Cloudflare Pages has a monthly
    build limit, which matters in a month with many pull requests.
11. Last year's personal data. The audit trail deletes itself after 24 months
    ([The audit trail](#the-audit-trail-and-answering-a-subject-access-request)),
    and pending notices and traveller details have their own nightly purges.
    Profiles, contacts, points and attendances stay as long as the database does.
    Decide as a committee how long that is, write it in the privacy policy, and
    if it is shorter than forever, delete the rows of the `baixa` members from
    item 2 once the period is up. Record the decision where the committee keeps
    decisions.

Don't write in this repository where the committee keeps its decisions or the
shared password manager. Put both on the first page of what one committee hands
to the next, and check in June that the new people can open them.

## Brand colours

The official red is `#db0815` (`--ds-brand-red`), used for the logo in the light
theme and for filled buttons. Text at reading size uses darker or lighter steps
of it, depending on the theme, so it stays legible. All of them are in
`src/styles/tokens.css`.

State colours never use the brand hue, so that "rejected" on the scanner can't be
mistaken for the association's red.

## Forking this for another association

1. `src/styles/tokens.css` → the two `MARCA` blocks, light and dark. If your
   colour is not red, also check the hues in the `SUPERFÍCIES` blocks.
2. `src/config/` → the logo and the mascot.
3. `public/` → the icons, `push-badge.png` and `og-image.png`.
4. `.env` → name, short name, description, theme colour.

The official red is also written out in `src/features/badges/adhesius.tsx`,
`src/features/junta/GeoMap.tsx` and `src/ui/Guarnit/mides.ts`.

## Conventions

- Conventional Commits, in Catalan: `type(scope): lowercase imperative`. Types:
  `feat` `fix` `chore` `docs` `refactor` `test` `style`. One commit per logical
  change.
- No extra markdown files. This README and the docs that are really needed.
- Every user-facing string goes through i18next from the first commit. `npm test`
  fails if a key exists in `ca.json` and is missing from `es.json` or `en.json`.
- The copy belongs to the committee, and it lives in two places:
  - `src/i18n/locales/*.json`: everything on screen.
  - `supabase/templates/*.html` plus their subjects in `supabase/config.toml`:
    the sign-in emails. They are easy to forget because nobody on the team sees
    them once sign-in works. Both carry a link and a six-digit code, and the code
    is not optional: see the note in `magic_link.html`.

  Informal Catalan for actions and empty states; plain and serious for errors,
  money, the door and anything legal.

- Interface colours live in `src/styles/tokens.css`. No state colour may use the
  brand hue; `src/design/states.test.ts` checks it.
- Fixtures are obviously synthetic: NATO alphabet handles, `@example.test`
  addresses, invented school and venue names. CI greps for real-world
  identifiers, because the association is small enough that a realistic Catalan
  name identifies someone even when it was invented.
- Run `npm run check` before opening a pull request.

## Licence

MIT, see `LICENSE`. The association's name and logo are its own and are not
covered by it.
