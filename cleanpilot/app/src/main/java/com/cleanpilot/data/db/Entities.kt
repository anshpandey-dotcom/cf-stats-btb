package com.cleanpilot.data.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "files", indices = [Index("hash"), Index("category")])
data class FileEntity(
    @PrimaryKey val path: String,
    val name: String,
    val sizeBytes: Long,
    val modifiedAt: Long,
    val mimeType: String?,
    val hash: String?,
    val category: String,
    val root: String,
    val keep: Boolean = false,
    val remoteId: String? = null,
    val syncedAt: Long? = null,
    val scanId: Long = 0
)

@Entity(tableName = "trash")
data class TrashEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val originalPath: String,
    val trashPath: String,
    val name: String,
    val sizeBytes: Long,
    val trashedAt: Long,
    val reason: String
)

@Entity(tableName = "journal", indices = [Index("runId")])
data class JournalEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val runId: String,
    val runLabel: String,
    val op: String,
    val fromPath: String,
    val toPath: String,
    val createdAt: Long,
    val undone: Boolean = false,
    val trashId: Long? = null
)

@Entity(tableName = "remote_deletes")
data class RemoteDeleteEntity(
    @PrimaryKey val remoteId: String
)

data class RunSummary(
    val runId: String,
    val runLabel: String,
    val startedAt: Long,
    val total: Int,
    val undoneCount: Int
)

data class CategoryTotal(
    val category: String,
    val count: Int,
    val totalBytes: Long
)

@Entity(
    tableName = "app_suggestions",
    indices = [Index(value = ["dedupeKey"], unique = true), Index("status"), Index("kind")]
)
data class AppSuggestionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dedupeKey: String,
    val kind: String,
    val action: String,
    val path: String,
    val targetDir: String? = null,
    val relatedPath: String? = null,
    val groupKey: String? = null,
    val role: String? = null,
    val reason: String,
    val sizeBytes: Long,
    val status: String = "pending",
    val createdAt: Long,
    val resolvedAt: Long? = null,
    val remoteDirty: Boolean = true
)

@Entity(tableName = "protection_log")
data class ProtectionLogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val path: String,
    val source: String,
    val message: String,
    val createdAt: Long
)

data class KindTotal(
    val kind: String,
    val count: Int,
    val totalBytes: Long,
    val trashBytes: Long
)
