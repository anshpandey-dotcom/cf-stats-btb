package com.cleanpilot.scan

import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.FileEntity
import com.cleanpilot.data.db.RemoteDeleteEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.yield
import java.io.File

data class ScanState(
    val running: Boolean = false,
    val currentRoot: String = "",
    val filesSeen: Int = 0,
    val bytesSeen: Long = 0,
    val hashed: Int = 0,
    val lastFinishedAt: Long? = null,
    val error: String? = null
)

class StorageScanner(private val db: AppDatabase, private val scope: CoroutineScope) {

    private val _state = MutableStateFlow(ScanState())
    val state: StateFlow<ScanState> = _state.asStateFlow()

    private var job: Job? = null

    fun start(onFinished: suspend () -> Unit = {}) {
        if (job?.isActive == true) return
        job = scope.launch(Dispatchers.IO) {
            _state.value = ScanState(running = true)
            runCatching { scanAll() }
                .onFailure { error -> _state.update { it.copy(error = error.message) } }
            _state.update { it.copy(running = false, lastFinishedAt = System.currentTimeMillis()) }
            onFinished()
        }
    }

    fun cancel() {
        job?.cancel()
        _state.update { it.copy(running = false) }
    }

    private suspend fun scanAll() {
        val scanId = System.currentTimeMillis()
        val trash = StoragePaths.trashDir
        val roots = StoragePaths.scanRoots()
        val visited = mutableSetOf<String>()
        for (root in roots) {
            val canonical = root.dir.canonicalPath
            if (!visited.add(canonical)) continue
            _state.update { it.copy(currentRoot = root.label) }
            scanRoot(root.label, root.dir, trash, scanId)
            removeStale(scanId, root.dir)
        }
    }

    private suspend fun scanRoot(label: String, dir: File, trash: File, scanId: Long) {
        val batch = ArrayList<FileEntity>(200)
        val walker = dir.walkTopDown().onEnter { entry ->
            entry == dir || (!entry.name.startsWith(".") && entry.absolutePath != trash.absolutePath)
        }
        for (file in walker) {
            currentCoroutineContext().ensureActive()
            if (!file.isFile || file.name.startsWith(".")) continue
            batch += toEntity(file, label, scanId)
            _state.update { it.copy(filesSeen = it.filesSeen + 1, bytesSeen = it.bytesSeen + file.length()) }
            if (batch.size >= 200) {
                db.files().upsert(batch.toList())
                batch.clear()
                yield()
            }
        }
        if (batch.isNotEmpty()) db.files().upsert(batch)
    }

    private suspend fun toEntity(file: File, root: String, scanId: Long): FileEntity {
        val existing = db.files().byPath(file.absolutePath)
        val size = file.length()
        val modified = file.lastModified()
        val unchanged = existing != null && existing.sizeBytes == size && existing.modifiedAt == modified
        val extension = file.extension
        val mime = FileCategory.mimeTypeOf(extension)
        val hash = if (unchanged && existing?.hash != null) existing.hash else {
            _state.update { it.copy(hashed = it.hashed + 1) }
            FileHasher.hash(file)
        }
        return FileEntity(
            path = file.absolutePath,
            name = file.name,
            sizeBytes = size,
            modifiedAt = modified,
            mimeType = mime,
            hash = hash,
            category = FileCategory.from(extension, mime).name,
            root = root,
            keep = existing?.keep ?: false,
            remoteId = existing?.remoteId,
            syncedAt = if (unchanged) existing?.syncedAt else null,
            scanId = scanId
        )
    }

    private suspend fun removeStale(scanId: Long, dir: File) {
        val stale = db.files().staleUnder(scanId, dir.absolutePath + File.separator)
        if (stale.isEmpty()) return
        db.remoteDeletes().insert(stale.mapNotNull { it.remoteId }.map { RemoteDeleteEntity(it) })
        stale.chunked(500).forEach { chunk -> db.files().deletePaths(chunk.map { it.path }) }
    }
}
