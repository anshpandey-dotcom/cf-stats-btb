package com.cleanpilot.data.remote

import android.content.Context
import com.cleanpilot.core.FileOps
import com.cleanpilot.core.ProtectedFileException
import com.cleanpilot.core.Protection
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.FileEntity
import com.cleanpilot.data.db.ProtectionLogEntity
import com.cleanpilot.organize.JournalOp
import com.cleanpilot.organize.OperationJournal
import com.cleanpilot.trash.TrashManager
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.realtime.PostgresAction
import io.github.jan.supabase.realtime.RealtimeChannel
import io.github.jan.supabase.realtime.channel
import io.github.jan.supabase.realtime.decodeRecord
import io.github.jan.supabase.realtime.postgresChangeFlow
import java.io.File
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class SuggestionCard(
    val row: SuggestionRow,
    val file: FileEntity?
)

data class SuggestionFeed(
    val connected: Boolean = false,
    val cards: List<SuggestionCard> = emptyList(),
    val error: String? = null
)

class SuggestionRepository(
    private val context: Context,
    private val db: AppDatabase,
    private val supabase: SupabaseProvider,
    private val index: FileIndex,
    private val trash: TrashManager,
    private val journal: OperationJournal,
    private val protection: Protection,
        private val scope: CoroutineScope
) {
    private val _feed = MutableStateFlow(SuggestionFeed())
    val feed: StateFlow<SuggestionFeed> = _feed.asStateFlow()
    private var channel: RealtimeChannel? = null

    fun connect() {
        if (!supabase.configured || channel != null) return
        scope.launch(Dispatchers.IO) {
            runCatching {
                supabase.ensureSignedIn()
                val newChannel = supabase.client.channel("suggestions-feed")
                newChannel.postgresChangeFlow<PostgresAction>(schema = "public") { table = TABLE }
                    .onEach { action -> handle(action) }
                    .launchIn(scope)
                newChannel.subscribe()
                channel = newChannel
                _feed.update { it.copy(connected = true, error = null) }
                refresh()
            }.onFailure { error ->
                _feed.update { it.copy(connected = false, error = MetadataSync.describe(error)) }
            }
        }
    }

    fun refresh() {
        scope.launch(Dispatchers.IO) {
            runCatching {
                supabase.ensureSignedIn()
                supabase.client.from(TABLE).select {
                    filter {
                        eq("status", "pending")
                        eq("source", "claude")
                    }
                }.decodeList<SuggestionRow>()
            }.onSuccess { rows ->
                val cards = rows.sortedBy { it.id }
                    .map { SuggestionCard(it, db.files().byRemoteId(it.fileId)) }
                    .filter { admit(it) }
                _feed.update { it.copy(cards = cards, error = null) }
            }.onFailure { error ->
                _feed.update { it.copy(error = MetadataSync.describe(error)) }
            }
        }
    }

    private suspend fun handle(action: PostgresAction) {
        when (action) {
            is PostgresAction.Insert -> {
                val row = runCatching { action.decodeRecord<SuggestionRow>() }.getOrNull() ?: return
                if (row.status != "pending" || row.source == "app") return
                val card = SuggestionCard(row, db.files().byRemoteId(row.fileId))
                if (!admit(card)) return
                _feed.update { feed -> feed.copy(cards = feed.cards.filter { it.row.id != row.id } + card) }
            }
            is PostgresAction.Update -> {
                val row = runCatching { action.decodeRecord<SuggestionRow>() }.getOrNull() ?: return
                if (row.status != "pending") {
                    _feed.update { feed -> feed.copy(cards = feed.cards.filter { it.row.id != row.id }) }
                }
            }
            is PostgresAction.Delete -> refresh()
            else -> Unit
        }
    }

    private suspend fun admit(card: SuggestionCard): Boolean {
        val file = card.file ?: return true
        if (card.row.action != "trash" || !protection.isProtected(file.path)) return true
        db.protectionLog().insert(
            ProtectionLogEntity(
                path = file.path,
                source = "claude",
                message = "Ignored Claude trash suggestion #${card.row.id}: ${card.row.reason.orEmpty()}",
                createdAt = System.currentTimeMillis()
            )
        )
        runCatching {
            supabase.client.from(TABLE).update(SuggestionStatusPatch("blocked", Instant.now().toString())) {
                filter { eq("id", card.row.id) }
            }
        }
        return false
    }

    suspend fun accept(card: SuggestionCard): Result<Unit> = withContext(Dispatchers.IO) { runCatching {
        val file = card.file ?: error("This file is not on the phone index any more")
        if (card.row.action == "trash") protection.requireTrashable(file.path)
        val runId = journal.newRunId()
        val label = "Claude suggestion #${card.row.id}"
        when (card.row.action) {
            "trash" -> {
                val item = trash.moveToTrash(file.path, card.row.reason ?: "Suggested by Claude")
                journal.record(runId, label, JournalOp.TRASH, file.path, item.trashPath, item.id)
            }
            "move" -> {
                val folder = card.row.targetFolder?.trim('/')?.takeIf { it.isNotBlank() } ?: error("No target folder")
                val dir = if (folder.startsWith(StoragePaths.root.absolutePath.trim('/'))) File("/$folder") else File(StoragePaths.root, folder)
                val target = FileOps.uniqueTarget(dir, file.name)
                FileOps.move(File(file.path), target)
                index.onMoved(file.path, target)
                journal.record(runId, label, JournalOp.MOVE, file.path, target.absolutePath)
                FileOps.notifyMediaStore(context, file.path, target.absolutePath)
            }
            "rename" -> {
                val wanted = card.row.newName?.let(::sanitizeName) ?: error("No new name")
                val source = File(file.path)
                val name = if (wanted.contains('.') || source.extension.isEmpty()) wanted else "$wanted.${source.extension}"
                val target = FileOps.uniqueTarget(source.parentFile!!, name)
                FileOps.move(source, target)
                index.onMoved(file.path, target)
                journal.record(runId, label, JournalOp.RENAME, file.path, target.absolutePath)
                FileOps.notifyMediaStore(context, file.path, target.absolutePath)
            }
            "keep" -> db.files().markKeep(listOf(file.path))
        }
        resolve(card, "applied")
    }.onFailure { error -> resolve(card, if (error is ProtectedFileException) "blocked" else "failed") } }

    suspend fun reject(card: SuggestionCard) {
        if (card.row.action == "trash") card.file?.let { db.files().markKeep(listOf(it.path)) }
        resolve(card, "rejected")
    }

    private suspend fun resolve(card: SuggestionCard, status: String) {
        _feed.update { feed -> feed.copy(cards = feed.cards.filter { it.row.id != card.row.id }) }
        runCatching {
            supabase.client.from(TABLE).update(SuggestionStatusPatch(status, Instant.now().toString())) {
                filter { eq("id", card.row.id) }
            }
        }
    }

    private fun sanitizeName(name: String): String =
        name.replace(Regex("[\\\\/:*?\"<>|]"), "_").trim().take(150)

    companion object {
        private const val TABLE = "suggestions"
    }
}
