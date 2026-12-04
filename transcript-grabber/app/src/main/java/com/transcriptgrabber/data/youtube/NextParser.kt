package com.transcriptgrabber.data.youtube

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

data class Engagement(
    val likes: String? = null,
    val comments: String? = null,
    val publishDate: String? = null,
    val viewCount: Long? = null,
    val channelName: String? = null
)

object NextParser {
    private val likeSentence = Regex("along with ([\\d,]+) other", RegexOption.IGNORE_CASE)
    private val datePrefixes = listOf("Premiered", "Streamed live on", "Started streaming on", "Scheduled for", "Streamed live")

    fun parse(root: JsonObject): Engagement {
        var factoidLikes: String? = null
        var preciseLikes: String? = null
        var comments: String? = null
        root.walk { key, value ->
            when (key) {
                "factoidRenderer" -> if (value.text("label").equals("Likes", true)) {
                    factoidLikes = factoidLikes ?: value.text("value")
                }
                "accessibilityText", "label" -> {
                    val text = (value as? JsonPrimitive)?.contentOrNull
                    if (preciseLikes == null && text != null && text.contains("like this video", true)) {
                        preciseLikes = likeSentence.find(text)?.groupValues?.get(1)
                    }
                }
                "engagementPanelTitleHeaderRenderer" -> if (value.text("title").equals("Comments", true)) {
                    comments = comments ?: value.text("contextualInfo")
                }
                "commentsEntryPointHeaderRenderer" -> {
                    comments = comments ?: value.text("commentCount")
                }
            }
        }
        val primary = root.arr("contents", "twoColumnWatchNextResults", "results", "results", "contents")
            .firstNotNullOfOrNull { it.obj("videoPrimaryInfoRenderer") }
        val secondary = root.arr("contents", "twoColumnWatchNextResults", "results", "results", "contents")
            .firstNotNullOfOrNull { it.obj("videoSecondaryInfoRenderer") }
        val viewText = primary.text("viewCount", "videoViewCountRenderer", "viewCount")
        return Engagement(
            likes = preciseLikes ?: factoidLikes,
            comments = comments?.takeIf { it.any(Char::isDigit) },
            publishDate = parseDate(primary.text("dateText")),
            viewCount = viewText?.filter(Char::isDigit)?.toLongOrNull(),
            channelName = secondary.text("owner", "videoOwnerRenderer", "title")
        )
    }

    fun parseDate(text: String?): String? {
        if (text.isNullOrBlank()) return null
        var value = text.trim()
        datePrefixes.forEach { prefix ->
            if (value.startsWith(prefix, ignoreCase = true)) value = value.substring(prefix.length).trim()
        }
        val formats = listOf("MMM d, yyyy", "MMMM d, yyyy", "d MMM yyyy", "yyyy-MM-dd")
        for (pattern in formats) {
            val parsed = runCatching {
                LocalDate.parse(value, DateTimeFormatter.ofPattern(pattern, Locale.ENGLISH))
            }.getOrNull()
            if (parsed != null) return parsed.toString()
        }
        return null
    }
}
