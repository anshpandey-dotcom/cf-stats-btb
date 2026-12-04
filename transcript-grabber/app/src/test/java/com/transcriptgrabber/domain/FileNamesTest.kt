package com.transcriptgrabber.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class FileNamesTest {
    private val date = LocalDate.of(2026, 12, 4)

    @Test
    fun channelFileMatchesSpec() {
        val options = ChannelJobOptions(ContentType.SHORTS, SortOrder.POPULAR, 20, format = OutputFormat.MD)
        assertEquals("ChannelName_shorts_popular_top20_2026-12-04.md", FileNames.forChannel("ChannelName", options, date))
    }

    @Test
    fun allAndBothAndTxt() {
        val options = ChannelJobOptions(ContentType.BOTH, SortOrder.LATEST, null, format = OutputFormat.TXT)
        assertEquals("Some_Channel_all_latest_all_2026-12-04.txt", FileNames.forChannel("Some Channel", options, date))
    }

    @Test
    fun unsafeCharactersAreRemoved() {
        assertEquals("Mr_Beast_Cafe", FileNames.safe("Mr / Beast: Café?*<>|\""))
        assertEquals("YouTube", FileNames.safe("日本語"))
        assertEquals("abc", FileNames.safe("..abc.."))
        assertTrue(FileNames.safe("x".repeat(200)).length <= 60)
    }

    @Test
    fun videoAndBatchNames() {
        val video = VideoDetails(id = "AbCdEfGhIjK", title = "How to: cook dal!", channelName = "Kitchen #1")
        assertEquals("Kitchen_1_How_to_cook_dal_2026-12-04.md", FileNames.forVideo(video, OutputFormat.MD, date))
        assertEquals("Videos_3_links_2026-12-04.txt", FileNames.forBatch(3, OutputFormat.TXT, date))
    }
}
