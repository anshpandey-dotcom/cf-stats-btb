package com.transcriptgrabber.data.youtube

import kotlinx.serialization.json.JsonObject

sealed interface ResolveResult {
    data class Browse(val browseId: String) : ResolveResult
    data class Redirect(val url: String) : ResolveResult
    data object NotFound : ResolveResult
}

object ResolveParser {
    fun parse(root: JsonObject): ResolveResult {
        val endpoint = root.obj("endpoint") ?: return ResolveResult.NotFound
        endpoint.str("browseEndpoint", "browseId")?.takeIf { it.startsWith("UC") }?.let {
            return ResolveResult.Browse(it)
        }
        val pageType = endpoint.str("commandMetadata", "webCommandMetadata", "webPageType")
        if (pageType == "WEB_PAGE_TYPE_UNKNOWN") {
            endpoint.str("urlEndpoint", "url")?.let { return ResolveResult.Redirect(it) }
        }
        return ResolveResult.NotFound
    }
}
