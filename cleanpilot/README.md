# CleanPilot

An Android app that scans your phone storage, finds junk, organizes files into folders and keeps everything reversible with a Trash bin and an undo journal. Claude (in chat) can review your file list and send suggestions that pop up in the app as swipe cards.

Everything is built in the cloud by GitHub Actions. You only need your phone.

## Status

| Phase | What | State |
|---|---|---|
| 1 | Scanner, cleanup rules, Claude suggestions, swipe cards, organize, Trash, undo | Ready to test |
| 1.1 | Version-aware cleanup, protected Minecraft files, open-before-delete preview, Review screen | Ready to test |
| 1.5 | On-device AI (tagging, OCR, faces, smart rename, live feed, background service) | Next |
| 2 | Browser agent controlled by Claude | After 1.5 works |

## Install on your phone

1. Open **Releases** in this repo on your phone and pick **CleanPilot** (tag `cleanpilot-latest`), or go straight to
   `https://github.com/anshpandey-dotcom/cf-stats-btb/releases/tag/cleanpilot-latest`.
2. Tap **CleanPilot.apk** to download it.
3. Open the download. If Android asks, allow your browser to install unknown apps.
4. If Play Protect warns about an unknown developer, choose **Install anyway**. The app is built from the code in this repo.
5. Open CleanPilot and tap **Open settings**, switch on **Allow access to manage all files**, then press back.

New builds appear on the same release page after every push. Install them over the old app; your Trash and history are kept.

## One-time Supabase switch

The app signs in anonymously, so you never type a password, but anonymous sign-ins are off in new Supabase projects.

1. Open `https://supabase.com/dashboard/project/qyjxblhfpmscpwvyljwb/auth/providers` on your phone.
2. Find **Allow anonymous sign-ins** and turn it on. Save.

Until you do this, everything offline works, but the Home screen shows an upload error and the Claude tab stays offline.

## How to use it

- **Home**: tap **Scan my storage**. CleanPilot walks Download, DCIM, Pictures, Documents, Movies, Music, Bluetooth, WhatsApp and Telegram media, and records path, name, size, date, type and a fingerprint (SHA-256 of the size plus the first, middle and last 1 MB). When the scan ends it uploads that metadata to Supabase. No file contents leave the phone. The switch on Home turns uploading off.
- **Review** (second tab): every pending suggestion grouped by reason (older versions, duplicates, leftover APKs, screen recordings, Minecraft addons to move, old screenshots, huge, empty and temp files, plus anything from Claude) with counts and the space you would get back. Nothing happens until you act. Swipe left sends to Trash, swipe right keeps (kept files stop showing up). Tap any card to open the file first.
- **Older versions**: files are grouped by base name after stripping copy markers (` (1)`, `-copy`, `_copy`, ` - Copy`) and version or state tags (`_v1.4`, `-v2`, ` v3`, `_final`, `_new`, `_old`, `_latest`). Only files with the same extension are grouped, and a group needs at least one marked name. The final version is the highest version number, then the newest date, then the largest size. It sits at the top of each stack with a **Final** badge and is never suggested for Trash. Older files are marked "Older version of X, final is X_v1.7", and exact copies (same fingerprint) are marked as copies.
- **Preview before deciding**: images open full screen with pinch and double-tap zoom, videos and audio play in a built-in player, PDFs and text files open in a viewer, and anything else has **Open with** (shared through a FileProvider, never a `file://` link). The preview has Keep, Trash, Previous and Next. Swiping left on a file you have not opened asks "Trash without opening?" first; turn that off in Settings (gear icon on Home).
- **Minecraft files are protected**: `.mcaddon`, `.mcpack`, `.mcworld` and `.mctemplate` are never trashed or deleted anywhere: no swipe left, no Trash button, no bulk action, no auto-purge. Claude suggestions that try to trash them are ignored, marked `blocked` in Supabase and listed under Settings → Blocked actions. Instead they are suggested as moves into `Minecraft Addons` in your main storage. Duplicates and old versions are kept and moved too, and name clashes get a number (`pack (1).mcaddon`), never overwritten. **Sort addons by name** puts each addon in its own subfolder. Add more protected extensions under Settings → Protected types (they are protected but not moved).
- **Claude**: suggestions written by Claude arrive live. Trash suggestions: left = Trash, right = Keep. Move and rename suggestions: right = Apply, left = Skip.
- **Organize**: Minecraft files in the chosen folders go to `Minecraft Addons` instead of `Organized`. Pick source folders and tap **Build plan**. Dry run is on by default, so you see every `old → new` move first and nothing happens until you tap **Apply plan** and confirm. Files go to `Organized/Images`, `Videos`, `Audio`, `Documents`, `APKs`, `Archives` and `Others`. DCIM and WhatsApp are off by default because moving them changes gallery and chat albums. **Undo last run** reverses the most recent run, and **History** lets you undo single files.
- **Trash**: files go to the hidden folder `.CleanPilotTrash` on your storage. Restore any item, delete single items or empty the Trash (always after a confirmation). Items older than 30 days are deleted once a day; switch that off on the Trash screen if you prefer to empty it yourself.

## Asking Claude for suggestions

After a scan and upload, ask Claude in chat something like "look at my CleanPilot files and suggest what to delete". Claude reads `files_index` through the Supabase connector and inserts rows into `suggestions`:

```sql
insert into public.suggestions (user_id, file_id, action, target_folder, new_name, reason)
select user_id, id, 'trash', null, null, 'Blurry duplicate of IMG_2041.jpg'
from public.files_index
where path = '/storage/emulated/0/DCIM/Camera/IMG_2041 (1).jpg';
```

Rows written this way get `source = 'claude'` automatically. The app also writes its own suggestions with `source = 'app'`, plus `kind` (`VERSION`, `DUPLICATE`, `LEFTOVER_APK`, `SCREEN_RECORDING`, `ADDON_MOVE`, ...), `group_key`, `related_path` and `size_bytes`, so Claude can read them too.

`action` is one of `trash`, `move` (with `target_folder`, relative to internal storage, for example `Organized/Receipts`), `rename` (with `new_name`; the extension is kept if you leave it out) or `keep`. The app updates `status` to `applied`, `rejected`, `failed` or `blocked` (a trash suggestion for a protected file).

## Backend

- Supabase project `cleanpilot` (`qyjxblhfpmscpwvyljwb`, region ap-south-1).
- Tables: `files_index` and `suggestions`, both with row level security so each anonymous user only sees their own rows. `suggestions` is in the realtime publication.
- The app only contains the public anon key. There is no service key anywhere in the app or the repo.
- SQL lives in `supabase/migrations`.

## Build details

- Kotlin, Jetpack Compose, Material 3, minSdk 26, targetSdk 34 (compileSdk 35).
- Workflow: `.github/workflows/cleanpilot-apk.yml` builds on every push that touches `cleanpilot/`, uploads the APK as an artifact and updates the `cleanpilot-latest` release.
- Signing: if the repository secrets `CLEANPILOT_KEYSTORE_B64`, `CLEANPILOT_KEYSTORE_PASSWORD`, `CLEANPILOT_KEY_ALIAS` and `CLEANPILOT_KEY_PASSWORD` exist they are used. Otherwise the workflow generates a key once and keeps it in the Actions cache, so updates still install over each other. GitHub drops caches that are unused for 7 days; if that happens the next build has a new key and you have to uninstall once before installing it. Adding the secrets removes that risk.

## Project layout

```
cleanpilot/
  app/src/main/java/com/cleanpilot/
    core/          categories, storage paths, file moves, settings, permissions
    data/db/       Room database: file index, trash, undo journal
    data/remote/   Supabase client, metadata upload, realtime suggestions
    scan/          storage walker and fingerprinting
    cleanup/       offline cleanup rules and version grouping
    suggest/       local suggestion store, keep/trash/move actions
    preview/       preview session and Open with
    organize/      planner, executor, undo journal
    trash/         trash bin and daily purge worker
    ui/            Compose screens
  supabase/migrations/
```

## Libraries and licenses

All dependencies use permissive licenses.

| Library | License |
|---|---|
| AndroidX Core, Activity, Lifecycle, Navigation, Room, WorkManager | Apache 2.0 |
| Jetpack Compose (UI, Material 3, Material Icons, Animation) | Apache 2.0 |
| Kotlin standard library, kotlinx.coroutines, kotlinx.serialization | Apache 2.0 |
| Coil (image and video thumbnails) | Apache 2.0 |
| AndroidX Media3 ExoPlayer and UI (video and audio preview) | Apache 2.0 |
| supabase-kt (Auth, Postgrest, Realtime) | MIT |
| Ktor client and OkHttp | Apache 2.0 |
| multiplatform-settings, kotlinx-datetime (pulled in by supabase-kt) | Apache 2.0 |

## Languages

All text lives in `app/src/main/res/values/strings.xml`. Hindi can be added later as `values-hi/strings.xml` without code changes.
