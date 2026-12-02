package com.cleanpilot.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [FileEntity::class, TrashEntity::class, JournalEntity::class, RemoteDeleteEntity::class],
    version = 1,
    exportSchema = true
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun files(): FileDao
    abstract fun trash(): TrashDao
    abstract fun journal(): JournalDao
    abstract fun remoteDeletes(): RemoteDeleteDao

    companion object {
        fun create(context: Context): AppDatabase =
            Room.databaseBuilder(context, AppDatabase::class.java, "cleanpilot.db").build()
    }
}
