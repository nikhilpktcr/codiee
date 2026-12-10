# codiee

A private playground for practising data structures and algorithms in JavaScript, TypeScript and Python. Code runs in your browser and autosaves to Firebase.

## Run it locally

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

The app shows "Firebase is not configured" until you finish the setup below.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npx playwright install chromium`, then `npm run test:e2e` | Browser tests |
| `npm run typecheck` | Type check |
| `npm run build` | Production build, in `dist` |

## Set up Firebase

1. **Create the project.** In the [Firebase console](https://console.firebase.google.com), create a project. The free Spark plan is enough.
2. **Turn on Google sign-in.** Go to Authentication > Sign-in method > Google > Enable.
3. **Create the database.** Go to Firestore Database > Create database. Choose a nearby location and production mode.
4. **Get the web config.** Go to Project settings > Your apps > Web (`</>`) and register an app. Copy `.env.example` to `.env.local` and fill in the four values. They are not secret; the database rules protect your data.
5. **Deploy the rules.** Your project ID is in Project settings.

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
   ```

6. **Give yourself access.** Restart `npm run dev` and sign in. The app shows your user ID. In Firestore Database, start a collection named `config` with a document ID of `access`. Add a field `uids` of type array, with your user ID as a string inside it. Reload the app.

## Deploy to Vercel

1. Push this repository to GitHub, then import it at [vercel.com/new](https://vercel.com/new).
2. Add the four `VITE_FIREBASE_*` values under Environment Variables, then deploy.
3. In Firebase, go to Authentication > Settings > Authorized domains and add your Vercel domain.

## Safety

Code runs in a sandboxed iframe with no network access, so it cannot reach your login or files. Never add `allow-same-origin` to that iframe. Runs stop after 10 seconds.
