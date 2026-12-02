package com.cleanpilot.data

import com.cleanpilot.core.FileCategory
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.RemoteDeleteEntity
import java.io.File

class FileIndex(private val db: AppDatabase) {

    suspend fun onMoved(from: String, to: File) {
        val existing = db.files().byPath(from) ?: return
        db.files().deletePaths(listOf(from))
        val mime = FileCategory.mimeTypeOf(to.extension)
        db.files().upsert(
            listOf(
                existing.copy(
                    path = to.absolutePath,
                    name = to.name,
                    mimeType = mime,
                    category = FileCategory.from(to.extension, mime).name,
                    syncedAt = null
                )
            )
        )
    }

    suspend fun onRemoved(path: String) {
        val existing = db.files().byPath(path) ?: return
        db.files().deletePaths(listOf(path))
        existing.remoteId?.let { db.remoteDeletes().insert(listOf(RemoteDeleteEntity(it))) }
    }
}
