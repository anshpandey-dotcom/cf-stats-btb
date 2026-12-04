package com.transcriptgrabber.data.youtube

import com.transcriptgrabber.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BrowseParserTest {
    @Test
    fun videosTabFirstPage() {
        val page = BrowseParser.parse(Fixtures.json("browse_videos_initial.json"), shortsTab = false)
        assertEquals(30, page.videos.size)
        val first = page.videos.first()
        assertEquals("6bPOVmigllc", first.id)
        assertTrue(first.title.contains("GTAVI Livestream"))
        assertEquals("28K views", first.viewCountText)
        assertEquals("2:02:13", first.durationText)
        assertTrue(page.videos.none { it.isShort })
        assertNotNull(page.continuation)
        assertEquals(listOf("Latest", "Popular", "Oldest"), page.chips.keys.toList())
        assertNotNull(page.chipToken(YouTubeConfig.popularChipLabels))
    }

    @Test
    fun popularReloadResponse() {
        val page = BrowseParser.parse(Fixtures.json("browse_videos_popular.json"), shortsTab = false)
        assertTrue(page.videos.size >= 20)
        assertNotNull(page.continuation)
        val initial = BrowseParser.parse(Fixtures.json("browse_videos_initial.json"), shortsTab = false)
        assertTrue(page.videos.map { it.id } != initial.videos.map { it.id })
        assertEquals(listOf("Latest", "Popular", "Oldest"), page.chips.keys.toList())
    }

    @Test
    fun appendContinuationPage() {
        val page = BrowseParser.parse(Fixtures.json("browse_videos_continuation.json"), shortsTab = false)
        assertEquals(30, page.videos.size)
        assertNotNull(page.continuation)
    }

    @Test
    fun shortsTab() {
        val page = BrowseParser.parse(Fixtures.json("browse_shorts_initial.json"), shortsTab = true)
        assertTrue(page.videos.size >= 40)
        assertEquals("HAyxcfOnJP4", page.videos.first().id)
        assertTrue(page.videos.all { it.isShort && it.id.length == 11 })
        assertTrue(page.videos.first().viewCountText!!.contains("views"))
        assertNotNull(page.continuation)
    }

    @Test
    fun channelInfo() {
        val info = BrowseParser.channelInfo(Fixtures.json("browse_videos_initial.json"), "x", "https://www.youtube.com/@YouTube")
        assertEquals("YouTube", info.name)
        assertEquals("UCBR8-60-B28hp2BmDPdntcQ", info.id)
        assertEquals("46.8M subscribers", info.subscribers)
        assertTrue(info.url.startsWith("https://www.youtube.com/"))
    }

    @Test
    fun resolveHandle() {
        assertEquals(
            ResolveResult.Browse("UCBR8-60-B28hp2BmDPdntcQ"),
            ResolveParser.parse(Fixtures.json("resolve_handle.json"))
        )
    }

    @Test
    fun nextEngagement() {
        val engagement = NextParser.parse(Fixtures.json("next_watch.json"))
        assertEquals("20,163,564", engagement.likes)
        assertEquals("10M", engagement.comments)
        assertEquals("2005-04-23", engagement.publishDate)
        assertEquals(450_150_823L, engagement.viewCount)
        assertEquals("2024-03-03", NextParser.parseDate("Premiered Mar 3, 2024"))
        assertEquals("2023-11-20", NextParser.parseDate("Streamed live on Nov 20, 2023"))
    }
}
