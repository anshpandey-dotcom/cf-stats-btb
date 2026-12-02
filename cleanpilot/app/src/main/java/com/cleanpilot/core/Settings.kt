package com.cleanpilot.core

import android.content.Context
import com.cleanpilot.organize.OrganizePlanner

class Settings(context: Context) {
    private val prefs = context.getSharedPreferences("cleanpilot", Context.MODE_PRIVATE)

    var autoPurgeTrash: Boolean
        get() = prefs.getBoolean("auto_purge_trash", true)
        set(value) = prefs.edit().putBoolean("auto_purge_trash", value).apply()

    var dryRun: Boolean
        get() = prefs.getBoolean("dry_run", true)
        set(value) = prefs.edit().putBoolean("dry_run", value).apply()

    var uploadMetadata: Boolean
        get() = prefs.getBoolean("upload_metadata", true)
        set(value) = prefs.edit().putBoolean("upload_metadata", value).apply()

    var organizeRoots: Set<String>
        get() = prefs.getStringSet("organize_roots", null) ?: OrganizePlanner.SAFE_DEFAULT_ROOTS
        set(value) = prefs.edit().putStringSet("organize_roots", value).apply()
}
