# Setline

A mobile-friendly journal for home strength training. Open [the tracker](https://ddaniiiiell.github.io/gymtracker/) and choose **Start workout** or **Log weight**.

On iPhone, open Setline in Safari and choose **Share → Add to Home Screen**. Enable **Open as Web App** if shown and tap **Add**. Use the bottom tabs to switch between your overview, training log, and weight history.

Choose **Presets → New preset** to name a routine and set its exercises, rep targets, loads, and set counts. Tap a preset in the library to select it. Use its pencil button to edit or duplicate it. Drag an exercise by its grip or move it with the arrow buttons. With keyboard focus on a grip, use the Up and Down keys.

Choose **Reorder exercises** inside a workout to change the order for that session. Each preset keeps its own unfinished workout, so you can switch routines and resume later.

Workout days start at 3:00 a.m. local time. Saving at 2:00 a.m. Saturday logs the workout for Friday. You can also choose a date in the workout form.

The starter routine includes weighted push-ups, pistol squats, one-arm rows, and single-leg Romanian deadlifts. You can add or remove exercises in a session. Enter completed reps and added weight for each set. For unilateral exercises, enter reps per side. Setline counts both sides toward the lifetime total.

The weekly goal counts distinct training days toward three per week. A streak counts consecutive Monday–Sunday weeks with at least one workout. It stays active through the current week when the previous week was completed.

## Private sync between your phone and Mac

1. Create a dedicated [Supabase project](https://supabase.com/dashboard). Enable the Data API with the `public` schema exposed.
2. Under **Authentication**, enable email/password sign-in. Turn off **Allow new users to sign up** and **Allow anonymous sign-ins**. In **Users → Add user → Create new user**, enter your own email and a password and select **Auto Confirm User**. Use these credentials for the tracker on both devices. [Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration)
3. In **SQL Editor → New query**, paste all of [supabase/setup.sql](supabase/setup.sql) and click **Run**. This creates the sync function and enables owner-only row-level security for reads and writes. You can rerun this script on the same project.
4. Open the project's **Connect** dialog and copy its **Project URL** and **publishable key** into [sync-config.js](sync-config.js). The browser uses the key beginning with `sb_publishable_`. Keep your password, database credentials and secret keys out of the repo. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
5. Commit the tracker changes, including your configured `sync-config.js`, and push them to `main`. GitHub Pages serves the repository root. When deployment finishes, open [Setline](https://ddaniiiiell.github.io/gymtracker/) on both devices and sign in. On an iPhone using the home-screen app, sign in from that icon.
6. To check sync, start a workout on your phone, enter reps in one set, and close the workout editor. Once the footer says **Synced**, open the tracker on your Mac and choose **Resume workout**. The set should already be filled in. **Manage data → Sync now** checks immediately on either device.

The app syncs completed workouts, unfinished workout sessions, presets, the selected preset, and weigh-ins. Changes save in the signed-in browser immediately and upload when connected. The tracker checks for updates on return to the app and every 30 seconds while visible. You can continue logging in an open tracker during a connection loss. On a new device, the first sign-in and download need a connection.

If both devices edit the same entry before exchanging changes, **Manage data** lets you compare versions and choose which to keep. Signing out removes the account's cached journal from that browser. If changes are pending, the app asks before discarding them.

With both config values empty, Setline uses its original browser-only journal. A configured account starts with its own journal. Empty trackers need no migration. To bring over older local records, export them via **Manage data** before enabling sync and import them after signing in. JSON backups include presets, completed workouts, and weigh-ins.

## Development

Serve the repository root with `python3 -m http.server 8000` and open [localhost](http://localhost:8000). The site uses plain HTML, CSS, and JavaScript and deploys directly from the root of `main` on GitHub Pages.

Barlow Semi Condensed is distributed under the [SIL Open Font License](assets/OFL.txt).
