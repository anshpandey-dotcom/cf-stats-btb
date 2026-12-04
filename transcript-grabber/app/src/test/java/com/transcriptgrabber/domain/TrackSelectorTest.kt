package com.transcriptgrabber.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test

class TrackSelectorTest {
    private fun manual(code: String, name: String = code) = CaptionTrack(code, name, "https://t/$code", false, true)
    private fun asr(code: String) = CaptionTrack(code, "$code (auto-generated)", "https://t/a.$code", true, true)

    @Test
    fun autoPrefersManualTrackInOriginalLanguage() {
        val choice = TrackSelector.select(listOf(manual("en"), asr("hi"), manual("hi")), LanguagePreference())
        assertEquals("hi", choice.languageCode)
        assertEquals(TrackType.MANUAL, choice.type)
    }

    @Test
    fun autoFallsBackToAsrInOriginalLanguage() {
        val choice = TrackSelector.select(listOf(manual("en"), asr("hi")), LanguagePreference())
        assertEquals("hi", choice.languageCode)
        assertEquals(TrackType.AUTO_GENERATED, choice.type)
        assertNull(choice.translateTo)
    }

    @Test
    fun originalAudioHintWins() {
        val choice = TrackSelector.select(
            listOf(manual("en"), manual("pt-BR")),
            LanguagePreference(),
            LanguageHints(originalAudioLanguage = "pt")
        )
        assertEquals("pt-BR", choice.languageCode)
    }

    @Test
    fun dubbedAndTranslatedTracksAreNeverPicked() {
        val dubbed = manual("es", "Spanish (auto-dubbed)")
        val choice = TrackSelector.select(listOf(dubbed, asr("en")), LanguagePreference())
        assertEquals("en", choice.languageCode)
        try {
            TrackSelector.select(listOf(dubbed), LanguagePreference())
            fail("expected failure")
        } catch (error: TranscriptException) {
            assertEquals(FailureReason.NO_CAPTIONS, error.reason)
        }
    }

    @Test
    fun manualLanguageChoice() {
        val tracks = listOf(asr("en"), manual("de"))
        assertEquals(TrackType.MANUAL, TrackSelector.select(tracks, LanguagePreference("de")).type)
        assertEquals(TrackType.AUTO_GENERATED, TrackSelector.select(tracks, LanguagePreference("en")).type)
        assertEquals("en-US", TrackSelector.select(listOf(asr("en-US")), LanguagePreference("en")).track.languageCode)
    }

    @Test
    fun missingLanguageFailsWhenTranslateIsOff() {
        try {
            TrackSelector.select(listOf(asr("en")), LanguagePreference("ja", allowAutoTranslate = false))
            fail("expected failure")
        } catch (error: TranscriptException) {
            assertEquals(FailureReason.LANGUAGE_MISSING, error.reason)
            assertEquals("No Japanese captions (available: en)", error.message)
        }
    }

    @Test
    fun missingLanguageTranslatesWhenAllowed() {
        val choice = TrackSelector.select(listOf(manual("en"), asr("en")), LanguagePreference("ja", allowAutoTranslate = true))
        assertEquals(TrackType.AUTO_TRANSLATED, choice.type)
        assertEquals("ja", choice.translateTo)
        assertEquals("en", choice.track.languageCode)
        assertEquals("Japanese (auto-translated)", choice.label)
    }
}
