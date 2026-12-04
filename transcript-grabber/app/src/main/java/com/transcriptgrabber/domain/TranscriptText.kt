package com.transcriptgrabber.domain

object TranscriptText {
    private val whitespace = Regex("\\s+")

    fun clean(text: String): String = text.replace(' ', ' ').replace(whitespace, " ").trim()

    fun paragraph(segments: List<TranscriptSegment>): String =
        clean(segments.joinToString(" ") { it.text })

    fun withTimestamps(segments: List<TranscriptSegment>): String =
        segments.filter { clean(it.text).isNotEmpty() }
            .joinToString("\n") { "[${Durations.clock(it.startMs / 1000)}] ${clean(it.text)}" }
}

object Durations {
    fun clock(totalSeconds: Long): String {
        val hours = totalSeconds / 3600
        val minutes = (totalSeconds % 3600) / 60
        val seconds = totalSeconds % 60
        return if (hours > 0) {
            "%d:%02d:%02d".format(hours, minutes, seconds)
        } else {
            "%d:%02d".format(minutes, seconds)
        }
    }
}
