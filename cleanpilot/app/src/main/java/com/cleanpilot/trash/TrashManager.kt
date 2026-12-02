package com.cleanpilot.trash

import android.content.Context
import com.cleanpilot.core.FileOps
import com.cleanpilot.core.Protection
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.TrashEntity
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext

class TrashManager(
    private val context: Context,
    private val db: AppDatabase,
    private val index: FileIndex,
    private val protection: Protection
) {
    val items: Flow<List<TrashEntity>> = db.trash().observeAll()

    private fun ensureTrashDir(): File {
        val dir = StoragePaths.trashDir
        if (!dir.exists()) dir.mkdirs()
        val noMedia = File(dir, ".nomedia")
        if (!noMedia.exists()) runCatching { noMedia.createNewFile() }
        return dir
    }

    suspend fun moveToTrash(path: String, reason: String): TrashEntity = withContext(Dispatchers.IO) {
        protection.requireTrashable(path)
        val source = File(path)
        val dir = ensureTrashDir()
        val target = FileOps.uniqueTarget(dir, "${System.currentTimeMillis()}_${source.name}")
        val size = source.length()
        FileOps.move(source, target)
        index.onRemoved(path)
        FileOps.notifyMediaStore(context, path)
        val entity = TrashEntity(
            originalPath = path,
            trashPath = target.absolutePath,
            name = source.name,
            sizeBytes = size,
            trashedAt = System.currentTimeMillis(),
            reason = reason
        )
        entity.copy(id = db.trash().insert(entity))
    }

    suspend fun restore(id: Long): File? = withContext(Dispatchers.IO) {
        val item = db.trash().byId(id) ?: return@withContext null
        val source = File(item.trashPath)
        if (!source.exists()) {
            db.trash().delete(id)
            return@withContext null
        }
        val original = File(item.originalPath)
        val parent = original.parentFile ?: StoragePaths.root
        val target = if (original.exists()) FileOps.uniqueTarget(parent, original.name) else original
        FileOps.move(source, target)
        db.trash().delete(id)
        FileOps.notifyMediaStore(context, target.absolutePath)
        target
    }

    suspend fun deleteForever(ids: Collection<Long>): Int = withContext(Dispatchers.IO) {
        var removed = 0
        for (id in ids) {
            val item = db.trash().byId(id) ?: continue
            if (protection.isProtected(item.name)) continue
            val file = File(item.trashPath)
            if (!file.exists() || file.delete()) {
                db.trash().delete(id)
                removed++
            }
        }
        removed
    }

    suspend fun emptyAll(): Int = deleteForever(db.trash().all().map { it.id })

    suspend fun purgeExpired(days: Long = RETENTION_DAYS): Int {
        val cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(days)
        return deleteForever(db.trash().olderThan(cutoff).map { it.id })
    }

    fun isProtected(item: TrashEntity): Boolean = protection.isProtected(item.name)

    companion object {
        const val RETENTION_DAYS = 30L
    }
}
