package com.cleanpilot

import android.content.Context
import com.cleanpilot.core.Permissions
import com.cleanpilot.core.Protection
import com.cleanpilot.core.Settings
import com.cleanpilot.data.FileIndex
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.remote.MetadataSync
import com.cleanpilot.data.remote.SuggestionRepository
import com.cleanpilot.data.remote.SupabaseProvider
import com.cleanpilot.organize.OperationJournal
import com.cleanpilot.organize.OrganizeExecutor
import com.cleanpilot.organize.OrganizePlanner
import com.cleanpilot.preview.PreviewController
import com.cleanpilot.scan.StorageScanner
import com.cleanpilot.suggest.SuggestionEngine
import com.cleanpilot.trash.TrashManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val settings = Settings(appContext)
    val permissions = Permissions(appContext)
    val protection = Protection(settings)
    val db = AppDatabase.create(appContext)
    val index = FileIndex(db)
    val supabase = SupabaseProvider()

    val trash = TrashManager(appContext, db, index, protection)
    val journal = OperationJournal(appContext, db, index, trash)
    val planner = OrganizePlanner(db, protection)
    val executor = OrganizeExecutor(appContext, index, journal, scope)
    val engine = SuggestionEngine(appContext, db, protection, trash, journal, index)
    val sync = MetadataSync(db, supabase, scope)
    val suggestions = SuggestionRepository(appContext, db, supabase, index, trash, journal, protection, scope)
    val preview = PreviewController()

    val scanner = StorageScanner(db, scope)

    fun scanAndSync() {
        scanner.start {
            engine.refresh()
            if (settings.uploadMetadata) sync.start()
        }
    }

    fun refreshSuggestions() {
        scope.launch {
            engine.refresh()
            if (settings.uploadMetadata) sync.start()
        }
    }

    fun syncSoon() {
        if (settings.uploadMetadata) sync.start()
    }
}
