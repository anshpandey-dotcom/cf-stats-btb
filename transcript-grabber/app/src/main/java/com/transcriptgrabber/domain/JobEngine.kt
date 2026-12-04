package com.transcriptgrabber.domain

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import java.time.LocalDateTime
import kotlin.math.min
import kotlin.random.Random

class JobStoppedException : CancellationException("Stopped by user")

class JobEngine(
    private val source: TranscriptSource,
    private val outputs: JobOutputFactory,
    private val history: JobHistory,
    private val log: DebugLog,
    private val clock: () -> Long = System::currentTimeMillis,
    private val sleep: suspend (Long) -> Unit = { delay(it) },
    private val random: Random = Random.Default
) {
    private val state = MutableStateFlow(JobProgress())
    val progress: StateFlow<JobProgress> = state.asStateFlow()

    private val paused = MutableStateFlow(false)
    @Volatile
    private var stopRequested = false
    private var consecutiveBlocks = 0
    private val durations = ArrayDeque<Long>()

    fun pause() {
        paused.value = true
        state.update { if (it.phase.isActive) it.copy(phase = JobPhase.PAUSED, message = "Paused") else it }
    }

    fun resume() {
        consecutiveBlocks = 0
        paused.value = false
        state.update { if (it.phase.isActive) it.copy(phase = JobPhase.RUNNING, message = null) else it }
    }

    fun stop() {
        stopRequested = true
        paused.value = false
    }

    suspend fun run(request: JobRequest) {
        stopRequested = false
        paused.value = false
        consecutiveBlocks = 0
        durations.clear()
        state.value = JobProgress(phase = JobPhase.STARTING, sourceCount = request.sources.size)
        var finalPhase = JobPhase.FINISHED
        try {
            request.sources.forEachIndexed { index, jobSource ->
                checkStop()
                state.update { it.copy(sourceIndex = index, done = 0, failed = 0, total = null, etaSeconds = null) }
                when (jobSource) {
                    is JobSource.Channel -> runChannel(jobSource.target, request.options)
                    is JobSource.Videos -> runVideos(jobSource.videos, request.options)
                }
            }
        } catch (stopped: JobStoppedException) {
            finalPhase = JobPhase.STOPPED
        } catch (error: CancellationException) {
            finalPhase = JobPhase.STOPPED
            throw error
        } catch (error: Exception) {
            finalPhase = JobPhase.FAILED
            log.note("Job failed: ${error.message}")
            state.update { it.copy(message = error.message ?: "Job failed") }
        } finally {
            state.update {
                it.copy(phase = finalPhase, currentTitle = null, etaSeconds = null, cooldownUntil = null)
            }
        }
    }

    private suspend fun runChannel(target: LinkTarget.Channel, options: ChannelJobOptions) {
        state.update { it.copy(phase = JobPhase.LISTING, sourceTitle = target.url, message = "Opening channel") }
        val info = guarded { source.resolveChannel(target.ref, target.url) }
        state.update { it.copy(sourceTitle = info.name, total = options.count) }
        val header = FileHeader(
            title = info.name,
            channelUrl = info.url,
            subscribers = info.subscribers,
            contentType = options.contentType.label,
            sort = options.sort.label,
            requested = options.count?.toString() ?: "All",
            language = options.language.label + if (options.language.allowAutoTranslate) ", auto-translate allowed" else ""
        )
        val feed = feedFor(info.id, options)
        val session = Session(info.name, header, options, outputs.create(FileNames.forChannel(info.name, options), options.format.mimeType))
        session.begin("${options.contentType.label}, ${options.sort.label}, ${options.count ?: "All"}")
        var position = 0
        var completed = false
        try {
            while (options.count == null || position < options.count) {
                checkStop()
                if (feed.needsPage) {
                    state.update { it.copy(phase = phaseAfterPause(JobPhase.LISTING), message = "Loading video list") }
                }
                val next = try {
                    feed.next()
                } catch (error: TranscriptException) {
                    log.note("Listing stopped: ${error.message}")
                    state.update { it.copy(message = "Could not load more videos: ${error.message}") }
                    null
                } ?: break
                position++
                if (options.count == null && feed.exhausted) {
                    state.update { it.copy(total = position + feed.buffered) }
                }
                process(session, position, next.id, next.title, next.isShort, options)
            }
            if (options.count != null && position < options.count) {
                state.update { it.copy(total = position) }
            }
            completed = true
        } finally {
            session.finish(retry = completed)
        }
    }

    private suspend fun runVideos(videos: List<LinkTarget.Video>, options: ChannelJobOptions) {
        val title = if (videos.size == 1) "1 video" else "${videos.size} videos"
        state.update { it.copy(sourceTitle = title, total = videos.size) }
        val header = FileHeader(
            title = "YouTube transcripts ($title)",
            language = options.language.label,
            requested = videos.size.toString()
        )
        val session = Session(title, header, options, outputs.create(FileNames.forBatch(videos.size, options.format), options.format.mimeType))
        session.begin("Links: ${videos.size}")
        var completed = false
        try {
            videos.forEachIndexed { index, video ->
                checkStop()
                process(session, index + 1, video.id, video.id, video.kind == VideoKind.SHORT, options)
            }
            completed = true
        } finally {
            session.finish(retry = completed)
        }
    }

    private suspend fun process(
        session: Session,
        position: Int,
        videoId: String,
        title: String,
        isShort: Boolean,
        options: ChannelJobOptions
    ) {
        awaitRunning()
        state.update { it.copy(phase = JobPhase.RUNNING, currentTitle = title, message = null) }
        val started = clock()
        val outcome = fetch(videoId, isShort, options)
        recordDuration(clock() - started)
        when (outcome) {
            is Outcome.Success -> session.saved(position, outcome.transcript)
            is Outcome.Failure -> session.failed(FailedVideo(position, videoId, title, outcome.message, isShort), outcome.retryable)
        }
        updateEta()
        pace(options.delaySeconds)
    }

    private sealed interface Outcome {
        data class Success(val transcript: Transcript) : Outcome
        data class Failure(val message: String, val retryable: Boolean) : Outcome
    }

    private suspend fun fetch(videoId: String, isShort: Boolean, options: ChannelJobOptions): Outcome =
        try {
            Outcome.Success(guarded { source.fetchTranscript(videoId, options.language, isShort) })
        } catch (error: TranscriptException) {
            Outcome.Failure("${error.reason.label}: ${error.message}", error.reason.retryable)
        }

    private suspend fun <T> guarded(block: suspend () -> T): T {
        while (true) {
            checkStop()
            try {
                val result = block()
                consecutiveBlocks = 0
                return result
            } catch (error: TranscriptException) {
                if (error.reason != FailureReason.BLOCKED) throw error
                consecutiveBlocks++
                if (consecutiveBlocks > MAX_BLOCK_STREAK) {
                    log.note("Blocked $consecutiveBlocks times in a row, pausing job")
                    paused.value = true
                    state.update {
                        it.copy(
                            phase = JobPhase.BLOCKED,
                            cooldownUntil = null,
                            message = "YouTube keeps blocking requests. Resume later, or switch network."
                        )
                    }
                    awaitRunning()
                    consecutiveBlocks = 0
                    continue
                }
                val wait = backoffMillis(consecutiveBlocks)
                log.note("Blocked (${error.message}), waiting ${wait / 1000}s")
                state.update {
                    it.copy(
                        phase = JobPhase.COOLING_DOWN,
                        cooldownUntil = clock() + wait,
                        message = "Blocked by YouTube, waiting ${wait / 1000}s before retrying"
                    )
                }
                interruptibleSleep(wait)
                state.update { it.copy(phase = JobPhase.RUNNING, cooldownUntil = null, message = null) }
            }
        }
    }

    fun backoffMillis(streak: Int): Long {
        val base = BASE_BACKOFF_MS shl (streak - 1).coerceIn(0, 10)
        val capped = min(base, MAX_BACKOFF_MS)
        return capped + random.nextLong(0, 5_000)
    }

    private suspend fun pace(delaySeconds: Float) {
        val base = (delaySeconds * 1000).toLong().coerceAtLeast(0)
        if (base == 0L) return
        val jitter = (base * (0.75 + random.nextDouble() * 0.75)).toLong()
        interruptibleSleep(jitter)
    }

    private suspend fun interruptibleSleep(millis: Long) {
        var remaining = millis
        while (remaining > 0) {
            checkStop()
            val step = min(remaining, 500L)
            sleep(step)
            remaining -= step
        }
    }

    private suspend fun awaitRunning() {
        checkStop()
        if (paused.value) {
            state.update {
                if (it.phase == JobPhase.BLOCKED) it else it.copy(phase = JobPhase.PAUSED, message = "Paused")
            }
            paused.first { !it || stopRequested }
            checkStop()
        }
    }

    private fun phaseAfterPause(phase: JobPhase) = if (paused.value) JobPhase.PAUSED else phase

    private fun checkStop() {
        if (stopRequested) throw JobStoppedException()
    }

    private fun recordDuration(millis: Long) {
        durations.addLast(millis)
        if (durations.size > 20) durations.removeFirst()
    }

    private fun updateEta() {
        state.update { current ->
            val total = current.total ?: return@update current.copy(etaSeconds = null)
            val average = if (durations.isEmpty()) return@update current else durations.average()
            val remaining = (total - current.processed).coerceAtLeast(0)
            current.copy(etaSeconds = ((average * remaining) / 1000).toLong())
        }
    }

    private fun feedFor(channelId: String, options: ChannelJobOptions): VideoFeed {
        val single = { shorts: Boolean -> PagedFeed(source, channelId, shorts, options.sort) { pace(options.delaySeconds / 2) } }
        return when (options.contentType) {
            ContentType.SHORTS -> single(true)
            ContentType.VIDEOS -> single(false)
            ContentType.BOTH -> MergedFeed(single(false), single(true), options.sort)
        }
    }

    private interface VideoFeed {
        val needsPage: Boolean
        val exhausted: Boolean
        val buffered: Int
        suspend fun next(): ListedVideo?
        suspend fun peek(): ListedVideo?
    }

    private inner class PagedFeed(
        private val source: TranscriptSource,
        private val channelId: String,
        private val shorts: Boolean,
        private val sort: SortOrder,
        private val between: suspend () -> Unit
    ) : VideoFeed {
        private val buffer = ArrayDeque<ListedVideo>()
        private val seen = HashSet<String>()
        private var token: String? = null
        private var started = false
        override var exhausted = false
            private set

        override val needsPage: Boolean get() = buffer.isEmpty() && !exhausted
        override val buffered: Int get() = buffer.size

        override suspend fun peek(): ListedVideo? {
            while (buffer.isEmpty() && !exhausted) load()
            return buffer.firstOrNull()
        }

        override suspend fun next(): ListedVideo? {
            peek()
            return buffer.removeFirstOrNull()
        }

        private suspend fun load() {
            if (started) between()
            val page = guarded { source.listVideos(channelId, shorts, sort, token) }
            started = true
            val fresh = page.videos.filter { seen.add(it.id) }
            buffer.addAll(fresh)
            token = if (fresh.isEmpty()) null else page.continuation
            if (token == null) exhausted = true
        }
    }

    private class MergedFeed(
        private val videos: VideoFeed,
        private val shorts: VideoFeed,
        private val sort: SortOrder
    ) : VideoFeed {
        private var takeShortNext = false

        override val needsPage: Boolean get() = videos.needsPage || shorts.needsPage
        override val exhausted: Boolean get() = videos.exhausted && shorts.exhausted
        override val buffered: Int get() = videos.buffered + shorts.buffered

        override suspend fun peek(): ListedVideo? = pick(remove = false)

        override suspend fun next(): ListedVideo? = pick(remove = true)

        private suspend fun pick(remove: Boolean): ListedVideo? {
            val a = videos.peek()
            val b = shorts.peek()
            val useShort = when {
                a == null -> true
                b == null -> false
                sort == SortOrder.POPULAR -> ViewCounts.approximate(b.viewCountText) > ViewCounts.approximate(a.viewCountText)
                else -> takeShortNext
            }
            val chosen = if (useShort) b else a
            if (remove && chosen != null) {
                if (useShort) shorts.next() else videos.next()
                takeShortNext = !useShort
            }
            return chosen
        }
    }

    private inner class Session(
        private val title: String,
        private val header: FileHeader,
        private val options: ChannelJobOptions,
        private val output: JobOutput
    ) {
        private val entries = sortedMapOf<Int, String>()
        private val failures = linkedMapOf<Int, FailedVideo>()
        private val retryQueue = mutableListOf<FailedVideo>()
        private var historyId = 0L
        private var appendWorks = true

        suspend fun begin(summary: String) {
            write(TranscriptFormatter.header(header, options.format), append = false)
            historyId = history.started(title, summary, output)
            state.update {
                it.copy(files = it.files + SavedFile(output.name, output.uri, output.mimeType))
            }
        }

        suspend fun saved(position: Int, transcript: Transcript) {
            val text = TranscriptFormatter.entry(position, transcript, options.format)
            entries[position] = text
            failures.remove(position)
            write(text, append = true)
            state.update {
                it.copy(
                    done = it.done + 1,
                    results = it.results + JobResultItem(position, title, transcript = transcript)
                )
            }
            history.updated(historyId, entries.size, failures.size, "running")
        }

        suspend fun failed(failure: FailedVideo, retryable: Boolean) {
            failures[failure.position] = failure
            if (retryable) retryQueue += failure
            log.note("#${failure.position} ${failure.id} failed: ${failure.reason}")
            state.update {
                it.copy(
                    failed = it.failed + 1,
                    results = it.results + JobResultItem(failure.position, title, failure = failure)
                )
            }
            history.updated(historyId, entries.size, failures.size, "running")
        }

        suspend fun finish(retry: Boolean) {
            try {
                if (retry && retryQueue.isNotEmpty()) retryFailed()
            } finally {
                val summaryHeader = header.copy(savedCount = entries.size, generatedAt = LocalDateTime.now())
                val full = buildString {
                    append(TranscriptFormatter.header(summaryHeader, options.format))
                    entries.values.forEach(::append)
                    append(TranscriptFormatter.failures(failures.values.toList(), options.format))
                }
                runCatching { output.rewrite(full) }.onFailure { log.note("Final rewrite failed: ${it.message}") }
                history.updated(historyId, entries.size, failures.size, if (stopRequested) "stopped" else "done")
            }
        }

        private suspend fun retryFailed() {
            val queue = retryQueue.toList()
            retryQueue.clear()
            state.update { it.copy(phase = JobPhase.RETRYING, message = "Retrying ${queue.size} failed videos") }
            for (failure in queue) {
                checkStop()
                awaitRunning()
                state.update { it.copy(phase = JobPhase.RETRYING, currentTitle = failure.title) }
                when (val outcome = fetch(failure.id, failure.isShort, options)) {
                    is Outcome.Success -> {
                        state.update { current ->
                            current.copy(
                                failed = (current.failed - 1).coerceAtLeast(0),
                                results = current.results.filterNot { it.position == failure.position && it.sourceTitle == title && it.failure != null }
                            )
                        }
                        saved(failure.position, outcome.transcript)
                    }
                    is Outcome.Failure -> failures[failure.position] = failure.copy(reason = outcome.message)
                }
                pace(options.delaySeconds)
            }
        }

        private suspend fun write(text: String, append: Boolean) {
            if (append && appendWorks) {
                val ok = runCatching { output.append(text) }.isSuccess
                if (ok) return
                appendWorks = false
                log.note("Append not supported here, rewriting the file instead")
            }
            val full = if (append) {
                TranscriptFormatter.header(header, options.format) + entries.values.joinToString("")
            } else {
                text
            }
            output.rewrite(full)
        }
    }

    companion object {
        const val BASE_BACKOFF_MS = 30_000L
        const val MAX_BACKOFF_MS = 300_000L
        const val MAX_BLOCK_STREAK = 4
    }
}

object ViewCounts {
    fun approximate(text: String?): Long {
        if (text == null) return 0
        val match = Regex("([\\d.,]+)\\s*([KMB])?", RegexOption.IGNORE_CASE).find(text) ?: return 0
        val number = match.groupValues[1].replace(",", "").toDoubleOrNull() ?: return 0
        val multiplier = when (match.groupValues[2].uppercase()) {
            "K" -> 1_000.0
            "M" -> 1_000_000.0
            "B" -> 1_000_000_000.0
            else -> 1.0
        }
        return (number * multiplier).toLong()
    }
}
