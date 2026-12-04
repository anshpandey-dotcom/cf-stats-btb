package com.transcriptgrabber.domain

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.time.LocalTime
import java.time.format.DateTimeFormatter

data class DebugEntry(
    val time: LocalTime,
    val endpoint: String,
    val status: String,
    val millis: Long,
    val note: String? = null
) {
    fun line(): String = buildString {
        append(time.format(DateTimeFormatter.ofPattern("HH:mm:ss")))
        append("  ").append(endpoint)
        append("  ").append(status)
        append("  ").append(millis).append("ms")
        note?.let { append("  ").append(it) }
    }
}

class DebugLog(private val capacity: Int = 400) {
    private val state = MutableStateFlow<List<DebugEntry>>(emptyList())
    val entries: StateFlow<List<DebugEntry>> = state.asStateFlow()

    fun add(endpoint: String, status: String, millis: Long, note: String? = null) {
        val entry = DebugEntry(LocalTime.now(), endpoint, status, millis, note?.take(300))
        state.update { (it + entry).takeLast(capacity) }
    }

    fun note(text: String) = add("app", "info", 0, text)

    fun clear() = state.update { emptyList() }

    fun export(header: String): String =
        header + "\n" + state.value.joinToString("\n") { it.line() }
}
