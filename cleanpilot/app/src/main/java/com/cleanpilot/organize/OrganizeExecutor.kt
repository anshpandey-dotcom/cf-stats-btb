package com.cleanpilot.organize

import android.content.Context
import com.cleanpilot.core.FileOps
import com.cleanpilot.data.FileIndex
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File

data class ApplyState(
    val running: Boolean = false,
    val total: Int = 0,
    val done: Int = 0,
    val failed: Int = 0,
    val current: String = "",
    val runId: String? = null,
    val createdFolders: List<String> = emptyList()
)

class OrganizeExecutor(
    private val context: Context,
    private val index: FileIndex,
    private val journal: OperationJournal,
    private val scope: CoroutineScope
) {
    private val _state = MutableStateFlow(ApplyState())
    val state: StateFlow<ApplyState> = _state.asStateFlow()
    private var job: Job? = null

    fun apply(items: List<PlanItem>, label: String) {
        if (job?.isActive == true || items.isEmpty()) return
        val runId = journal.newRunId()
        _state.value = ApplyState(running = true, total = items.size, runId = runId)
        job = scope.launch(Dispatchers.IO) {
            for (item in items) {
                currentCoroutineContext().ensureActive()
                _state.update { it.copy(current = item.sourceName) }
                val ok = runCatching { moveOne(runId, label, item) }.isSuccess
                _state.update { if (ok) it.copy(done = it.done + 1) else it.copy(failed = it.failed + 1) }
            }
            _state.update { it.copy(running = false, current = "") }
        }
    }

    private suspend fun moveOne(runId: String, label: String, item: PlanItem) {
        val source = File(item.sourcePath)
        val planned = File(item.targetPath)
        val dir = planned.parentFile!!
        if (!dir.exists()) {
            dir.mkdirs()
            _state.update { it.copy(createdFolders = it.createdFolders + dir.name) }
        }
        val target = if (planned.exists()) FileOps.uniqueTarget(dir, planned.name) else planned
        FileOps.move(source, target)
        index.onMoved(source.absolutePath, target)
        journal.record(runId, label, JournalOp.MOVE, source.absolutePath, target.absolutePath)
        FileOps.notifyMediaStore(context, source.absolutePath, target.absolutePath)
    }

    fun cancel() {
        job?.cancel()
        _state.update { it.copy(running = false) }
    }

    fun reset() {
        if (job?.isActive != true) _state.value = ApplyState()
    }
}
