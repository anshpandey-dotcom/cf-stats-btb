package com.cleanpilot.data.remote

import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.FileEntity
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Columns
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SyncState(
    val running: Boolean = false,
    val uploaded: Int = 0,
    val removed: Int = 0,
    val lastSyncedAt: Long? = null,
    val error: String? = null
)

class MetadataSync(
    private val db: AppDatabase,
    private val supabase: SupabaseProvider,
    private val scope: CoroutineScope
) {
    private val _state = MutableStateFlow(SyncState())
    val state: StateFlow<SyncState> = _state.asStateFlow()
    private var job: Job? = null

    fun start() {
        if (!supabase.configured || job?.isActive == true) return
        job = scope.launch(Dispatchers.IO) {
            _state.update { it.copy(running = true, uploaded = 0, removed = 0, error = null) }
            val result = runCatching {
                supabase.ensureSignedIn()
                pushDeletes()
                pushFiles()
                pushSuggestions()
            }
            _state.update {
                it.copy(
                    running = false,
                    lastSyncedAt = if (result.isSuccess) System.currentTimeMillis() else it.lastSyncedAt,
                    error = result.exceptionOrNull()?.let(::describe)
                )
            }
        }
    }

    private suspend fun pushDeletes() {
        val table = supabase.client.from(TABLE)
        while (true) {
            val pending = db.remoteDeletes().pending(BATCH)
            if (pending.isEmpty()) return
            val ids = pending.map { it.remoteId }
            table.delete { filter { isIn("id", ids) } }
            db.remoteDeletes().clear(ids)
            _state.update { it.copy(removed = it.removed + ids.size) }
        }
    }

    private suspend fun pushFiles() {
        val table = supabase.client.from(TABLE)
        val maxRounds = db.files().unsyncedTotal() / BATCH + 2
        repeat(maxRounds) {
            val batch = db.files().unsynced(BATCH)
            if (batch.isEmpty()) return
            val now = Instant.now().toString()
            val (existing, fresh) = batch.partition { it.remoteId != null }
            val returned = mutableListOf<FileIdRow>()
            if (fresh.isNotEmpty()) {
                returned += table.upsert(fresh.map { it.toNewRow(now) }) {
                    onConflict = "user_id,path"
                    select()
                }.decodeList<FileIdRow>()
            }
            if (existing.isNotEmpty()) {
                returned += table.upsert(existing.map { it.toExistingRow(now) }) {
                    onConflict = "id"
                    select()
                }.decodeList<FileIdRow>()
            }
            val syncedAt = System.currentTimeMillis()
            val byPath = returned.associateBy { it.path }
            for (file in batch) {
                val id = byPath[file.path]?.id ?: file.remoteId ?: continue
                db.files().markSynced(file.path, id, syncedAt)
            }
            _state.update { it.copy(uploaded = it.uploaded + batch.size) }
            if (returned.isEmpty()) return
        }
    }

    private suspend fun pushSuggestions() {
        val table = supabase.client.from(SUGGESTIONS)
        val dao = db.appSuggestions()
        val root = StoragePaths.root.absolutePath
        for (round in 0 until MAX_SUGGESTION_ROUNDS) {
            val dirty = dao.dirty(BATCH)
            if (dirty.isEmpty()) break
            val now = Instant.now().toString()
            val (pending, resolved) = dirty.partition { it.status == "pending" }
            val rows = pending.mapNotNull { item ->
                val fileId = db.files().byPath(item.path)?.remoteId ?: return@mapNotNull null
                AppSuggestionRow(
                    fileId = fileId,
                    action = item.action,
                    targetFolder = item.targetDir?.removePrefix(root)?.trimStart('/'),
                    reason = item.reason,
                    status = "pending",
                    source = "app",
                    kind = item.kind,
                    groupKey = item.groupKey,
                    relatedPath = item.relatedPath,
                    sizeBytes = item.sizeBytes,
                    dedupeKey = item.dedupeKey
                )
            }
            if (rows.isNotEmpty()) {
                table.upsert(rows) { onConflict = "user_id,dedupe_key" }
            }
            resolved.groupBy { it.status }.forEach { (status, items) ->
                items.map { it.dedupeKey }.chunked(100).forEach { keys ->
                    table.update(SuggestionStatusPatch(status, now)) {
                        filter {
                            eq("source", "app")
                            isIn("dedupe_key", keys)
                        }
                    }
                }
            }
            dao.markClean(dirty.map { it.id })
        }
        val localKeys = dao.pending().mapTo(HashSet()) { it.dedupeKey }
        val remoteKeys = table.select(Columns.list("dedupe_key")) {
            filter {
                eq("source", "app")
                eq("status", "pending")
            }
        }.decodeList<DedupeKeyRow>().map { it.dedupeKey }
        remoteKeys.filter { it !in localKeys }.chunked(100).forEach { keys ->
            table.delete {
                filter {
                    eq("source", "app")
                    isIn("dedupe_key", keys)
                }
            }
        }
    }

    private fun FileEntity.toNewRow(now: String) = NewFileRow(
        path = path,
        name = name,
        sizeBytes = sizeBytes,
        modifiedAt = Instant.ofEpochMilli(modifiedAt).toString(),
        mimeType = mimeType,
        hash = hash,
        category = category,
        root = root,
        updatedAt = now
    )

    private fun FileEntity.toExistingRow(now: String) = ExistingFileRow(
        id = remoteId!!,
        path = path,
        name = name,
        sizeBytes = sizeBytes,
        modifiedAt = Instant.ofEpochMilli(modifiedAt).toString(),
        mimeType = mimeType,
        hash = hash,
        category = category,
        root = root,
        updatedAt = now
    )

    companion object {
        private const val TABLE = "files_index"
        private const val SUGGESTIONS = "suggestions"
        private const val MAX_SUGGESTION_ROUNDS = 40
        private const val BATCH = 500

        fun describe(error: Throwable): String {
            val message = error.message.orEmpty()
            return when {
                message.contains("anonymous", ignoreCase = true) && message.contains("disabled", ignoreCase = true) ->
                    "Anonymous sign-ins are turned off in Supabase. Turn them on under Authentication > Sign In / Providers."
                message.isBlank() -> error::class.simpleName ?: "Unknown error"
                else -> message.lineSequence().first().take(200)
            }
        }
    }
}
