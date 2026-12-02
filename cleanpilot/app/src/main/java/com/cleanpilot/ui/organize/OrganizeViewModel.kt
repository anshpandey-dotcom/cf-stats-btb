package com.cleanpilot.ui.organize

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cleanpilot.AppContainer
import com.cleanpilot.organize.PlanItem
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OrganizeUiState(
    val roots: Set<String>,
    val dryRun: Boolean,
    val planning: Boolean = false,
    val plan: List<PlanItem>? = null,
    val confirmApply: Boolean = false,
    val undoMessage: String? = null
)

class OrganizeViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(
        OrganizeUiState(roots = container.settings.organizeRoots, dryRun = container.settings.dryRun)
    )
    val state: StateFlow<OrganizeUiState> = _state.asStateFlow()
    val apply = container.executor.state

    fun toggleRoot(root: String) {
        val roots = _state.value.roots.let { if (root in it) it - root else it + root }
        container.settings.organizeRoots = roots
        _state.update { it.copy(roots = roots, plan = null) }
    }

    fun setDryRun(value: Boolean) {
        container.settings.dryRun = value
        _state.update { it.copy(dryRun = value) }
    }

    fun buildPlan() {
        viewModelScope.launch {
            container.executor.reset()
            _state.update { it.copy(planning = true, plan = null) }
            val plan = container.planner.plan(_state.value.roots)
            _state.update { it.copy(planning = false, plan = plan, confirmApply = !it.dryRun && plan.isNotEmpty()) }
        }
    }

    fun requestApply() = _state.update { it.copy(confirmApply = true) }

    fun dismissApply() = _state.update { it.copy(confirmApply = false) }

    fun confirmApply() {
        val plan = _state.value.plan ?: return
        _state.update { it.copy(confirmApply = false) }
        container.executor.apply(plan, "Organize ${plan.size} files")
    }

    fun clearPlan() {
        container.executor.reset()
        _state.update { it.copy(plan = null) }
    }

    fun undoLastRun() {
        viewModelScope.launch {
            val runId = container.journal.lastRunId()
            val message = if (runId == null) {
                "Nothing to undo"
            } else {
                val (done, failed) = container.journal.undoRun(runId)
                if (failed == 0) "Undid $done changes" else "Undid $done changes, $failed could not be undone"
            }
            _state.update { it.copy(undoMessage = message) }
        }
    }

    fun clearUndoMessage() = _state.update { it.copy(undoMessage = null) }
}
