package com.transcriptgrabber.domain

import java.net.URLDecoder

data class ParsedInput(val targets: List<LinkTarget>, val unrecognized: List<String>) {
    val videos: List<LinkTarget.Video> get() = targets.filterIsInstance<LinkTarget.Video>()
    val channels: List<LinkTarget.Channel> get() = targets.filterIsInstance<LinkTarget.Channel>()
    val isEmpty: Boolean get() = targets.isEmpty()

    fun summary(): String? {
        if (targets.isEmpty()) {
            return if (unrecognized.isEmpty()) null else "No YouTube link found"
        }
        val base = if (targets.size == 1) {
            when (val target = targets.first()) {
                is LinkTarget.Channel -> "Channel detected"
                is LinkTarget.Video -> when (target.kind) {
                    VideoKind.SHORT -> "Short detected"
                    VideoKind.LIVE -> "Live video detected"
                    VideoKind.VIDEO -> "Video detected"
                }
            }
        } else {
            "${targets.size} links detected"
        }
        return if (unrecognized.isEmpty()) base else "$base, ${unrecognized.size} not recognized"
    }
}

object LinkParser {
    private val candidate = Regex(
        "(?:https?://)?(?:[a-z0-9-]+\\.)*(?:youtube\\.com|youtu\\.be|youtube-nocookie\\.com)(?:/[^\\s<>\"']*)?",
        RegexOption.IGNORE_CASE
    )
    private val videoId = Regex("^[A-Za-z0-9_-]{11}$")
    private val channelId = Regex("^UC[A-Za-z0-9_-]{22}$")
    private val handle = Regex("^@[\\p{L}\\p{N}._-]{1,100}$")
    private val reservedFirstSegments = setOf(
        "watch", "shorts", "live", "embed", "v", "e", "channel", "c", "user", "playlist",
        "results", "feed", "account", "about", "premium", "music", "gaming", "hashtag", "post",
        "redirect", "signin", "logout", "t", "s", "upload", "attribution_link"
    )

    fun parse(input: String): ParsedInput {
        val targets = LinkedHashMap<String, LinkTarget>()
        val unrecognized = mutableListOf<String>()
        input.lineSequence()
            .flatMap { it.trim().split(Regex("\\s+")).asSequence() }
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .forEach { token ->
                val matches = candidate.findAll(token).map { it.value }.toList()
                if (matches.isEmpty()) {
                    if (looksLikeLink(token)) unrecognized += token
                    return@forEach
                }
                matches.forEach { raw ->
                    val target = parseUrl(raw)
                    if (target == null) {
                        unrecognized += raw
                    } else {
                        targets.putIfAbsent(target.url, target)
                    }
                }
            }
        return ParsedInput(targets.values.toList(), unrecognized)
    }

    fun firstLink(input: String): LinkTarget? = parse(input).targets.firstOrNull()

    fun parseUrl(raw: String): LinkTarget? {
        val trimmed = raw.trim().trimEnd('.', ',', ')', ']', ';', '!', '?')
        val withoutScheme = trimmed.replaceFirst(Regex("^https?://", RegexOption.IGNORE_CASE), "")
        val hostEnd = withoutScheme.indexOfFirst { it == '/' || it == '?' || it == '#' }
        val host = (if (hostEnd < 0) withoutScheme else withoutScheme.substring(0, hostEnd)).lowercase()
        val rest = if (hostEnd < 0) "" else withoutScheme.substring(hostEnd)
        val path = rest.substringBefore('#').substringBefore('?')
        val query = parseQuery(rest.substringBefore('#').substringAfter('?', ""))
        val segments = path.split('/').filter { it.isNotEmpty() }.map { decode(it) }

        if (host == "youtu.be" || host.endsWith(".youtu.be")) {
            val id = segments.firstOrNull() ?: return null
            return video(id, VideoKind.VIDEO)
        }
        if (!host.endsWith("youtube.com") && !host.endsWith("youtube-nocookie.com")) return null

        val first = segments.firstOrNull()
        if (first == null) {
            return query["v"]?.let { video(it, VideoKind.VIDEO) }
        }
        return when (first.lowercase()) {
            "watch" -> query["v"]?.let { video(it, VideoKind.VIDEO) }
            "shorts" -> segments.getOrNull(1)?.let { video(it, VideoKind.SHORT) }
            "live" -> segments.getOrNull(1)?.let { video(it, VideoKind.LIVE) }
            "embed", "v", "e" -> segments.getOrNull(1)?.let { video(it, VideoKind.VIDEO) }
            "channel" -> segments.getOrNull(1)
                ?.takeIf { channelId.matches(it) }
                ?.let { LinkTarget.Channel(ChannelRef.Id(it), "https://www.youtube.com/channel/$it") }
            "c" -> segments.getOrNull(1)
                ?.let { LinkTarget.Channel(ChannelRef.Custom(it), "https://www.youtube.com/c/$it") }
            "user" -> segments.getOrNull(1)
                ?.let { LinkTarget.Channel(ChannelRef.User(it), "https://www.youtube.com/user/$it") }
            else -> when {
                handle.matches(first) ->
                    LinkTarget.Channel(ChannelRef.Handle(first.substring(1)), "https://www.youtube.com/$first")
                first.lowercase() !in reservedFirstSegments && segments.size == 1 && query.isEmpty() &&
                    Regex("^[A-Za-z0-9_-]{3,100}$").matches(first) ->
                    LinkTarget.Channel(ChannelRef.Custom(first), "https://www.youtube.com/c/$first")
                else -> null
            }
        }
    }

    private fun looksLikeLink(token: String): Boolean =
        token.startsWith("http", ignoreCase = true) || token.startsWith("www.", ignoreCase = true) ||
            Regex("^[\\w-]+(\\.[\\w-]+)+/").containsMatchIn(token)

    private fun video(id: String, kind: VideoKind): LinkTarget.Video? {
        val clean = id.take(11)
        if (!videoId.matches(clean)) return null
        val url = if (kind == VideoKind.SHORT) {
            "https://www.youtube.com/shorts/$clean"
        } else {
            "https://www.youtube.com/watch?v=$clean"
        }
        return LinkTarget.Video(clean, kind, url)
    }

    private fun parseQuery(query: String): Map<String, String> =
        query.split('&')
            .filter { it.contains('=') }
            .associate { decode(it.substringBefore('=')) to decode(it.substringAfter('=')) }

    private fun decode(value: String): String =
        runCatching { URLDecoder.decode(value, "UTF-8") }.getOrDefault(value)
}
