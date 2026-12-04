package com.transcriptgrabber.data.storage

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "jobs")
data class JobRecord(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val createdAt: Long,
    val title: String,
    val summary: String,
    val fileName: String,
    val fileUri: String?,
    val mimeType: String,
    val saved: Int,
    val failed: Int,
    val status: String
)

@Dao
interface JobDao {
    @Query("SELECT * FROM jobs ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<JobRecord>>

    @Insert
    suspend fun insert(record: JobRecord): Long

    @Update
    suspend fun update(record: JobRecord)

    @Query("SELECT * FROM jobs WHERE id = :id")
    suspend fun get(id: Long): JobRecord?

    @Query("DELETE FROM jobs WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM jobs")
    suspend fun clear()
}

@Database(entities = [JobRecord::class], version = 1, exportSchema = false)
abstract class HistoryDatabase : RoomDatabase() {
    abstract fun jobs(): JobDao

    companion object {
        fun create(context: Context): HistoryDatabase =
            Room.databaseBuilder(context, HistoryDatabase::class.java, "history.db")
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
    }
}
