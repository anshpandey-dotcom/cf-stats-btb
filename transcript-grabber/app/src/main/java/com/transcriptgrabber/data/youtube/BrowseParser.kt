package com.transcriptgrabber.data.youtube

import com.transcriptgrabber.domain.ChannelInfo
import com.transcriptgrabber.domain.ListedVideo
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

data class BrowsePage(
    val videos: List<ListedVideo>,
    val continuation: String?,
    val chips: Map<String, String>
) {
    fun chipToken(labels: Set<String>): String? =
        chips.entries.firstOrNull { it.key.lowercase() in labels }?.value
}

object BrowseParser {
    private val durationPattern = Regex("^\\d{1,2}(:\\d{2}){1,2}$")

    fun channelInfo(root: JsonObject, fallbackId: String, fallbackUrl: String): ChannelInfo {
        val meta = root.obj("metadata", "channelMetadataRenderer")
        val id = meta.str("externalId") ?: fallbackId
        val name = meta.str("title")
            ?: root.text("header", "pageHeaderRenderer", "pageTitle")
            ?: root.text("header", "c4TabbedHeaderRenderer", "title")
            ?: id
        val url = meta.str("vanityChannelUrl")?.replace("http://", "https://")
            ?: meta.str("channelUrl")
            ?: fallbackUrl
        return ChannelInfo(id = id, name = name, url = url, subscribers = subscribers(root))
    }

    fun subscribers(root: JsonObject): String? {
        root.text("header", "c4TabbedHeaderRenderer", "subscriberCountText")?.let { return it }
        val header = root["header"] ?: return null
        var found: String? = null
        header.walk { key, value ->
            if (found == null && key == "content" && value is JsonPrimitive) {
                val text = value.contentOrNull.orEmpty()
                if (text.contains("subscriber", ignoreCase = true)) found = text
            }
        }
        return found
    }

    fun parse(root: JsonObject, shortsTab: Boolean): BrowsePage {
        val items = mutableListOf<JsonElement>()
        var header: JsonElement? = null
        val tabs = root.arr("contents", "twoColumnBrowseResultsRenderer", "tabs")
        val selected = tabs.mapNotNull { it.obj("tabRenderer") }
            .firstOrNull { it.bool("selected") && it["content"] != null }
            ?: tabs.mapNotNull { it.obj("tabRenderer") }.firstOrNull { it["content"] != null }
        selected?.obj("content")?.let { content ->
            content.obj("richGridRenderer")?.let { grid ->
                items.addAll(grid.arr("contents"))
                header = grid["header"]
            }
            content.obj("sectionListRenderer")?.let { items.addAll(it.arr("contents")) }
        }
        val actions = root.arr("onResponseReceivedActions") + root.arr("onResponseReceivedEndpoints")
        actions.forEach { action ->
            val append = action.obj("appendContinuationItemsAction")
            val reload = action.obj("reloadContinuationItemsCommand")
            val list = (append ?: reload)?.arr("continuationItems") ?: JsonArray(emptyList())
            if (reload?.str("slot") == "RELOAD_CONTINUATION_SLOT_HEADER") {
                header = list
            } else {
                items.addAll(list)
            }
        }
        val videos = LinkedHashMap<String, ListedVideo>()
        var continuation: String? = null
        collect(items, shortsTab, videos) { token -> continuation = token }
        return BrowsePage(videos.values.toList(), continuation, header?.let(::chips).orEmpty())
    }

    private fun collect(
        items: List<JsonElement>,
        shortsTab: Boolean,
        out: MutableMap<String, ListedVideo>,
        onContinuation: (String) -> Unit
    ) {
        for (item in items) {
            val node = item as? JsonObject ?: continue
            when {
                node["richItemRenderer"] != null ->
                    collect(listOfNotNull(node.obj("richItemRenderer", "content")), shortsTab, out, onContinuation)
                node["continuationItemRenderer"] != null ->
                    continuationToken(node["continuationItemRenderer"]!!)?.let(onContinuation)
                node["itemSectionRenderer"] != null ->
                    collect(node.arr("itemSectionRenderer", "contents"), shortsTab, out, onContinuation)
                node["gridRenderer"] != null ->
                    collect(node.arr("gridRenderer", "items"), shortsTab, out, onContinuation)
                else -> video(node, shortsTab)?.let { out.putIfAbsent(it.id, it) }
            }
        }
    }

    fun continuationToken(node: JsonElement): String? =
        node.str("continuationEndpoint", "continuationCommand", "token")
            ?: node.str("button", "buttonRenderer", "command", "continuationCommand", "token")
            ?: node.findFirst("continuationCommand")?.str("token")

    fun video(node: JsonObject, shortsTab: Boolean): ListedVideo? {
        node.obj("lockupViewModel")?.let { return lockup(it, shortsTab) }
        node.obj("shortsLockupViewModel")?.let { return shortsLockup(it) }
        node.obj("reelItemRenderer")?.let { reel ->
            val id = reel.str("videoId") ?: return null
            return ListedVideo(id, reel.text("headline") ?: id, true, reel.text("viewCountText"))
        }
        val renderer = node.obj("videoRenderer") ?: node.obj("gridVideoRenderer") ?: return null
        val id = renderer.str("videoId") ?: return null
        return ListedVideo(
            id = id,
            title = renderer.text("title") ?: id,
            isShort = shortsTab,
            viewCountText = renderer.text("viewCountText") ?: renderer.text("shortViewCountText"),
            durationText = renderer.text("lengthText")
        )
    }

    private fun lockup(node: JsonObject, shortsTab: Boolean): ListedVideo? {
        val type = node.str("contentType")
        if (type != null && type != "LOCKUP_CONTENT_TYPE_VIDEO") return null
        val id = node.str("contentId") ?: return null
        val meta = node.obj("metadata", "lockupMetadataViewModel")
        val parts = meta.arr("metadata", "contentMetadataViewModel", "metadataRows")
            .flatMap { it.arr("metadataParts") }
            .mapNotNull { it.text("text") }
        var duration: String? = null
        node.walk { key, value ->
            if (duration == null && key == "text" && value is JsonPrimitive) {
                val text = value.contentOrNull.orEmpty()
                if (durationPattern.matches(text)) duration = text
            }
        }
        return ListedVideo(
            id = id,
            title = meta.text("title") ?: id,
            isShort = shortsTab,
            viewCountText = parts.firstOrNull { it.contains("view", ignoreCase = true) },
            durationText = duration
        )
    }

    private fun shortsLockup(node: JsonObject): ListedVideo? {
        val id = node.str("onTap", "innertubeCommand", "reelWatchEndpoint", "videoId")
            ?: node.str("inlinePlayerData", "onVisible", "innertubeCommand", "watchEndpoint", "videoId")
            ?: node.str("entityId")?.substringAfterLast('-')?.takeIf { it.length == 11 }
            ?: return null
        return ListedVideo(
            id = id,
            title = node.text("overlayMetadata", "primaryText") ?: node.str("accessibilityText") ?: id,
            isShort = true,
            viewCountText = node.text("overlayMetadata", "secondaryText")
        )
    }

    fun chips(header: JsonElement): Map<String, String> {
        val result = LinkedHashMap<String, String>()
        header.walk { key, value ->
            when (key) {
                "chipViewModel" -> {
                    val label = value.str("text")
                    val token = value.findFirst("continuationCommand")?.str("token")
                    if (label != null && token != null) result.putIfAbsent(label, token)
                }
                "chipCloudChipRenderer" -> {
                    val label = value.text("text")
                    val token = value.findFirst("continuationCommand")?.str("token")
                    if (label != null && token != null) result.putIfAbsent(label, token)
                }
            }
        }
        return result
    }

}
