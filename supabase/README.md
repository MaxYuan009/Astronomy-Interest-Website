# Setting up the Star Forum on Supabase

Without this setup the Star Forum runs in **demo mode**: everything works, but only inside one browser.
Follow these steps (about 20 minutes) to make it a real, shared forum. An adult should own the Supabase account.

## 1. Create the project

1. Sign up at <https://supabase.com> (the free plan is enough for a school or club) and create a new project.
   Choose a region near your users and save the database password somewhere safe.
2. In **Authentication → Providers → Email**, keep email sign-ups **on**, with **Confirm email** turned on.
   Only teachers and parents sign up this way. Students never use email.
3. In **Authentication → URL Configuration**, set the **Site URL** to your website (e.g. `https://yourname.github.io/Astronomy-Interest-Website/`).

## 2. Create the database tables and security rules

Either paste the contents of each file in `supabase/migrations/` into **SQL Editor → New query** and run them in order
(oldest first), or use the Supabase CLI from the repository root:

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

## 3. Deploy the server functions

These run the safety checks on the server and create student accounts. From the repository root:

```bash
npx supabase functions deploy join-class student-login submit-creation manage-student
npx supabase secrets set ALLOWED_ORIGIN=https://yourname.github.io
```

`ALLOWED_ORIGIN` limits which website may call the functions. Use the origin only (no path).
All four are deployed with Supabase's built-in JWT check turned off (see `config.toml`), because that check doesn't
support the new JWT signing keys. `join-class` and `student-login` are called before a child has an account and
rate-limit themselves; `submit-creation` and `manage-student` verify the caller's session themselves.

**Teacher sign-up emails:** Supabase's built-in email service only sends a few emails per hour and is meant for testing.
Before many teachers sign up, add your own email provider under **Authentication → Emails → SMTP Settings**.

## 4. Connect the website

In the Supabase dashboard, open **Project Settings → API** and copy the **Project URL** and the **anon / publishable** key
into `js/forum/config.js`:

```js
export const FORUM_CONFIG = {
  supabaseUrl: "https://abcdefgh.supabase.co",
  supabaseAnonKey: "eyJ… or sb_publishable_…",
};
```

The anon key is meant to be public. The database's row-level security decides what anyone can read or change.
**Never** put the `service_role` key in the website.

## 5. Make yourself the site admin

1. Open `teacher.html` on your site and create a teacher account. Confirm your email.
2. In **SQL Editor**, run (with your email address):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

As admin you approve new teacher accounts and decide what appears in the public gallery.
Admins can also create classes and review everything.

## How the safety system fits together

| Layer | Where | What it does |
|---|---|---|
| No personal data | `join-class` | Students get a generated star name and secret words; no email, name or age is collected |
| Text checks | `js/safety/text-filter.js` (browser and server) | Blocks profanity/slurs (with leetspeak, spacing and look-alike tricks), emails, links, phone numbers, addresses, social/game accounts, contact requests; flags unkind words and possible self-harm for the teacher |
| Shape checks | `js/safety/shape-check.js` (browser and server) | Blocks hooked-cross shapes; flags drawings that resemble rude or hateful shapes or spell letters |
| Format checks | `js/safety/validate.js` | Only known fields and in-range values can be stored |
| Adult approval | database functions | Every creation starts as `pending`; teachers approve for the class, the admin approves for the public gallery |
| Reports | `report_creation()` | Three reports hide a creation until an adult re-reviews it |
| Row-level security | migration | Students only see their own and approved class work; review notes and flags are visible only to adults |

The server copies of the shared checks live in `supabase/functions/_shared`. After editing anything in `js/safety/`,
`js/forum/words.js` or `js/vendor/obscenity.mjs`, run `npm run sync:functions` and redeploy the functions.
`npm test` fails if the copies are out of date.

## Testing

```bash
npm install
npm test                       # safety filters, database rules (PGlite) and shared-code sync
deno test --config supabase/functions/deno.json --allow-env --no-check supabase/functions/tests/   # Edge Function logic
```

## Before inviting children

- Have the privacy notice on `safety.html` reviewed by your school or someone qualified in child-privacy law
  (e.g. COPPA in the US, UK GDPR and the Age Appropriate Design Code, EU GDPR), and add the operator's contact details.
- Decide who checks the review queue and how often, and agree what teachers do when a post is flagged **urgent**
  (follow the school's safeguarding procedure).
- The free Supabase plan pauses projects after a week without activity. Upgrade, or visit the dashboard regularly, during term.
