# AlgoLog — LeetCode Progress Tracker

A React + Vite coding practice tracker. It includes a searchable problem log, topic map, activity calendar with problem names, dashboard, spaced review queue, profile-handle settings, and custom platforms.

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
- Add platforms such as NeetCode, CodeChef, AtCoder, or your own labels in **Settings → Platforms**. Those platforms can be selected when adding problems; profile sync is currently implemented only for LeetCode and Codeforces.
- Review dates are calculated at 1, 7, 14, and 30 days. Marking a due item reviewed schedules the next review one month later.
- Review reminders appear in the app. Browser/push/email notifications are not configured.
- Codeforces tags are imported with profile sync. LeetCode tags and difficulty are requested as best-effort question details; you can edit topics and tags manually if unavailable. Other platform tags are entered manually.
- “Practice again” opens the source problem. Running arbitrary code safely needs a separate sandboxed execution service; the browser app does not execute submissions.
- Authentication currently uses Google sign-in when Firebase is configured.

## Tech overview

- React renders the dashboard and feature screens.
- Vite runs the dev server and builds static production files.
- Firebase Authentication provides Google sign-in.
- Cloud Firestore stores per-user problem documents when Firebase is configured.
- CSS variables in `src/styles.css` use the requested color palette.
