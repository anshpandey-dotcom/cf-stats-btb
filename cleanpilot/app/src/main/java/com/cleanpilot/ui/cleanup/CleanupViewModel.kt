package com.cleanpilot.ui.cleanup

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cleanpilot.AppContainer
import com.cleanpilot.cleanup.CleanupRules
import com.cleanpilot.cleanup.Finding
import com.cleanpilot.cleanup.FindingGroup
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.organize.JournalOp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class CleanupUiState(
    val loading: Boolean = true,
    val groups: List<FindingGroup> = emptyList(),
    val reviewing: FindingKind? = null,
    val deck: List<Finding> = emptyList(),
    val emptyFolders: List<File>? = null,
    val trashedCount: Int = 0,
    val message: String? = null
)

class CleanupViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(CleanupUiState())
    val state: StateFlow<CleanupUiState> = _state.asStateFlow()
    private val runId = container.journal.newRunId()

    init {
        analyze()
    }

    fun analyze() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true) }
            val groups = withContext(Dispatchers.Default) { CleanupRules.analyze(container.db.files().all()) }
            _state.update { it.copy(loading = false, groups = groups) }
        }
    }

    fun review(kind: FindingKind) {
        val group = _state.value.groups.firstOrNull { it.kind == kind } ?: return
        _state.update { it.copy(reviewing = kind, deck = group.findings) }
    }

    fun closeReview() {
        _state.update { it.copy(reviewing = null, deck = emptyList()) }
        analyze()
    }

    fun trash(finding: Finding) {
        pop(finding)
        viewModelScope.launch {
            runCatching {
                val item = container.trash.moveToTrash(finding.file.path, finding.reason)
                container.journal.record(runId, "Cleanup", JournalOp.TRASH, finding.file.path, item.trashPath, item.id)
            }.onSuccess {
                _state.update { it.copy(trashedCount = it.trashedCount + 1) }
            }.onFailure { error ->
                _state.update { it.copy(message = error.message) }
            }
        }
    }

    fun keep(finding: Finding) {
        pop(finding)
        viewModelScope.launch { container.db.files().markKeep(listOf(finding.file.path)) }
    }

    fun trashWholeGroup(kind: FindingKind) {
        val group = _state.value.groups.firstOrNull { it.kind == kind } ?: return
        viewModelScope.launch {
            var moved = 0
            for (finding in group.findings) {
                runCatching {
                    val item = container.trash.moveToTrash(finding.file.path, finding.reason)
                    container.journal.record(runId, "Cleanup", JournalOp.TRASH, finding.file.path, item.trashPath, item.id)
                }.onSuccess { moved++ }
            }
            _state.update { it.copy(trashedCount = it.trashedCount + moved) }
            analyze()
        }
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
            val removed = withContext(Dispatchers.IO) { folders.count { it.isDirectory && (it.listFiles()?.isEmpty() == true) && it.delete() } }
            _state.update { it.copy(emptyFolders = null, message = "Removed $removed empty folders") }
        }
    }

    fun dismissEmptyFolders() = _state.update { it.copy(emptyFolders = null) }

    fun clearMessage() = _state.update { it.copy(message = null) }

    private fun pop(finding: Finding) {
        _state.update { state -> state.copy(deck = state.deck.filter { it.file.path != finding.file.path }) }
    }
}
