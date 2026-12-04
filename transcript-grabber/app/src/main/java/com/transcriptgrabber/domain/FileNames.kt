package com.transcriptgrabber.domain

import java.text.Normalizer
import java.time.LocalDate

object FileNames {
    private const val MAX_PART = 60

    fun safe(text: String, fallback: String = "YouTube"): String {
        val normalized = Normalizer.normalize(text, Normalizer.Form.NFKD)
            .replace(Regex("\\p{M}+"), "")
        val cleaned = normalized
            .replace(Regex("[^A-Za-z0-9._ -]"), "")
            .trim()
            .replace(Regex("[\\s]+"), "_")
            .replace(Regex("_+"), "_")
            .replace(Regex("^[._-]+|[._-]+$"), "")
            .take(MAX_PART)
            .trimEnd('_', '-', '.')
        return cleaned.ifEmpty { fallback }
    }

    fun forChannel(
        channelName: String,
        options: ChannelJobOptions,
        date: LocalDate = LocalDate.now()
    ): String = buildString {
        append(safe(channelName, "Channel"))
        append('_').append(options.contentType.fileTag)
        append('_').append(options.sort.fileTag)
        append('_').append(options.countLabel)
        append('_').append(date)
        append('.').append(options.format.extension)
    }

    fun forVideo(video: VideoDetails, format: OutputFormat, date: LocalDate = LocalDate.now()): String =
        buildString {
            video.channelName?.let { append(safe(it, "Channel")).append('_') }
            append(safe(video.title, video.id))
            append('_').append(date)
            append('.').append(format.extension)
        }

    fun forBatch(count: Int, format: OutputFormat, date: LocalDate = LocalDate.now()): String =
        "Videos_${count}_links_$date.${format.extension}"
}
