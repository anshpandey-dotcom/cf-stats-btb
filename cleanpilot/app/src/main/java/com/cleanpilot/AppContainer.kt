package com.cleanpilot

import android.content.Context
import com.cleanpilot.core.Permissions
import com.cleanpilot.core.Settings
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.remote.MetadataSync
import com.cleanpilot.data.remote.SuggestionRepository
import com.cleanpilot.data.remote.SupabaseProvider
import com.cleanpilot.organize.OperationJournal
import com.cleanpilot.organize.OrganizeExecutor
import com.cleanpilot.organize.OrganizePlanner
import com.cleanpilot.scan.StorageScanner
import com.cleanpilot.trash.TrashManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val settings = Settings(appContext)
    val permissions = Permissions(appContext)
    val db = AppDatabase.create(appContext)
    val index = FileIndex(db)
    val supabase = SupabaseProvider()

    val trash = TrashManager(appContext, db, index)
    val journal = OperationJournal(appContext, db, index, trash)
    val planner = OrganizePlanner(db)
    val executor = OrganizeExecutor(appContext, index, journal, scope)
    val sync = MetadataSync(db, supabase, scope)
    val suggestions = SuggestionRepository(appContext, db, supabase, index, trash, journal, scope)

    val scanner = StorageScanner(db, scope)

    fun scanAndSync() {
        scanner.start {
            if (settings.uploadMetadata) sync.start()
        }
    }
}
