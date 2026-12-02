package com.cleanpilot.organize

import android.content.Context
import com.cleanpilot.core.FileOps
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.JournalEntity
import com.cleanpilot.data.db.RunSummary
import com.cleanpilot.trash.TrashManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

enum class JournalOp { MOVE, RENAME, TRASH }

class OperationJournal(
    private val context: Context,
    private val db: AppDatabase,
    private val index: FileIndex,
    private val trash: TrashManager
) {
    val runs: Flow<List<RunSummary>> = db.journal().observeRuns()

    fun entries(runId: String): Flow<List<JournalEntity>> = db.journal().observeRun(runId)

    fun newRunId(): String = UUID.randomUUID().toString()

    suspend fun record(runId: String, label: String, op: JournalOp, from: String, to: String, trashId: Long? = null) {
        db.journal().insert(
            JournalEntity(
                runId = runId,
                runLabel = label,
                op = op.name,
                fromPath = from,
                toPath = to,
                createdAt = System.currentTimeMillis(),
                trashId = trashId
            )
        )
    }

    suspend fun undoEntry(id: Long): Boolean = withContext(Dispatchers.IO) {
        val entry = db.journal().byId(id) ?: return@withContext false
        if (entry.undone) return@withContext true
        val ok = runCatching {
            when (JournalOp.valueOf(entry.op)) {
                JournalOp.TRASH -> entry.trashId?.let { trash.restore(it) } != null
                JournalOp.MOVE, JournalOp.RENAME -> {
                    val current = File(entry.toPath)
                    val original = File(entry.fromPath)
                    val target = if (original.exists()) {
                        FileOps.uniqueTarget(original.parentFile!!, original.name)
                    } else original
                    FileOps.move(current, target)
                    index.onMoved(current.absolutePath, target)
                    FileOps.notifyMediaStore(context, current.absolutePath, target.absolutePath)
                    true
                }
            }
        }.getOrDefault(false)
        if (ok) db.journal().markUndone(id)
        ok
    }

    suspend fun undoRun(runId: String): Pair<Int, Int> {
        var done = 0
        var failed = 0
        for (entry in db.journal().forRun(runId)) {
            if (entry.undone) continue
            if (undoEntry(entry.id)) done++ else failed++
        }
        return done to failed
    }

    suspend fun lastRunId(): String? = db.journal().lastActiveRunId()
}
