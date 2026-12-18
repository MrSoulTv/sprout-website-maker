# Members and forum

Every site Sprout starts has a small members' area beside it: visitor
accounts, roles, early-access codes and a forum. It runs as its own
container (`people`, plain Node with the built-in SQLite, no extra
packages) next to the site, and nginx sends `/account/` and `/forum/` to it.
The code is in `site/people/`.

## Turning it on

1. Start your site in step 5 of the setup page.
2. Save your editor sign-in in step 5. The same email and password become
   the site owner's sign-in for the members' area.
3. Under "Members and forum", pick who can make an account and whether the
   forum shows, then Save. "Open Manage" opens the team's page.

The site's header shows "Forum" and "Sign in" links once the members' area
answers. If it is stopped, the links stay hidden and the rest of the site
works as before.

## Who can make an account

- **Anyone**: open sign-up.
- **Anyone, after the team checks them**: new accounts wait on the Manage
  page until someone approves them. They can read but not post.
- **Only people with a code**: sign-up needs an early-access code.
- **Nobody for now**: no new accounts. Existing members can still sign in.

## Roles

- **Owner**: everything, including settings and the activity log. There is
  one owner, set from Sprout.
- **Admin**: members, codes, access items, forum areas and settings.
- **Moderator**: reports, hiding posts, locking and moving topics.
- **Member**: posts and their own account.

## Early-access codes (for supporters)

On Manage > Access, make an access item, for example "Patreon supporters".
On Manage > Codes, make codes for it. Each code is shown once, so copy it
then. Give a code to a supporter, for example in a Patreon message, and they
type it on their account page. Codes can have a use limit and an end date,
and can be turned off. A forum area can be set to "members with this access
item only".

Sprout does not connect to Patreon or any payment service. You send the
codes yourself.

## Forum

Areas (categories), topics and replies. Plain text with line breaks; links
turn into links only after a member has a few posts (the number is a
setting, 3 to start). Members can edit their own posts and report others'.
New accounts are rate limited: one new topic a minute and ten a day, one
reply every 15 seconds.

## Google sign-in (optional)

Make an OAuth client in your own Google Cloud project (type "Web
application") with this redirect address:

    https://YOUR-SITE/account/google/callback

Paste its client ID and secret on Manage > Settings. The secret is stored
sealed with a key from the site's `.env` and is never shown again. Google
sign-in never takes over an account that already uses the same email with a
password; that member links Google from their own account page instead.
Sprout never makes a Google client for you.

## Forgotten passwords

Sprout doesn't send email. A team member opens the member on Manage and
makes a reset link, which is shown once and works once, within a day. Send it
to the member yourself.

## What members can do with their data

The account page lets a member change their name, bio and picture, change
their password, sign out everywhere, download their data as JSON, and delete
their account (their posts stay, shown as from a deleted account).

## Safety

- Passwords are hashed with scrypt. Sessions are random tokens, stored
  hashed.
- Every form checks it came from the same site and carries a form token.
- Sign-in is limited per address and per email, and an account locks for a
  while after 8 wrong passwords.
- Join has a hidden field and a minimum fill time to stop simple bots.
- Pages send a strict Content-Security-Policy; everything members type is
  escaped.

## Testing

`test/people-test.mjs` runs about 80 checks against a running members'
area. `test/mock-oidc.mjs` is a pretend Google for the Google part. See the
top of each file for how to run them. They need Node 22.5 or newer.
