package com.transcriptgrabber.domain

import java.text.NumberFormat
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

data class FileHeader(
    val title: String,
    val channelUrl: String? = null,
    val subscribers: String? = null,
    val contentType: String? = null,
    val sort: String? = null,
    val requested: String? = null,
    val language: String,
    val generatedAt: LocalDateTime = LocalDateTime.now(),
    val savedCount: Int? = null
)

data class FailedVideo(val position: Int, val id: String, val title: String, val reason: String, val isShort: Boolean) {
    val link: String
        get() = if (isShort) "https://www.youtube.com/shorts/$id" else "https://www.youtube.com/watch?v=$id"
}

object TranscriptFormatter {
    private const val TXT_RULE = "----------------------------------------"
    private val stamp = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

    fun formatCount(value: Long): String = NumberFormat.getIntegerInstance(Locale.US).format(value)

    fun header(header: FileHeader, format: OutputFormat): String {
        val saved = header.savedCount?.toString() ?: "in progress"
        val settings = listOfNotNull(
            header.contentType?.let { "Content: $it" },
            header.sort?.let { "Sort: $it" },
            header.requested?.let { "Requested: $it" },
            "Language: ${header.language}"
        ).joinToString(" | ")
        val lines = listOfNotNull(
            header.channelUrl?.let { "Channel link: $it" },
            header.subscribers?.let { "Subscribers: $it" },
            settings,
            "Generated: ${header.generatedAt.format(stamp)}",
            "Total videos saved: $saved"
        )
        return when (format) {
            OutputFormat.MD -> buildString {
                append("# ").append(header.title).append("\n\n")
                lines.forEach { append("- ").append(it).append('\n') }
                append("\n---\n\n")
            }
            OutputFormat.TXT -> buildString {
                append(header.title).append('\n')
                lines.forEach { append(it).append('\n') }
                append('\n').append(TXT_RULE).append("\n\n")
            }
        }
    }

    fun metadataLines(video: VideoDetails, languageLabel: String?): List<Pair<String, String>> {
        val counts = listOfNotNull(
            video.viewCount?.let { "Views: ${formatCount(it)}" },
            video.likes?.let { "Likes: $it" },
            video.comments?.let { "Comments: $it" }
        ).joinToString(" | ")
        val dates = listOfNotNull(
            video.publishDate?.let { "Published: $it" },
            video.durationSeconds?.let { "Duration: ${Durations.clock(it)}" }
        ).joinToString(" | ")
        val identity = listOfNotNull(
            video.channelName?.let { "Channel: $it" },
            "Video ID: ${video.id}"
        ).joinToString(" | ")
        return listOfNotNull(
            "Link" to video.link,
            "" to identity,
            counts.takeIf { it.isNotEmpty() }?.let { "" to it },
            dates.takeIf { it.isNotEmpty() }?.let { "" to it },
            video.category?.let { "Category" to it },
            languageLabel?.let { "Language" to it },
            video.keywords.takeIf { it.isNotEmpty() }?.let { "Tags/keywords" to it.joinToString(", ") },
            shortDescription(video.description)?.let { "Description" to it }
        )
    }

    fun entry(position: Int, transcript: Transcript, format: OutputFormat, timestamps: Boolean = false): String {
        val video = transcript.video
        val body = if (timestamps) transcript.timestampedText() else transcript.plainText()
        val meta = metadataLines(video, transcript.choice.label).map { (key, value) ->
            if (key.isEmpty()) value else "$key: $value"
        }
        return when (format) {
            OutputFormat.MD -> buildString {
                append("## #").append(position).append(' ').append(video.title).append('\n')
                meta.forEach { append("- ").append(it).append('\n') }
                append('\n').append(body.ifEmpty { "(empty transcript)" }).append("\n\n---\n\n")
            }
            OutputFormat.TXT -> buildString {
                append('#').append(position).append(" | ").append(video.title).append('\n')
                meta.forEach { append(it).append('\n') }
                append('\n').append(body.ifEmpty { "(empty transcript)" }).append("\n\n")
                append(TXT_RULE).append("\n\n")
            }
        }
    }

    fun failures(failed: List<FailedVideo>, format: OutputFormat): String {
        if (failed.isEmpty()) return ""
        val sorted = failed.sortedBy { it.position }
        return when (format) {
            OutputFormat.MD -> buildString {
                append("## No transcript\n\n")
                sorted.forEach {
                    append("- #").append(it.position).append(' ').append(it.title)
                        .append(" | ").append(it.reason).append(" | ").append(it.link).append('\n')
                }
                append('\n')
            }
            OutputFormat.TXT -> buildString {
                append("NO TRANSCRIPT\n\n")
                sorted.forEach {
                    append('#').append(it.position).append(" | ").append(it.title)
                        .append(" | ").append(it.reason).append(" | ").append(it.link).append('\n')
                }
                append('\n')
            }
        }
    }

    fun single(transcript: Transcript, format: OutputFormat, timestamps: Boolean): String {
        val video = transcript.video
        val header = FileHeader(
            title = video.title,
            channelUrl = video.channelId?.let { "https://www.youtube.com/channel/$it" },
            language = transcript.choice.label,
            savedCount = 1
        )
        return header(header, format) + entry(1, transcript, format, timestamps)
    }

    fun shortDescription(description: String?, maxLines: Int = 3, maxChars: Int = 300): String? {
        if (description.isNullOrBlank()) return null
        val joined = description.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .take(maxLines)
            .joinToString(" / ")
        if (joined.isEmpty()) return null
        return if (joined.length > maxChars) joined.take(maxChars).trimEnd() + "..." else joined
    }
}
