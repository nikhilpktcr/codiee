# DSA Playground: Design

Status: approved 2026-12-10. Changed 2026-12-11 at the user's request: anyone can sign in, so `config/access` is no longer used, and small screens are supported.

## Intent

A personal, browser-based playground for learning data structures and algorithms. Write JS, TS or Python, run it, see the output, and come back later to exactly where you stopped.

Items marked **(proposed)** were not specified in the request. They are open to correction.

## Goals

- Run JS/TS and Python and see the output.
- Organise files in nested folders, stored in Firebase.
- Save manually and automatically.
- Resume at the last file and cursor position, on any device.
- Sign in with Google through Firebase.
- Deploy on Vercel.

## Non-goals for this version (proposed)

- Built-in problems, test cases, or progress tracking
- Files importing other files, npm packages, or pip packages
- Interactive keyboard input (`input()` in Python); test values go in the code
- Phone layout, sharing, and version history

## Anti-goals (proposed)

- Losing code the user has typed
- A runaway loop freezing the page
- Incurring cost beyond the free tiers

## Approaches

1. **Browser-only Vite + React + TypeScript app. Chosen.** Static hosting, code runs in the browser. Fewest parts and free. Adding server features later means adding a Vercel function.
2. **Next.js app.** Server routes available from the start, but nothing in this version uses them.
3. **Run code on a server.** Real Node and Python with packages, at the price of network delay, possible cost, and abuse protection.

The user chose 1: "browser version is enough".

## Screen (proposed)

```
+----------------+-------------------------------+--------------------+
| codiee         | two-sum.py  Saved   [Run][Stop] | Output     [Clear] |
| [+File][+Dir]  |                               |                    |
| v Arrays       | 1  def two_sum(nums, target): | [0, 1]             |
|   v Two Ptr    | 2      seen = {}              |                    |
|     two-sum.py | 3      ...                    | Finished in 12 ms  |
| > Graphs       |                               |                    |
+----------------+-------------------------------+--------------------+
```

- Editor: Monaco.
- Dark theme, desktop layout.
- Shortcuts: `Ctrl+Enter` runs, `Ctrl+S` saves now. Use `Cmd` on macOS.

## Files and folders

- Folders nest to any depth.
- Create, rename, move, and delete both files and folders. Move uses a "Move to..." menu.
- The extension sets the language: `.js`, `.ts`, or `.py`.
- Names are unique within a folder.
- Deleting asks for confirmation. Deleting a folder deletes everything inside it.
- A folder cannot be moved into itself or its descendants.

## Data model (Firestore)

| Path | Fields |
|------|--------|
| `users/{uid}/nodes/{nodeId}` | `type` (`folder` or `file`), `name`, `parentId` (null at root), `createdAt`, `updatedAt` |
| `users/{uid}/contents/{fileId}` | `code`, `updatedAt` |
| `users/{uid}/state/workspace` | `openFileId`, `expandedFolderIds`, `cursors` (file ID to line, column, scroll position) |
| `config/access` | `uids`: accounts allowed to use the app |

Code is stored apart from the tree so that loading the sidebar does not download every file.

## Saving

- Autosave one second after typing stops.
- Save immediately on `Ctrl+S`, on switching files, and when the tab is hidden.
- Status shows Saving, Saved, Offline, or Error.
- Firestore's persistent local cache is on. Offline edits are queued on the device and sync on reconnect.
- If the same file is edited on two devices, the last write wins. A remote change never replaces unsaved local typing.

## Resume

On sign-in, restore the open file, cursor, scroll position, and expanded folders. State writes are debounced. If the saved file no longer exists, show an empty editor.

## Running code

| | JS/TS | Python |
|---|---|---|
| Where | New Web Worker for each run | Pyodide in a Web Worker, kept warm |
| Preparation | Sucrase removes TS types | Downloaded on first Python run (roughly 10 MB), then cached |
| Isolation between runs | New worker | New globals for each run |

- Output streams as it is printed. Arrays, objects, Maps, and Sets print readably.
- Errors show the message and line number.
- Runs stop on the Stop button or after 10 seconds. Pyodide loading time does not count.
- Stopping terminates the worker. After stopping Python, Pyodide reloads from cache.
- Output is batched and capped at 5,000 lines inside the worker, so printing in an endless loop cannot freeze the page.
- TypeScript type errors appear in the editor but do not block running.
- A JS run ends when top-level code, including top-level `await`, completes. Later timer output still appears until the next run or the time limit.
- Each runner implements one shared interface, so adding a language means adding a runner.

## Security

- Firestore rules allow a user to access only `users/{their uid}`, and only if their UID is in `config/access`. Clients cannot write that document.
- The list is edited in the Firebase console, keeping personal identifiers out of the repo.
- Firebase web config goes in `VITE_FIREBASE_*` environment variables. These values are public by design; the rules provide the protection.
- User code runs in Web Workers inside an iframe loading `/runner.html` with `sandbox="allow-scripts"`. Never add `allow-same-origin`: without it, the code cannot read the app's login, storage, or page.
- Only code and Pyodide files go into the iframe. Tokens and Firebase objects never do.
- The app accepts messages only when `event.source` is that iframe's window, validates their shape, and renders output as plain text.
- `runner.html` has a Content Security Policy that blocks network access except for Pyodide files.
- The sandbox may not keep a persistent cache, so the app page downloads Pyodide (cached) and passes it in.
- **Remaining risk:** pasted code can waste CPU until the 10-second limit.

## Code structure

| Unit | Responsibility |
|------|----------------|
| `auth` | Sign-in state and Google popup |
| `storage` | All Firestore reads and writes |
| `tree` | Pure folder logic: build, move checks, name checks, descendants |
| `autosave` | Debounce, flush, save status |
| `runners` | Runner interface, JS/TS worker, Python worker |
| `ui` | Sidebar, editor, output, layout |

## Testing

- Vitest for `tree`, `autosave`, TS stripping, output formatting and cap, and runner timeout and stop.
- Manual browser check: sign in, create nested folders, run all three file types, stop an endless loop, reload to resume, and edit offline then reconnect.

## Setup the user must do

1. Create a Firebase project; enable Google sign-in and Firestore.
2. Copy the web config into `.env.local` and the Vercel environment variables.
3. Deploy the Firestore rules.
4. Sign in once, then add the resulting UID to `config/access`.
5. Import the repo into Vercel and add the Vercel domain to Firebase's authorised domains.

## Left to the builder

Component breakdown, styling, icons, library versions, and the state management method.
