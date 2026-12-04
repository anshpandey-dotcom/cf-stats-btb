package com.transcriptgrabber.domain

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class JobEngineTest {
    private class FakeOutput : JobOutput {
        override val name = "file.md"
        override val uri = "content://file"
        override val mimeType = "text/markdown"
        val appends = mutableListOf<String>()
        val rewrites = mutableListOf<String>()
        var content = ""

        override suspend fun append(text: String) {
            appends += text
            content += text
        }

        override suspend fun rewrite(text: String) {
            rewrites += text
            content = text
        }
    }

    private class FakeHistory : JobHistory {
        var lastStatus = ""
        var saved = 0
        var failed = 0
        override suspend fun started(title: String, summary: String, output: JobOutput) = 1L
        override suspend fun updated(id: Long, saved: Int, failed: Int, status: String) {
            this.saved = saved
            this.failed = failed
            lastStatus = status
        }
    }

    private class FakeSource(private val behaviour: Map<String, MutableList<FailureReason?>>) : TranscriptSource {
        val calls = mutableListOf<String>()
        val pages = listOf(
            VideoPage(listOf(listed("vid00000001"), listed("vid00000002")), "page2"),
            VideoPage(listOf(listed("vid00000003"), listed("vid00000004"), listed("vid00000005")), null)
        )

        override suspend fun fetchTranscript(videoId: String, preference: LanguagePreference, isShortHint: Boolean): Transcript {
            calls += videoId
            val outcome = behaviour[videoId]?.removeFirstOrNull()
            if (outcome != null) throw TranscriptException(outcome, outcome.label)
            val track = CaptionTrack("en", "English", "https://t", false, true)
            return Transcript(
                VideoDetails(id = videoId, title = "Title $videoId", viewCount = 10),
                CaptionChoice(track, "en", TrackType.MANUAL),
                listOf(TranscriptSegment(0, 1, "text of $videoId"))
            )
        }

        override suspend fun resolveChannel(ref: ChannelRef, url: String) =
            ChannelInfo("UCxxxxxxxxxxxxxxxxxxxxxx", "Test Channel", url, "5 subscribers")

        override suspend fun listVideos(channelId: String, shorts: Boolean, sort: SortOrder, continuation: String?) =
            if (continuation == null) pages[0] else pages[1]

        companion object {
            fun listed(id: String) = ListedVideo(id, "Title $id", isShort = false)
        }
    }

    private fun channelRequest(count: Int?) = JobRequest(
        listOf(JobSource.Channel(LinkTarget.Channel(ChannelRef.Handle("test"), "https://www.youtube.com/@test"))),
        ChannelJobOptions(ContentType.VIDEOS, SortOrder.POPULAR, count, format = OutputFormat.MD, delaySeconds = 1f)
    )

    @Test
    fun channelJobSavesIncrementallyRetriesAndBacksOff() = runTest {
        val source = FakeSource(
            mapOf(
                "vid00000002" to mutableListOf(FailureReason.NO_CAPTIONS),
                "vid00000003" to mutableListOf(FailureReason.BLOCKED),
                "vid00000004" to mutableListOf(FailureReason.NETWORK)
            )
        )
        val output = FakeOutput()
        val history = FakeHistory()
        var slept = 0L
        val engine = JobEngine(
            source,
            object : JobOutputFactory {
                override suspend fun create(name: String, mimeType: String) = output
            },
            history,
            DebugLog(),
            sleep = { slept += it },
            random = Random(1)
        )

        engine.run(channelRequest(null))

        val progress = engine.progress.value
        assertEquals(JobPhase.FINISHED, progress.phase)
        assertEquals(4, progress.done)
        assertEquals(1, progress.failed)
        assertEquals(5, progress.total)
        assertEquals(listOf("vid00000001", "vid00000002", "vid00000003", "vid00000003", "vid00000004", "vid00000005", "vid00000004"), source.calls)
        assertTrue(slept >= JobEngine.BASE_BACKOFF_MS)
        assertTrue(output.rewrites.first().startsWith("# Test Channel"))
        assertTrue(output.rewrites.first().contains("Total videos saved: in progress"))
        assertEquals(listOf("## #1 ", "## #3 ", "## #5 ", "## #4 "), output.appends.map { it.take(6) })
        assertEquals(2, output.rewrites.size)

        val content = output.content
        assertTrue(content.contains("Total videos saved: 4"))
        val order = listOf("## #1 ", "## #3 ", "## #4 ", "## #5 ", "## No transcript", "- #2 Title vid00000002 | No captions")
        val positions = order.map { content.indexOf(it) }
        assertFalse(positions.contains(-1))
        assertEquals(positions.sorted(), positions)
        assertEquals("done", history.lastStatus)
        assertEquals(4, history.saved)
    }

    @Test
    fun countLimitsAndStopKeepsFile() = runTest {
        val source = FakeSource(emptyMap())
        val output = FakeOutput()
        val engine = JobEngine(
            source,
            object : JobOutputFactory {
                override suspend fun create(name: String, mimeType: String) = output
            },
            FakeHistory(),
            DebugLog(),
            sleep = {}
        )
        engine.run(channelRequest(3))
        assertEquals(3, engine.progress.value.done)
        assertEquals(listOf("vid00000001", "vid00000002", "vid00000003"), source.calls)
        assertTrue(output.content.contains("Requested: 3"))
        assertTrue(output.content.contains("Total videos saved: 3"))
    }

    @Test
    fun backoffGrowsAndCaps() {
        val engine = JobEngine(FakeSource(emptyMap()), object : JobOutputFactory {
            override suspend fun create(name: String, mimeType: String) = FakeOutput()
        }, FakeHistory(), DebugLog(), random = Random(0))
        val first = engine.backoffMillis(1)
        val third = engine.backoffMillis(3)
        val huge = engine.backoffMillis(20)
        assertTrue(first in 30_000L..35_000L)
        assertTrue(third in 120_000L..125_000L)
        assertTrue(huge in 300_000L..305_000L)
    }
}
