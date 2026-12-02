package com.cleanpilot.data.remote

import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.FileEntity
import io.github.jan.supabase.postgrest.from
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant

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
