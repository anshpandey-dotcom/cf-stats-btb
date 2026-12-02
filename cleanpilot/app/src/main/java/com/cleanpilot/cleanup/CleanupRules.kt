package com.cleanpilot.cleanup

import com.cleanpilot.data.db.FileEntity
import java.io.File
import java.util.concurrent.TimeUnit

enum class FindingKind {
    DUPLICATE, HUGE, OLD_SCREENSHOT, LEFTOVER_APK, EMPTY, TEMP
}

data class Finding(
    val kind: FindingKind,
    val file: FileEntity,
    val reason: String
)

data class FindingGroup(
    val kind: FindingKind,
    val findings: List<Finding>
) {
    val totalBytes: Long get() = findings.sumOf { it.file.sizeBytes }
}

object CleanupRules {
    const val HUGE_BYTES = 100L * 1024 * 1024
    private val OLD_SCREENSHOT_MS = TimeUnit.DAYS.toMillis(30)
    private val OLD_APK_MS = TimeUnit.DAYS.toMillis(3)
    private val tempExtensions = setOf("tmp", "temp", "crdownload", "part", "partial", "download", "bak", "log")
    private val preferredRoots = listOf("DCIM", "Pictures", "Organized", "Documents", "Movies", "Music")

    fun analyze(files: List<FileEntity>, now: Long = System.currentTimeMillis()): List<FindingGroup> {
        val candidates = files.filter { !it.keep }
        val results = mutableListOf<Finding>()
        val claimed = mutableSetOf<String>()

        fun add(kind: FindingKind, file: FileEntity, reason: String) {
            if (claimed.add(file.path)) results += Finding(kind, file, reason)
        }

        candidates.filter { it.sizeBytes == 0L }.forEach { add(FindingKind.EMPTY, it, "Empty file (0 bytes)") }

        candidates.filter { it.name.substringAfterLast('.', "").lowercase() in tempExtensions || it.name.startsWith("~$") }
            .forEach { add(FindingKind.TEMP, it, "Temporary or unfinished download") }

        files.filter { it.sizeBytes > 0 && it.hash != null }
            .groupBy { it.hash!! to it.sizeBytes }
            .values
            .filter { it.size > 1 }
            .forEach { group ->
                val original = group.minWith(compareBy<FileEntity>({ rootRank(it.root) }, { it.modifiedAt }, { it.path.length }))
                group.filter { it.path != original.path && !it.keep }.forEach {
                    add(FindingKind.DUPLICATE, it, "Copy of ${original.name} in ${File(original.path).parentFile?.name}")
                }
            }

        candidates.filter { it.name.endsWith(".apk", ignoreCase = true) && now - it.modifiedAt > OLD_APK_MS }
            .forEach { add(FindingKind.LEFTOVER_APK, it, "Installer file left behind") }

        candidates.filter { isScreenshot(it) && now - it.modifiedAt > OLD_SCREENSHOT_MS }
            .forEach { add(FindingKind.OLD_SCREENSHOT, it, "Screenshot older than 30 days") }

        candidates.filter { it.sizeBytes >= HUGE_BYTES }
            .forEach { add(FindingKind.HUGE, it, "Larger than 100 MB") }

        return results.groupBy { it.kind }
            .map { (kind, list) -> FindingGroup(kind, list.sortedByDescending { it.file.sizeBytes }) }
            .sortedBy { it.kind.ordinal }
    }

    private fun isScreenshot(file: FileEntity): Boolean {
        val path = file.path.lowercase()
        return file.mimeType?.startsWith("image/") == true &&
            (path.contains("/screenshots/") || file.name.lowercase().startsWith("screenshot"))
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
