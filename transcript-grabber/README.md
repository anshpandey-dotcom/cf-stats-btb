# Transcript Grabber

A native Android app (Kotlin, Jetpack Compose, Material 3) that downloads YouTube transcripts for one video, a list of links, or a whole channel. It has no WebView, no login and no API key. Requests go straight from your phone to YouTube's public InnerTube endpoints. It's built for personal use.

## Install on your phone

1. On the phone, open this link in the browser:
   **https://github.com/anshpandey-dotcom/cf-stats-btb/releases/download/latest/transcript-grabber.apk**
   (or open the repository's **Releases** page, pick **Transcript Grabber (latest build)**, and tap `transcript-grabber.apk`).
2. When the download finishes, tap it. Android asks you to allow installs from your browser: tap **Settings**, turn on **Allow from this source**, then go back.
3. Tap **Install**. Every build is signed with the same key, so newer builds install over the old one and keep your history.
4. On Android 13 and later, allow notifications when you start your first job so you can see its progress.

## How to use it

**Single video or Short.** Paste a link (or tap the paste button) and tap **Get transcripts**. You get the title, channel, views, likes, comments, date, duration, the language used, and the transcript. From there you can **Copy**, **Download** (.txt or .md), or **Share**. Timestamps are off by default; a switch turns them on.

**Share from the YouTube app.** In YouTube, tap Share and pick **Transcript Grabber**. The link lands in the input box. Opening YouTube links with the app also works, but you may need to turn on *Open supported links* in Android's app settings.

**Several links.** Put one link per line. They run as a background job and are saved into one file.

**Channel.** Paste a channel link (`/@handle`, `/channel/UC…`, `/c/name`, `/user/name`). The options sheet lets you choose:
- Content: Shorts, Videos or Both
- Sort: Popular or Latest
- How many: 10, 20, 50, 100, **All** (pages through the whole channel), or any number you type
- Language, file format, and the delay between requests (2 s by default, plus random jitter)

**Language.**
- **Auto** (the default) uses the video's original spoken language. The app takes the manual track in that language, or the auto-generated one if there's no manual track. It never uses auto-translated or auto-dubbed tracks. The result shows which language and track type it used.
- **A fixed language**: pick one from the list, or choose *Other* and type a code such as `nl` or `pt-BR`.
- **Allow auto-translate if the language is missing** is off by default. While it's off, videos without your language are skipped and listed as failed, with the reason.

**Jobs.** Jobs run in a foreground service, so they keep going with the screen off. The notification has Pause, Resume and Stop. The progress screen shows counts, the current title, and the estimated time left. Each finished transcript is written to the file right away, so stopping or crashing never loses finished work. If YouTube blocks requests (HTTP 429 or "confirm you're not a bot"), the job waits 30 s, then 60 s, 120 s and 240 s before trying again. On a fifth block in a row it pauses itself and tells you in the notification. At the end, videos that failed for a temporary reason (blocked, network, an odd response) are retried once. Anything still failing goes into a **No transcript** section at the end of the file, with the reason.

**Files** are saved to `Downloads/TranscriptGrabber/`, named like `ChannelName_shorts_popular_top20_2026-12-04.md`. No storage permission is needed. On Android 8 and 9 they go to the app's own folder under `Android/data/com.transcriptgrabber/files/Download` instead, which you can still open and share from History.

**History** lists past jobs and lets you open, share or delete each file. **Settings** has the default format, language, delay and theme, plus clear history. **Debug log** (the bug icon on Home, or in Settings) lists every request with its endpoint, HTTP status, time and error reason. Tap copy and paste the log into a bug report.

## Known limits

- InnerTube is YouTube's private API. Client versions, response shapes and anti-bot checks change without notice, so the app can stop working until the YouTube layer is updated.
- Large jobs can get rate-limited. Use a bigger delay for big channels. Mobile data and Wi-Fi have different IPs, so switching networks can help after a block.
- Likes and comment counts come from the `next` endpoint and are best effort: sometimes exact, sometimes rounded ("20M"), sometimes missing.
- The video category and exact publish date only appear when YouTube includes them. Missing fields are left out of the file instead of being printed as empty.
- For **Both**, Popular merges the Videos and Shorts lists by view count, and Latest alternates between them, because Shorts lists don't include dates.
- Android 15 limits background `dataSync` work to about 6 hours a day. When that limit hits, the job stops cleanly and the file is finalized.

## Where to patch the YouTube layer

Everything YouTube-specific lives in `app/src/main/java/com/transcriptgrabber/data/youtube/`:

| File | What it holds |
| --- | --- |
| `YouTubeConfig.kt` | Client names and versions, user agents, base URLs, channel tab `params`, sort chip labels, transcript format. **Look here first.** |
| `InnerTubeHttp.kt` | Request body and headers, visitor data, HTTP status to error mapping, debug log entries |
| `InnerTubeRepository.kt` | The order of calls: `player`, then `timedtext` (json3 with XML fallback), then `next`; channel resolve, browse, Popular chip, continuations |
| `PlayerParser.kt` | `playabilityStatus` handling, `captionTracks`, original audio language, video metadata |
| `TimedTextParser.kt` | json3, srv3 and legacy XML transcript parsing |
| `BrowseParser.kt` | Channel tab items (`lockupViewModel`, `shortsLockupViewModel`, older renderers), chips, continuation tokens, subscriber count |
| `NextParser.kt` / `ResolveParser.kt` | Likes, comments and publish date; handle to channel ID |

The rest of the app only sees the `TranscriptSource` interface in `domain/`. Unit tests in `app/src/test` run against saved responses in `app/src/test/resources/fixtures`. The `browse_*`, `next_watch`, `resolve_handle` and `player_bot_check` files are real responses captured on 2026-12-04 (with tracking fields removed). The `*_synthetic*` files are hand-written to match the documented format, because the player endpoint refused the capture machine. When YouTube changes, save a fresh response there, fix the parser and run `./gradlew testDebugUnitTest`.

## Build it yourself

JDK 17 and the Android SDK (compileSdk 37.2):

```
cd transcript-grabber
./gradlew testDebugUnitTest assembleDebug
```

GitHub Actions (`.github/workflows/android.yml`) runs the same command on every push to `main` that touches the app, uploads the APK as the `transcript-grabber-apk` artifact, and updates the `latest` release.

## References and licenses

The YouTube layer was written for this app after reading the current sources of [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api) (MIT), [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense) and [NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor) (GPL-3.0). No code was copied from them. The ANDROID client version and user agent match what yt-dlp currently sends. The channel tab `params` strings are the same protocol values NewPipeExtractor uses; they are YouTube's identifiers, not NewPipe code.
