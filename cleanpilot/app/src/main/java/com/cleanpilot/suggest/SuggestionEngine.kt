package com.cleanpilot.suggest

import android.content.Context
import com.cleanpilot.cleanup.CleanupRules
import com.cleanpilot.cleanup.Finding
import com.cleanpilot.cleanup.FindingAction
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.core.FileOps
import com.cleanpilot.core.ProtectedFileException
import com.cleanpilot.core.Protection
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.AppSuggestionEntity
import com.cleanpilot.data.db.KindTotal
import com.cleanpilot.data.db.ProtectionLogEntity
import com.cleanpilot.organize.JournalOp
import com.cleanpilot.organize.OperationJournal
import com.cleanpilot.trash.TrashManager
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

class SuggestionEngine(
    private val context: Context,
    private val db: AppDatabase,
    private val protection: Protection,
    private val trash: TrashManager,
    private val journal: OperationJournal,
    private val index: FileIndex
) {
    private val dao = db.appSuggestions()
    private val refreshLock = Mutex()
    private val _refreshing = MutableStateFlow(false)
    val refreshing: StateFlow<Boolean> = _refreshing.asStateFlow()
    private val reviewRunId = journal.newRunId()
    private val addonRunId = journal.newRunId()

    val totals: Flow<List<KindTotal>> = dao.observeTotals()

    fun pending(kind: FindingKind): Flow<List<AppSuggestionEntity>> = dao.observePendingKind(kind.name)

    suspend fun refresh() = withContext(Dispatchers.Default) {
        refreshLock.withLock {
            _refreshing.value = true
            try {
                val findings = CleanupRules.analyze(db.files().all(), protection)
                val now = System.currentTimeMillis()
                val fresh = findings.map { it.toEntity(now) }
                val keys = fresh.mapTo(HashSet()) { it.dedupeKey }
                val stale = dao.pending().filter { it.dedupeKey !in keys }.map { it.id }
                stale.chunked(500).forEach { dao.deleteIds(it) }
                fresh.chunked(500).forEach { dao.insertIgnore(it) }
            } finally {
                _refreshing.value = false
            }
        }
    }

    suspend fun trash(item: AppSuggestionEntity): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            if (protection.isProtected(item.path)) {
                logBlocked(item.path, "review", "Trash blocked for protected file")
                dao.resolve(item.id, "blocked", System.currentTimeMillis())
                throw ProtectedFileException(item.path)
            }
            val moved = trash.moveToTrash(item.path, item.reason)
            journal.record(reviewRunId, "Review", JournalOp.TRASH, item.path, moved.trashPath, moved.id)
            finish(item, "applied")
        }
    }

    suspend fun keep(item: AppSuggestionEntity) = withContext(Dispatchers.IO) {
        if (item.action == FindingAction.TRASH.wire) db.files().markKeep(listOf(item.path))
        dao.resolve(item.id, "rejected", System.currentTimeMillis())
    }

    suspend fun move(item: AppSuggestionEntity, runId: String = addonRunId, label: String = "Minecraft Addons"): Result<File> =
        withContext(Dispatchers.IO) {
            runCatching {
                val dir = File(item.targetDir ?: error("No target folder"))
                val source = File(item.path)
                dir.mkdirs()
                val target = FileOps.uniqueTarget(dir, source.name)
                FileOps.move(source, target)
                index.onMoved(source.absolutePath, target)
                journal.record(runId, label, JournalOp.MOVE, source.absolutePath, target.absolutePath)
                FileOps.notifyMediaStore(context, source.absolutePath, target.absolutePath)
                finish(item, "applied")
                target
            }
        }

    suspend fun trashAll(items: List<AppSuggestionEntity>): Int {
        var done = 0
        for (item in items) if (item.action == FindingAction.TRASH.wire && trash(item).isSuccess) done++
        return done
    }

    suspend fun moveAll(items: List<AppSuggestionEntity>): Int {
        val runId = journal.newRunId()
        var done = 0
        for (item in items) if (item.action == FindingAction.MOVE.wire && move(item, runId, "Move ${items.size} addons").isSuccess) done++
        return done
    }

    suspend fun logBlocked(path: String, source: String, message: String) {
        db.protectionLog().insert(ProtectionLogEntity(path = path, source = source, message = message, createdAt = System.currentTimeMillis()))
    }

    private suspend fun finish(item: AppSuggestionEntity, status: String) {
        val now = System.currentTimeMillis()
        dao.resolve(item.id, status, now)
        val siblings = dao.pendingForPath(item.path).filter { it.id != item.id }.map { it.id }
        if (siblings.isNotEmpty()) dao.deleteIds(siblings)
    }

    private fun Finding.toEntity(now: Long) = AppSuggestionEntity(
        dedupeKey = listOf(kind.name, action.wire, file.path, relatedPath ?: targetDir ?: "").joinToString("|"),
        kind = kind.name,
        action = action.wire,
        path = file.path,
        targetDir = targetDir,
        relatedPath = relatedPath,
        groupKey = groupKey,
        role = role?.name,
        reason = reason,
        sizeBytes = file.sizeBytes,
        createdAt = now
    )
}
