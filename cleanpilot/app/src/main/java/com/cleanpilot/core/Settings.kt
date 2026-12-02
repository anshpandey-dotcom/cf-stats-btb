package com.cleanpilot.core

import android.content.Context
import com.cleanpilot.organize.OrganizePlanner
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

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

    var confirmUnopenedTrash: Boolean
        get() = prefs.getBoolean("confirm_unopened_trash", true)
        set(value) = prefs.edit().putBoolean("confirm_unopened_trash", value).apply()

    var addonSubfolders: Boolean
        get() = prefs.getBoolean("addon_subfolders", false)
        set(value) = prefs.edit().putBoolean("addon_subfolders", value).apply()

    private val _protectedExtensions = MutableStateFlow(loadProtected())
    val protectedExtensions: StateFlow<Set<String>> = _protectedExtensions.asStateFlow()

    private fun loadProtected(): Set<String> =
        Protection.MINECRAFT_EXTENSIONS + (prefs.getStringSet("protected_extra", null) ?: emptySet())

    fun addProtectedExtension(raw: String): Boolean {
        val ext = raw.trim().trimStart('.', '*').lowercase()
        if (ext.isEmpty() || !ext.all { it.isLetterOrDigit() }) return false
        val extra = (prefs.getStringSet("protected_extra", null) ?: emptySet()) + ext
        prefs.edit().putStringSet("protected_extra", extra).apply()
        _protectedExtensions.value = loadProtected()
        return true
    }

    fun removeProtectedExtension(ext: String) {
        if (ext in Protection.MINECRAFT_EXTENSIONS) return
        val extra = (prefs.getStringSet("protected_extra", null) ?: emptySet()) - ext
        prefs.edit().putStringSet("protected_extra", extra).apply()
        _protectedExtensions.value = loadProtected()
    }
}
