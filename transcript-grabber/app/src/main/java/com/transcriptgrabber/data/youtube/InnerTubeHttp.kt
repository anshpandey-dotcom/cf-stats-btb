package com.transcriptgrabber.data.youtube

import com.transcriptgrabber.domain.DebugLog
import com.transcriptgrabber.domain.FailureReason
import com.transcriptgrabber.domain.TranscriptException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import kotlin.coroutines.coroutineContext

class InnerTubeHttp(
    private val client: OkHttpClient,
    private val log: DebugLog
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    @Volatile
    private var visitorData: String? = null

    suspend fun post(
        endpoint: String,
        profile: ClientProfile,
        payload: Map<String, JsonElement>,
        label: String
    ): JsonObject {
        val body = buildJsonObject {
            put("context", buildJsonObject {
                put("client", buildJsonObject {
                    put("clientName", profile.name)
                    put("clientVersion", profile.version)
                    put("hl", YouTubeConfig.HL)
                    put("gl", YouTubeConfig.GL)
                    visitorData?.let { put("visitorData", it) }
                    profile.extra.forEach { (key, value) ->
                        when (value) {
                            is Number -> put(key, value)
                            is Boolean -> put(key, value)
                            else -> put(key, value.toString())
                        }
                    }
                })
            })
            payload.forEach { (key, value) -> put(key, value) }
        }
        val request = Request.Builder()
            .url("${YouTubeConfig.API}/$endpoint?prettyPrint=false")
            .header("User-Agent", profile.userAgent)
            .header("X-YouTube-Client-Name", profile.id.toString())
            .header("X-YouTube-Client-Version", profile.version)
            .header("Origin", YouTubeConfig.BASE)
            .header("Accept-Language", "en-US,en;q=0.9")
            .apply { visitorData?.let { header("X-Goog-Visitor-Id", it) } }
            .post(body.toString().toRequestBody(jsonType))
            .build()
        val text = execute(request, "POST /$endpoint [${profile.name}] $label")
        val parsed = runCatching { json.parseToJsonElement(text) as JsonObject }.getOrElse {
            log.add("POST /$endpoint", "parse error", 0, it.message)
            throw TranscriptException(FailureReason.PARSE, "Could not read the $endpoint response", it)
        }
        parsed.str("responseContext", "visitorData")?.let { if (visitorData == null) visitorData = it }
        return parsed
    }

    suspend fun get(url: String, userAgent: String, label: String): String {
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", userAgent)
            .header("Accept-Language", "en-US,en;q=0.9")
            .get()
            .build()
        return execute(request, label)
    }

    private suspend fun execute(request: Request, label: String): String {
        coroutineContext.ensureActive()
        val started = System.currentTimeMillis()
        return withContext(Dispatchers.IO) {
            try {
                client.newCall(request).execute().use { response ->
                    val elapsed = System.currentTimeMillis() - started
                    val text = response.body.string()
                    when {
                        response.code == 429 -> {
                            log.add(label, "429", elapsed, "Too many requests, rate limited")
                            throw TranscriptException(FailureReason.BLOCKED, "YouTube rate limit (HTTP 429)")
                        }
                        response.code == 403 -> {
                            log.add(label, "403", elapsed, "Forbidden, likely blocked")
                            throw TranscriptException(FailureReason.BLOCKED, "YouTube refused the request (HTTP 403)")
                        }
                        !response.isSuccessful -> {
                            val reason = errorMessage(text)
                            log.add(label, response.code.toString(), elapsed, reason)
                            throw TranscriptException(
                                FailureReason.UNKNOWN,
                                "HTTP ${response.code}${reason?.let { ": $it" } ?: ""}"
                            )
                        }
                        else -> {
                            log.add(label, response.code.toString(), elapsed, if (text.isBlank()) "empty body" else null)
                            text
                        }
                    }
                }
            } catch (error: IOException) {
                val elapsed = System.currentTimeMillis() - started
                log.add(label, "network", elapsed, error.javaClass.simpleName + ": " + error.message)
                throw TranscriptException(FailureReason.NETWORK, "Network error: ${error.message}", error)
            }
        }
    }

    private fun errorMessage(text: String): String? = runCatching {
        json.parseToJsonElement(text).str("error", "message")
    }.getOrNull() ?: text.take(120).takeIf { it.isNotBlank() }

    companion object {
        fun string(value: String): JsonElement = JsonPrimitive(value)
        fun bool(value: Boolean): JsonElement = JsonPrimitive(value)
    }
}
