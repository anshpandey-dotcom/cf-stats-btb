package com.transcriptgrabber.data.youtube

import com.transcriptgrabber.domain.TranscriptSegment
import com.transcriptgrabber.domain.TranscriptText
import kotlinx.serialization.json.Json
import kotlin.math.roundToLong

object TimedTextParser {
    private val json = Json { ignoreUnknownKeys = true }
    private val legacyText = Regex(
        "<text\\b([^>]*)>(.*?)</text>",
        setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE)
    )
    private val paragraph = Regex(
        "<p\\b([^>]*)>(.*?)</p>",
        setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE)
    )
    private val tag = Regex("<[^>]+>")
    private val numericEntity = Regex("&#(x?)([0-9a-fA-F]+);")

    fun parse(body: String): List<TranscriptSegment> {
        val trimmed = body.trimStart()
        return when {
            trimmed.isEmpty() -> emptyList()
            trimmed.startsWith("{") -> parseJson3(trimmed)
            else -> parseXml(trimmed)
        }
    }

    fun parseJson3(body: String): List<TranscriptSegment> {
        val root = json.parseToJsonElement(body)
        return root.arr("events").mapNotNull { event ->
            val segs = event.arr("segs")
            if (segs.isEmpty()) return@mapNotNull null
            val text = segs.joinToString("") { it.str("utf8").orEmpty() }
            val clean = TranscriptText.clean(text)
            if (clean.isEmpty()) return@mapNotNull null
            TranscriptSegment(
                startMs = event.long("tStartMs") ?: 0L,
                durationMs = event.long("dDurationMs") ?: 0L,
                text = clean
            )
        }
    }

    fun parseXml(body: String): List<TranscriptSegment> {
        val legacy = legacyText.findAll(body).map { match ->
            val attrs = match.groupValues[1]
            TranscriptSegment(
                startMs = seconds(attribute(attrs, "start")),
                durationMs = seconds(attribute(attrs, "dur")),
                text = cleanMarkup(match.groupValues[2])
            )
        }.toList()
        if (legacy.isNotEmpty()) return legacy.filter { it.text.isNotEmpty() }
        return paragraph.findAll(body).map { match ->
            val attrs = match.groupValues[1]
            TranscriptSegment(
                startMs = attribute(attrs, "t")?.toLongOrNull() ?: 0L,
                durationMs = attribute(attrs, "d")?.toLongOrNull() ?: 0L,
                text = cleanMarkup(match.groupValues[2])
            )
        }.filter { it.text.isNotEmpty() }.toList()
    }

    private fun attribute(attrs: String, name: String): String? =
        Regex("\\b$name=\"([^\"]*)\"").find(attrs)?.groupValues?.get(1)

    private fun seconds(value: String?): Long =
        ((value?.toDoubleOrNull() ?: 0.0) * 1000).roundToLong()

    private fun cleanMarkup(raw: String): String {
        var text = unescape(raw.replace(tag, ""))
        if (text.contains('<')) text = text.replace(tag, "")
        if (text.contains('&')) text = unescape(text)
        return TranscriptText.clean(text)
    }

    fun unescape(text: String): String =
        numericEntity.replace(
            text.replace("&quot;", "\"")
                .replace("&apos;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&nbsp;", " ")
        ) { match ->
            val radix = if (match.groupValues[1].isEmpty()) 10 else 16
            match.groupValues[2].toIntOrNull(radix)?.let { String(Character.toChars(it)) } ?: match.value
        }.replace("&amp;", "&")
}
