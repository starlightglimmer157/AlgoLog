# AlgoLog — LeetCode Progress Tracker

A React + Vite coding practice tracker focused on LeetCode and Codeforces. It includes a searchable problem log, topic map, activity calendar with problem names, dashboard, calm daily review queue, profile-handle settings, and local NeetCode 150/250 roadmaps.

## Run locally

1. Install Node.js 20 or later.
2. Open this folder in a terminal and run `npm install`.
3. Run `npm run dev` and open the local URL Vite prints.

The app works immediately in local mode. Its starter problems and any changes are saved in this browser's local storage. Data in local mode is not shared between browsers or devices.

## Enable Firebase accounts and sync

1. Create a Firebase project and register a Web app.
2. Enable **Authentication → Google** (or add your chosen provider).
3. Create a Cloud Firestore database.
4. Copy `.env.example` to `.env.local` and fill in the Firebase Web app values.
5. Publish `firestore.rules` to the Firestore database.
6. Restart Vite. Click the profile button to sign in with Google.

The app stores records at `users/{uid}/problems/{problemId}` and the supplied rules allow a signed-in user to access only their own user path. Keep the rules deployed before inviting other people. Firebase Web configuration is public client configuration; Firestore Security Rules provide the data access control.

## Deploy

For the simplest public deployment, push this folder to a Git repository, import it into Vercel, use `npm run build` as the build command and `dist` as the output directory, and add the same `VITE_FIREBASE_*` values in Vercel's project environment settings. Add the deployed domain to Firebase Authentication's authorized domains. You can also host the built `dist` folder with Firebase Hosting.

## Current scope

- The app starts with an empty log. Any starter demo rows from an earlier version are removed automatically.
- In **Settings**, enter public profile handles and use **Sync**. Codeforces uses its public `user.status` API to import accepted problems, tags, ratings, solve dates, and submission counts. Respect the API's rate limit.
- LeetCode profile sync uses an undocumented public GraphQL endpoint and imports recent accepted submissions; availability and history depth can change. If it fails, add problems manually. Imported records do not claim to know attempt counts that the endpoint does not provide.
- AlgoLog supports LeetCode and Codeforces only. Handles are locked to the signed-in Google account; changing one in **Settings** requires optional ownership verification (place a generated `ALGO-XXX` code on your public profile, then verify).
- Review dates roll through 1 day, 7 days, 14 days, and 30 days. Missed reviews quietly roll forward into the next day within the daily cap; there is no backlog or overdue alert.
- Study plans can load the bundled NeetCode 150 or NeetCode 250 roadmaps instantly, or paste a neetcode.io URL. Synced LeetCode solves are matched per topic, and the next unsolved problems can be opened directly in Practice Arena.
- Review reminders appear in the app. Browser/push/email notifications are not configured.
- Codeforces tags are imported with profile sync, including gym, mashup, and unrated accepted problems. LeetCode tags and difficulty are requested as best-effort question details; you can edit topics and tags manually if unavailable.
- “Practice again” opens the source problem. Running arbitrary code safely needs a separate sandboxed execution service; the browser app does not execute submissions.
- Authentication currently uses Google sign-in when Firebase is configured.

## Tech overview

- React renders the dashboard and feature screens.
- Vite runs the dev server and builds static production files.
- Firebase Authentication provides Google sign-in.
- Cloud Firestore stores per-user problem documents when Firebase is configured.
- CSS variables in `src/styles.css` use the requested color palette.
