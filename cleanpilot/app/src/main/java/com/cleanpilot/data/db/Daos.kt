package com.cleanpilot.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Dao
interface FileDao {
    @Upsert
    suspend fun upsert(files: List<FileEntity>)

    @Query("SELECT * FROM files WHERE path = :path")
    suspend fun byPath(path: String): FileEntity?

    @Query("SELECT * FROM files WHERE remoteId = :remoteId LIMIT 1")
    suspend fun byRemoteId(remoteId: String): FileEntity?

    @Query("SELECT * FROM files")
    suspend fun all(): List<FileEntity>

    @Query("SELECT * FROM files WHERE path IN (:paths)")
    suspend fun byPaths(paths: List<String>): List<FileEntity>

    @Query("SELECT * FROM files WHERE syncedAt IS NULL LIMIT :limit")
    suspend fun unsynced(limit: Int): List<FileEntity>

    @Query("SELECT COUNT(*) FROM files WHERE syncedAt IS NULL")
    fun unsyncedCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM files WHERE syncedAt IS NULL")
    suspend fun unsyncedTotal(): Int

    @Query("UPDATE files SET remoteId = :remoteId, syncedAt = :syncedAt WHERE path = :path")
    suspend fun markSynced(path: String, remoteId: String, syncedAt: Long)

    @Query("UPDATE files SET keep = 1 WHERE path IN (:paths)")
    suspend fun markKeep(paths: List<String>)

    @Query("SELECT * FROM files WHERE scanId != :scanId AND path LIKE :rootPrefix || '%'")
    suspend fun staleUnder(scanId: Long, rootPrefix: String): List<FileEntity>

    @Query("DELETE FROM files WHERE path IN (:paths)")
    suspend fun deletePaths(paths: List<String>)

    @Query("SELECT COUNT(*) FROM files")
    fun count(): Flow<Int>

    @Query("SELECT COALESCE(SUM(sizeBytes), 0) FROM files")
    fun totalBytes(): Flow<Long>

    @Query("SELECT category, COUNT(*) AS count, COALESCE(SUM(sizeBytes), 0) AS totalBytes FROM files GROUP BY category ORDER BY totalBytes DESC")
    fun categoryTotals(): Flow<List<CategoryTotal>>
}

@Dao
interface TrashDao {
    @Insert
    suspend fun insert(item: TrashEntity): Long

    @Query("SELECT * FROM trash ORDER BY trashedAt DESC")
    fun observeAll(): Flow<List<TrashEntity>>

    @Query("SELECT * FROM trash WHERE id = :id")
    suspend fun byId(id: Long): TrashEntity?

    @Query("SELECT * FROM trash")
    suspend fun all(): List<TrashEntity>

    @Query("SELECT * FROM trash WHERE trashedAt < :before")
    suspend fun olderThan(before: Long): List<TrashEntity>

    @Query("DELETE FROM trash WHERE id = :id")
    suspend fun delete(id: Long)
}

@Dao
interface JournalDao {
    @Insert
    suspend fun insert(entry: JournalEntity): Long

    @Query("SELECT * FROM journal WHERE runId = :runId ORDER BY id DESC")
    suspend fun forRun(runId: String): List<JournalEntity>

    @Query("SELECT * FROM journal WHERE runId = :runId ORDER BY id DESC")
    fun observeRun(runId: String): Flow<List<JournalEntity>>

    @Query("SELECT * FROM journal WHERE id = :id")
    suspend fun byId(id: Long): JournalEntity?

    @Query("UPDATE journal SET undone = 1 WHERE id = :id")
    suspend fun markUndone(id: Long)

    @Query(
        "SELECT runId, runLabel, MIN(createdAt) AS startedAt, COUNT(*) AS total, " +
            "SUM(CASE WHEN undone THEN 1 ELSE 0 END) AS undoneCount " +
            "FROM journal GROUP BY runId ORDER BY startedAt DESC"
    )
    fun observeRuns(): Flow<List<RunSummary>>

    @Query("SELECT runId FROM journal WHERE undone = 0 ORDER BY id DESC LIMIT 1")
    suspend fun lastActiveRunId(): String?
}

@Dao
interface RemoteDeleteDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(items: List<RemoteDeleteEntity>)

    @Query("SELECT * FROM remote_deletes LIMIT :limit")
    suspend fun pending(limit: Int): List<RemoteDeleteEntity>

    @Query("DELETE FROM remote_deletes WHERE remoteId IN (:ids)")
    suspend fun clear(ids: List<String>)
}

@Dao
interface AppSuggestionDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertIgnore(items: List<AppSuggestionEntity>): List<Long>

    @Query("SELECT * FROM app_suggestions WHERE status = 'pending'")
    suspend fun pending(): List<AppSuggestionEntity>

    @Query("SELECT * FROM app_suggestions WHERE status = 'pending' AND kind = :kind ORDER BY groupKey, sizeBytes DESC")
    fun observePendingKind(kind: String): Flow<List<AppSuggestionEntity>>

    @Query(
        "SELECT kind, COUNT(*) AS count, COALESCE(SUM(sizeBytes), 0) AS totalBytes, " +
            "COALESCE(SUM(CASE WHEN action = 'trash' THEN sizeBytes ELSE 0 END), 0) AS trashBytes " +
            "FROM app_suggestions WHERE status = 'pending' GROUP BY kind"
    )
    fun observeTotals(): Flow<List<KindTotal>>

    @Query("SELECT * FROM app_suggestions WHERE id = :id")
    suspend fun byId(id: Long): AppSuggestionEntity?

    @Query("UPDATE app_suggestions SET status = :status, resolvedAt = :at, remoteDirty = 1 WHERE id = :id")
    suspend fun resolve(id: Long, status: String, at: Long)

    @Query("DELETE FROM app_suggestions WHERE id IN (:ids)")
    suspend fun deleteIds(ids: List<Long>)

    @Query("SELECT * FROM app_suggestions WHERE remoteDirty = 1 LIMIT :limit")
    suspend fun dirty(limit: Int): List<AppSuggestionEntity>

    @Query("UPDATE app_suggestions SET remoteDirty = 0 WHERE id IN (:ids)")
    suspend fun markClean(ids: List<Long>)

    @Query("SELECT * FROM app_suggestions WHERE status = 'pending' AND path = :path")
    suspend fun pendingForPath(path: String): List<AppSuggestionEntity>
}

@Dao
interface ProtectionLogDao {
    @Insert
    suspend fun insert(entry: ProtectionLogEntity)

    @Query("SELECT * FROM protection_log ORDER BY createdAt DESC LIMIT 100")
    fun observeRecent(): Flow<List<ProtectionLogEntity>>
}
