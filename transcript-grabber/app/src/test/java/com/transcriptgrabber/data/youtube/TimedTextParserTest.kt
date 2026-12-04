package com.transcriptgrabber.data.youtube

import com.transcriptgrabber.Fixtures
import com.transcriptgrabber.domain.TranscriptText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TimedTextParserTest {
    @Test
    fun json3EventsBecomeSegments() {
        val segments = TimedTextParser.parse(Fixtures.text("timedtext_synthetic.json3"))
        assertEquals(listOf("hello everyone", "today we cook dal", "[Music]"), segments.map { it.text })
        assertEquals(120L, segments[0].startMs)
        assertEquals(65_000L, segments[2].startMs)
        assertEquals("hello everyone today we cook dal [Music]", TranscriptText.paragraph(segments))
    }

    @Test
    fun legacyXmlUnescapesDoubleEncodedEntities() {
        val segments = TimedTextParser.parse(Fixtures.text("timedtext_synthetic_legacy.xml"))
        assertEquals(listOf("It's a test", "Tom & Jerry are here"), segments.map { it.text })
        assertEquals(500L, segments[0].startMs)
        assertEquals(2_100L, segments[0].durationMs)
    }

    @Test
    fun srv3XmlParagraphs() {
        val segments = TimedTextParser.parse(Fixtures.text("timedtext_synthetic_srv3.xml"))
        assertEquals(listOf("first words", "café \"quoted\""), segments.map { it.text })
        assertEquals(1_200L, segments[0].startMs)
    }

    @Test
    fun emptyBodyGivesNoSegments() {
        assertTrue(TimedTextParser.parse("").isEmpty())
        assertTrue(TimedTextParser.parse("{\"events\":[]}").isEmpty())
    }
}
