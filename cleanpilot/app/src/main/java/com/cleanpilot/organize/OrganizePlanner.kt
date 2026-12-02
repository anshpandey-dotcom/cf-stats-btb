package com.cleanpilot.organize

import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.Protection
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.db.AppDatabase
import com.cleanpilot.data.db.FileEntity
import java.io.File

data class PlanItem(
    val sourcePath: String,
    val sizeBytes: Long,
    val category: FileCategory,
    val targetPath: String
) {
    val sourceName: String get() = File(sourcePath).name
    val targetName: String get() = File(targetPath).name
    val targetFolder: String get() = File(targetPath).parentFile?.name.orEmpty()
    val targetDisplay: String get() = targetPath.removePrefix(StoragePaths.root.absolutePath).trimStart('/')
}

class OrganizePlanner(private val db: AppDatabase, private val protection: Protection) {

    suspend fun plan(sourceRoots: Set<String>): List<PlanItem> {
        val base = StoragePaths.organizedDir
        val reserved = mutableSetOf<String>()
        return db.files().all()
            .asSequence()
            .filter { it.root in sourceRoots }
            .filter { !StoragePaths.isInside(File(it.path), base) && !protection.isInAddonFolder(it.path) }
            .filter { File(it.path).exists() }
            .sortedBy { it.path }
            .map { file -> toPlanItem(file, base, reserved) }
            .toList()
    }

    private fun toPlanItem(file: FileEntity, base: File, reserved: MutableSet<String>): PlanItem {
        val category = runCatching { FileCategory.valueOf(file.category) }.getOrDefault(FileCategory.OTHERS)
        val dir = if (protection.isMinecraft(file.path)) protection.addonTargetDir(file.path) else File(base, category.folderName)
        val target = reserveName(dir, file.name, reserved)
        return PlanItem(file.path, file.sizeBytes, category, target.absolutePath)
    }

    private fun reserveName(dir: File, name: String, reserved: MutableSet<String>): File {
        val dot = name.lastIndexOf('.')
        val stem = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var candidate = File(dir, name)
        var index = 1
        while (candidate.exists() || candidate.absolutePath in reserved) {
            candidate = File(dir, "$stem ($index)$ext")
            index++
        }
        reserved += candidate.absolutePath
        return candidate
    }

    companion object {
        val SAFE_DEFAULT_ROOTS = setOf("Download", "Documents", "Bluetooth")
        val ALL_ROOTS = listOf(
            "Download", "Documents", "Bluetooth", "Pictures", "DCIM", "Movies", "Music",
            "WhatsApp", "WhatsApp Business", "Telegram"
        )
    }
}
