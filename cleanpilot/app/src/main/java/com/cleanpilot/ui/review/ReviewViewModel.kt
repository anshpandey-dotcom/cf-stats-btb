package com.cleanpilot.ui.review

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cleanpilot.AppContainer
import com.cleanpilot.cleanup.CleanupRules
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.db.AppSuggestionEntity
import com.cleanpilot.preview.PreviewItem
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class ReviewUiState(
    val selected: FindingKind? = null,
    val emptyFolders: List<File>? = null,
    val message: String? = null
)

class ReviewViewModel(private val container: AppContainer) : ViewModel() {
    private val engine = container.engine
    private val _state = MutableStateFlow(ReviewUiState())
    val state: StateFlow<ReviewUiState> = _state.asStateFlow()

    val totals = engine.totals
    val refreshing = engine.refreshing

    init {
        viewModelScope.launch { engine.refresh() }
    }

    fun refresh() = container.refreshSuggestions()

    fun select(kind: FindingKind?) = _state.update { it.copy(selected = kind) }

    fun pending(kind: FindingKind) = engine.pending(kind)

    fun trash(item: AppSuggestionEntity) {
        viewModelScope.launch {
            engine.trash(item).onFailure { error -> say(error.message) }
            container.syncSoon()
        }
    }

    fun keep(item: AppSuggestionEntity) {
        viewModelScope.launch {
            engine.keep(item)
            container.syncSoon()
        }
    }

    fun move(item: AppSuggestionEntity) {
        viewModelScope.launch {
            engine.move(item).onFailure { error -> say(error.message) }
            container.syncSoon()
        }
    }

    fun trashAll(items: List<AppSuggestionEntity>) {
        viewModelScope.launch {
            val done = engine.trashAll(items)
            say("Moved $done of ${items.size} files to Trash")
            container.syncSoon()
        }
    }

    fun moveAll(items: List<AppSuggestionEntity>) {
        viewModelScope.launch {
            val done = engine.moveAll(items)
            say("Moved $done of ${items.size} files to Minecraft Addons")
            container.syncSoon()
        }
    }

    fun setAddonSubfolders(value: Boolean) {
        container.settings.addonSubfolders = value
        refresh()
    }

    fun openPreview(items: List<AppSuggestionEntity>, index: Int, badge: String, extraFirst: PreviewItem? = null) {
        val byPath = items.associateBy { it.path }
        val previewItems = listOfNotNull(extraFirst) + items.map {
            PreviewItem(
                path = it.path,
                badge = badge,
                reason = it.reason,
                canTrash = it.action == "trash" && !container.protection.isProtected(it.path),
                canKeep = it.action == "trash"
            )
        }
        container.preview.open(
            items = previewItems,
            index = index + if (extraFirst != null) 1 else 0,
            onKeep = { p -> byPath[p.path]?.let { engine.keep(it) }; container.syncSoon() },
            onTrash = { p -> byPath[p.path]?.let { engine.trash(it).getOrThrow() }; container.syncSoon() }
        )
    }

    fun openViewOnly(paths: List<String>, index: Int, badge: String?) {
        container.preview.open(paths.map { PreviewItem(it, badge = badge, canTrash = false, canKeep = false) }, index, null, null)
    }

    fun findEmptyFolders() {
        viewModelScope.launch {
            val folders = withContext(Dispatchers.IO) {
                CleanupRules.findEmptyFolders(StoragePaths.scanRoots().map { it.dir })
            }
            _state.update { it.copy(emptyFolders = folders) }
        }
    }

    fun deleteEmptyFolders() {
        val folders = _state.value.emptyFolders ?: return
        viewModelScope.launch {
            val removed = withContext(Dispatchers.IO) {
                folders.count { it.isDirectory && it.listFiles()?.isEmpty() == true && it.delete() }
            }
            _state.update { it.copy(emptyFolders = null) }
            say("Removed $removed empty folders")
        }
    }

    fun dismissEmptyFolders() = _state.update { it.copy(emptyFolders = null) }

    fun clearMessage() = _state.update { it.copy(message = null) }

    private fun say(text: String?) {
        if (!text.isNullOrBlank()) _state.update { it.copy(message = text) }
    }
}
