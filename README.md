# Setline

A mobile-friendly journal for home strength training. Open [the tracker](https://ddaniiiiell.github.io/gymtracker/) and choose **Start workout** or **Log weight**.

On iPhone, open Setline in Safari and choose **Share → Add to Home Screen**. Enable **Open as Web App** if shown and tap **Add**. Use the bottom tabs to switch between your overview, training log, and weight history.

Choose **Presets → New preset** to name a routine and set its exercises, rep targets, loads, and set counts. Tap a preset in the library to select it. Use its pencil button to edit or duplicate it. Drag an exercise by its grip or move it with the arrow buttons. With keyboard focus on a grip, use the Up and Down keys.

Choose **Reorder exercises** inside a workout to change the order for that session. Each preset keeps its own unfinished workout, so you can switch routines and resume later.

The starter routine includes weighted push-ups, pistol squats, one-arm rows, and single-leg Romanian deadlifts. You can add or remove exercises in a session. Enter completed reps and added weight for each set. For unilateral exercises, enter reps per side. Setline counts both sides toward the lifetime total.

The weekly goal counts distinct training days toward three per week. A streak counts consecutive Monday–Sunday weeks with at least one workout. It stays active through the current week when the previous week was completed.

Presets, workout history, unfinished sessions, and weigh-ins live in browser storage. Use **Manage data** to transfer saved presets, completed workouts, and weigh-ins via a JSON backup. Unfinished sessions stay on the original device. Clearing site data removes the local journal.

## Development

Serve the repository root with `python3 -m http.server 8000` and open [localhost](http://localhost:8000). The site uses plain HTML, CSS, and JavaScript and deploys directly from the root of `main` on GitHub Pages.

Barlow Semi Condensed is distributed under the [SIL Open Font License](assets/OFL.txt).
