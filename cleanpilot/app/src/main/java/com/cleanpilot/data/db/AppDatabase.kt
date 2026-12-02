package com.cleanpilot.data.db

import android.content.Context
import androidx.room.AutoMigration
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        FileEntity::class,
        TrashEntity::class,
        JournalEntity::class,
        RemoteDeleteEntity::class,
        AppSuggestionEntity::class,
        ProtectionLogEntity::class
    ],
    version = 2,
    exportSchema = true,
    autoMigrations = [AutoMigration(from = 1, to = 2)]
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun files(): FileDao
    abstract fun trash(): TrashDao
    abstract fun journal(): JournalDao
    abstract fun remoteDeletes(): RemoteDeleteDao
    abstract fun appSuggestions(): AppSuggestionDao
    abstract fun protectionLog(): ProtectionLogDao

    companion object {
        fun create(context: Context): AppDatabase =
            Room.databaseBuilder(context, AppDatabase::class.java, "cleanpilot.db").build()
    }
}
