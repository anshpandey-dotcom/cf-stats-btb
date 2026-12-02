package com.cleanpilot.core

data class ParsedName(
    val key: String,
    val displayBase: String,
    val extension: String,
    val version: List<Int>,
    val hasMarker: Boolean
)

object VersionNames {
    private val copyIndex = Regex("""\s*\(\d+\)$""")
    private val copyWord = Regex("""[\s_\-]+copy(?:\s*\d+)?$""", RegexOption.IGNORE_CASE)
    private val versionTag = Regex("""[\s_\-]+v(\d+(?:[._]\d+)*)$""", RegexOption.IGNORE_CASE)
    private val stateTag = Regex("""[\s_\-]+(?:final|new|old|latest)$""", RegexOption.IGNORE_CASE)
    private val separators = Regex("""[\s_\-.]+""")

    fun parse(fileName: String): ParsedName {
        val dot = fileName.lastIndexOf('.')
        var extension = if (dot > 0) fileName.substring(dot + 1) else ""
        var stem = if (dot > 0) fileName.substring(0, dot) else fileName
        if (extension.isNotEmpty() && extension.all { it.isDigit() } && versionTag.containsMatchIn("$stem.$extension")) {
            stem = "$stem.$extension"
            extension = ""
        }
        var version = emptyList<Int>()
        var marker = false
        while (true) {
            val before = stem
            copyIndex.find(stem)?.let { stem = stem.substring(0, it.range.first); marker = true }
            copyWord.find(stem)?.takeIf { it.range.first > 0 }?.let { stem = stem.substring(0, it.range.first); marker = true }
            versionTag.find(stem)?.takeIf { it.range.first > 0 }?.let { match ->
                if (version.isEmpty()) version = match.groupValues[1].split('.', '_').mapNotNull { it.toIntOrNull() }
                stem = stem.substring(0, match.range.first)
                marker = true
            }
            stateTag.find(stem)?.takeIf { it.range.first > 0 }?.let { stem = stem.substring(0, it.range.first); marker = true }
            stem = stem.trimEnd(' ', '_', '-', '.')
            if (stem == before) break
        }
        val display = stem.ifBlank { fileName }
        val key = display.lowercase().replace(separators, " ").trim()
        return ParsedName(key, display, extension.lowercase(), version, marker)
    }

    fun compareVersions(a: List<Int>, b: List<Int>): Int {
        for (i in 0 until maxOf(a.size, b.size)) {
            val diff = a.getOrElse(i) { 0 }.compareTo(b.getOrElse(i) { 0 })
            if (diff != 0) return diff
        }
        return a.size.compareTo(b.size)
    }
}
