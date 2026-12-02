package com.cleanpilot.preview

import com.cleanpilot.core.FileCategory
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class PreviewItem(
    val path: String,
    val badge: String? = null,
    val reason: String? = null,
    val canTrash: Boolean = true,
    val canKeep: Boolean = true
) {
    val name: String get() = File(path).name
    val category: FileCategory
        get() = File(path).extension.let { FileCategory.from(it, FileCategory.mimeTypeOf(it)) }
}

data class PreviewSession(
    val items: List<PreviewItem> = emptyList(),
    val index: Int = 0
) {
    val current: PreviewItem? get() = items.getOrNull(index)
}

class PreviewController {
    private val _session = MutableStateFlow(PreviewSession())
    val session: StateFlow<PreviewSession> = _session.asStateFlow()

    private val _opened = MutableStateFlow<Set<String>>(emptySet())
    val opened: StateFlow<Set<String>> = _opened.asStateFlow()

    private var onKeep: (suspend (PreviewItem) -> Unit)? = null
    private var onTrash: (suspend (PreviewItem) -> Unit)? = null

    fun open(
        items: List<PreviewItem>,
        index: Int,
        onKeep: (suspend (PreviewItem) -> Unit)?,
        onTrash: (suspend (PreviewItem) -> Unit)?
    ) {
        this.onKeep = onKeep
        this.onTrash = onTrash
        _session.value = PreviewSession(items, index.coerceIn(0, (items.size - 1).coerceAtLeast(0)))
        items.getOrNull(index)?.let { markOpened(it.path) }
    }

    fun hasKeep(): Boolean = onKeep != null
    fun hasTrash(): Boolean = onTrash != null

    fun markOpened(path: String) = _opened.update { it + path }

    fun wasOpened(path: String): Boolean = path in _opened.value

    fun go(delta: Int) {
        _session.update { s ->
            val next = (s.index + delta).coerceIn(0, (s.items.size - 1).coerceAtLeast(0))
            s.copy(index = next)
        }
        _session.value.current?.let { markOpened(it.path) }
    }

    suspend fun keepCurrent(): Boolean = resolveCurrent(onKeep)

    suspend fun trashCurrent(): Boolean = resolveCurrent(onTrash)

    private suspend fun resolveCurrent(action: (suspend (PreviewItem) -> Unit)?): Boolean {
        val s = _session.value
        val item = s.current ?: return false
        action?.invoke(item) ?: return false
        val remaining = s.items.filterIndexed { i, _ -> i != s.index }
        _session.value = s.copy(items = remaining, index = s.index.coerceAtMost((remaining.size - 1).coerceAtLeast(0)))
        _session.value.current?.let { markOpened(it.path) }
        return remaining.isNotEmpty()
    }
}
