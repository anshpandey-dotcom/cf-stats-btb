package com.cleanpilot.core

import java.io.File

class ProtectedFileException(path: String) : IllegalStateException("${File(path).name} is a protected file and cannot be trashed")

class Protection(private val settings: Settings) {

    fun isProtected(path: String): Boolean = extensionOf(path) in settings.protectedExtensions.value

    fun isMinecraft(path: String): Boolean = extensionOf(path) in MINECRAFT_EXTENSIONS

    fun requireTrashable(path: String) {
        if (isProtected(path)) throw ProtectedFileException(path)
    }

    fun addonTargetDir(path: String): File {
        val base = StoragePaths.minecraftDir
        if (!settings.addonSubfolders) return base
        val parsed = VersionNames.parse(File(path).name)
        val folder = parsed.displayBase.replace(Regex("[\\\\/:*?\"<>|]"), "_").trim().ifEmpty { "Other" }
        return File(base, folder)
    }

    fun isInAddonFolder(path: String): Boolean = StoragePaths.isInside(File(path), StoragePaths.minecraftDir)

    companion object {
        val MINECRAFT_EXTENSIONS = setOf("mcaddon", "mcpack", "mcworld", "mctemplate")

        private fun extensionOf(path: String): String = path.substringAfterLast('/').substringAfterLast('.', "").lowercase()
    }
}
