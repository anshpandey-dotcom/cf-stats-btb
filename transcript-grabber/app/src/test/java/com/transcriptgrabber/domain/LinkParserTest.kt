package com.transcriptgrabber.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LinkParserTest {
    private fun video(raw: String) = LinkParser.parseUrl(raw) as LinkTarget.Video
    private fun channel(raw: String) = LinkParser.parseUrl(raw) as LinkTarget.Channel

    @Test
    fun watchLinksWithTrackingParams() {
        val target = video("https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123&t=42s&feature=share")
        assertEquals("dQw4w9WgXcQ", target.id)
        assertEquals(VideoKind.VIDEO, target.kind)
        assertEquals("https://www.youtube.com/watch?v=dQw4w9WgXcQ", target.url)
    }

    @Test
    fun shortLinkForms() {
        assertEquals("dQw4w9WgXcQ", video("https://youtu.be/dQw4w9WgXcQ?si=XyZ").id)
        assertEquals("dQw4w9WgXcQ", video("youtu.be/dQw4w9WgXcQ").id)
        assertEquals("dQw4w9WgXcQ", video("https://m.youtube.com/watch?v=dQw4w9WgXcQ&pp=ygU").id)
        assertEquals("dQw4w9WgXcQ", video("https://www.youtube.com/embed/dQw4w9WgXcQ?start=3").id)
        assertEquals("dQw4w9WgXcQ", video("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ").id)
        assertEquals("dQw4w9WgXcQ", video("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD").id)
    }

    @Test
    fun shortsAndLive() {
        val short = video("https://youtube.com/shorts/HAyxcfOnJP4?si=share")
        assertEquals(VideoKind.SHORT, short.kind)
        assertEquals("https://www.youtube.com/shorts/HAyxcfOnJP4", short.url)
        val live = video("https://www.youtube.com/live/jNQXAC9IVRw?feature=shared")
        assertEquals(VideoKind.LIVE, live.kind)
        assertEquals("https://www.youtube.com/watch?v=jNQXAC9IVRw", live.url)
    }

    @Test
    fun channelForms() {
        assertEquals(ChannelRef.Handle("YouTube"), channel("https://www.youtube.com/@YouTube").ref)
        assertEquals(ChannelRef.Handle("YouTube"), channel("https://m.youtube.com/@YouTube/shorts").ref)
        assertEquals(
            ChannelRef.Id("UCBR8-60-B28hp2BmDPdntcQ"),
            channel("https://www.youtube.com/channel/UCBR8-60-B28hp2BmDPdntcQ/videos").ref
        )
        assertEquals(ChannelRef.Custom("pewdiepie"), channel("youtube.com/c/pewdiepie").ref)
        assertEquals(ChannelRef.User("Google"), channel("https://www.youtube.com/user/Google?sub_confirmation=1").ref)
        assertEquals("https://www.youtube.com/@YouTube", channel("https://www.youtube.com/@YouTube/videos?view=0").url)
    }

    @Test
    fun rejectsNonVideoLinks() {
        assertNull(LinkParser.parseUrl("https://www.youtube.com/watch?v=short"))
        assertNull(LinkParser.parseUrl("https://www.youtube.com/playlist?list=PL123"))
        assertNull(LinkParser.parseUrl("https://example.com/watch?v=dQw4w9WgXcQ"))
        assertNull(LinkParser.parseUrl("https://www.youtube.com/channel/notAChannel"))
    }

    @Test
    fun multipleLinksAreDedupedAndSummarized() {
        val input = """
            https://youtu.be/dQw4w9WgXcQ
            https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1
            Check this https://youtube.com/shorts/HAyxcfOnJP4, and https://www.youtube.com/@YouTube
        """.trimIndent()
        val parsed = LinkParser.parse(input)
        assertEquals(3, parsed.targets.size)
        assertEquals("3 links detected", parsed.summary())
        assertEquals(1, parsed.channels.size)
        assertEquals(2, parsed.videos.size)
    }

    @Test
    fun summaries() {
        assertEquals("Short detected", LinkParser.parse("https://youtube.com/shorts/HAyxcfOnJP4").summary())
        assertEquals("Video detected", LinkParser.parse("https://youtu.be/dQw4w9WgXcQ").summary())
        assertEquals("Channel detected", LinkParser.parse("https://www.youtube.com/@YouTube").summary())
        assertNull(LinkParser.parse("hello there friend").summary())
        assertEquals("No YouTube link found", LinkParser.parse("https://vimeo.com/123").summary())
        assertNull(LinkParser.parse("   ").summary())
        assertTrue(LinkParser.parse("https://youtu.be/dQw4w9WgXcQ\nhttps://example.com/page").summary()!!.contains("not recognized"))
    }
}
