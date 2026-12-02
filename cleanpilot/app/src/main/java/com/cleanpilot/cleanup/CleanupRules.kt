package com.cleanpilot.cleanup

import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.Protection
import com.cleanpilot.core.VersionNames
import com.cleanpilot.data.db.FileEntity
import java.io.File
import java.util.concurrent.TimeUnit

enum class FindingKind {
    VERSION, DUPLICATE, LEFTOVER_APK, SCREEN_RECORDING, ADDON_MOVE, OLD_SCREENSHOT, HUGE, EMPTY, TEMP
}

enum class FindingAction(val wire: String) { TRASH("trash"), MOVE("move") }

enum class VersionRole { FINAL, OLDER, DUPLICATE }

data class Finding(
    val kind: FindingKind,
    val file: FileEntity,
    val reason: String,
    val action: FindingAction = FindingAction.TRASH,
    val targetDir: String? = null,
    val relatedPath: String? = null,
    val groupKey: String? = null,
    val role: VersionRole? = null
)

object CleanupRules {
    const val HUGE_BYTES = 100L * 1024 * 1024
    private val OLD_SCREENSHOT_MS = TimeUnit.DAYS.toMillis(30)
    private val OLD_RECORDING_MS = TimeUnit.DAYS.toMillis(14)
    private val OLD_APK_MS = TimeUnit.DAYS.toMillis(3)
    private val tempExtensions = setOf("tmp", "temp", "crdownload", "part", "partial", "download", "bak", "log")
    private val preferredRoots = listOf("DCIM", "Pictures", "Organized", "Documents", "Movies", "Music")

    fun analyze(files: List<FileEntity>, protection: Protection, now: Long = System.currentTimeMillis()): List<Finding> {
        val results = mutableListOf<Finding>()
        val claimed = mutableSetOf<String>()
        val trashable = files.filter { !it.keep && !protection.isProtected(it.path) }

        fun add(finding: Finding) {
            if (claimed.add(finding.file.path)) results += finding
        }

        files.filter { protection.isMinecraft(it.path) && !protection.isInAddonFolder(it.path) }
            .sortedBy { it.name.lowercase() }
            .forEach { file ->
                val dir = protection.addonTargetDir(file.path)
                results += Finding(
                    kind = FindingKind.ADDON_MOVE,
                    file = file,
                    reason = "Minecraft file, belongs in ${dir.name}",
                    action = FindingAction.MOVE,
                    targetDir = dir.absolutePath
                )
            }

        trashable.filter { it.sizeBytes == 0L }.forEach { add(Finding(FindingKind.EMPTY, it, "Empty file (0 bytes)")) }

        trashable.filter { it.name.substringAfterLast('.', "").lowercase() in tempExtensions || it.name.startsWith("~$") }
            .forEach { add(Finding(FindingKind.TEMP, it, "Temporary or unfinished download")) }

        versionFindings(files, protection).forEach(::add)

        files.filter { it.sizeBytes > 0 && it.hash != null && !protection.isProtected(it.path) && it.path !in claimed }
            .groupBy { it.hash!! to it.sizeBytes }
            .values
            .filter { it.size > 1 }
            .forEach { group ->
                val original = group.minWith(compareBy<FileEntity>({ rootRank(it.root) }, { it.modifiedAt }, { it.path.length }))
                group.filter { it.path != original.path && !it.keep }.forEach {
                    add(
                        Finding(
                            FindingKind.DUPLICATE, it,
                            "Exact copy of ${original.name} in ${File(original.path).parentFile?.name}",
                            relatedPath = original.path
                        )
                    )
                }
            }

        trashable.filter { it.name.endsWith(".apk", ignoreCase = true) && now - it.modifiedAt > OLD_APK_MS }
            .forEach { add(Finding(FindingKind.LEFTOVER_APK, it, "Installer file left behind")) }

        trashable.filter { isScreenRecording(it) && now - it.modifiedAt > OLD_RECORDING_MS }
            .forEach { add(Finding(FindingKind.SCREEN_RECORDING, it, "Screen recording older than 14 days")) }

        trashable.filter { isScreenshot(it) && now - it.modifiedAt > OLD_SCREENSHOT_MS }
            .forEach { add(Finding(FindingKind.OLD_SCREENSHOT, it, "Screenshot older than 30 days")) }

        trashable.filter { it.sizeBytes >= HUGE_BYTES }
            .forEach { add(Finding(FindingKind.HUGE, it, "Larger than 100 MB")) }

        return results
    }

    private fun versionFindings(files: List<FileEntity>, protection: Protection): List<Finding> {
        val parsed = files.filter { !protection.isProtected(it.path) && it.sizeBytes > 0 }
            .map { it to VersionNames.parse(it.name) }
        val groups = parsed.groupBy { (_, name) -> name.key + "\u0000" + name.extension }
            .values
            .filter { group -> group.size > 1 && group.any { it.second.hasMarker } }

        val results = mutableListOf<Finding>()
        val ranking = Comparator<Pair<FileEntity, com.cleanpilot.core.ParsedName>> { a, b ->
            VersionNames.compareVersions(a.second.version, b.second.version).takeIf { it != 0 }
                ?: a.first.modifiedAt.compareTo(b.first.modifiedAt).takeIf { it != 0 }
                ?: a.first.sizeBytes.compareTo(b.first.sizeBytes)
        }
        for (group in groups) {
            val final = group.maxWith(ranking)
            val groupKey = "v:" + final.second.key + "." + final.second.extension
            val finalName = final.first.name
            val base = final.second.displayBase
            val representatives = mutableListOf<Pair<FileEntity, com.cleanpilot.core.ParsedName>>()
            group.groupBy { it.first.hash ?: it.first.path }.values.forEach { same ->
                val keeper = if (final in same) final else same.maxWith(ranking)
                representatives += keeper
                same.filter { it !== keeper && !it.first.keep }.forEach { dup ->
                    results += Finding(
                        kind = FindingKind.VERSION,
                        file = dup.first,
                        reason = "Exact copy of ${keeper.first.name}, final is $finalName",
                        relatedPath = final.first.path,
                        groupKey = groupKey,
                        role = VersionRole.DUPLICATE
                    )
                }
            }
            representatives.filter { it !== final && !it.first.keep }.forEach { older ->
                results += Finding(
                    kind = FindingKind.VERSION,
                    file = older.first,
                    reason = "Older version of $base, final is $finalName",
                    relatedPath = final.first.path,
                    groupKey = groupKey,
                    role = VersionRole.OLDER
                )
            }
        }
        return results
    }

    private fun isScreenshot(file: FileEntity): Boolean {
        val path = file.path.lowercase()
        return file.mimeType?.startsWith("image/") == true &&
            (path.contains("/screenshots/") || file.name.lowercase().startsWith("screenshot"))
    }

    private fun isScreenRecording(file: FileEntity): Boolean {
        if (file.category != FileCategory.VIDEOS.name) return false
        val path = file.path.lowercase()
        val name = file.name.lowercase()
        return path.contains("/screenrecord") || path.contains("/screen recordings/") ||
            name.startsWith("screen_recording") || name.startsWith("screenrecord") || name.startsWith("screen-recording")
    }

    private fun rootRank(root: String): Int = preferredRoots.indexOf(root).let { if (it < 0) preferredRoots.size else it }

    fun findEmptyFolders(roots: List<File>): List<File> {
        val empty = LinkedHashSet<File>()
        for (root in roots) {
            root.walkBottomUp()
                .onEnter { it == root || !it.name.startsWith(".") }
                .filter { it.isDirectory && it != root && !it.name.startsWith(".") }
                .forEach { dir ->
                    val children = dir.listFiles() ?: return@forEach
                    if (children.all { it.isDirectory && it in empty }) empty += dir
                }
        }
        return empty.toList()
    }
}
