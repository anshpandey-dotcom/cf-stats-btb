package com.cleanpilot.core

import android.webkit.MimeTypeMap

enum class FileCategory(val folderName: String) {
    IMAGES("Images"),
    VIDEOS("Videos"),
    AUDIO("Audio"),
    DOCUMENTS("Documents"),
    APKS("APKs"),
    ARCHIVES("Archives"),
    OTHERS("Others");

    companion object {
        private val documentExtensions = setOf(
            "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "odt", "ods", "odp",
            "csv", "md", "epub", "json", "xml", "html", "htm"
        )
        private val archiveExtensions = setOf("zip", "rar", "7z", "tar", "gz", "bz2", "xz", "tgz")

        fun from(extension: String, mimeType: String?): FileCategory {
            val ext = extension.lowercase()
            return when {
                ext == "apk" || ext == "apks" || ext == "xapk" -> APKS
                ext in archiveExtensions -> ARCHIVES
                ext in documentExtensions -> DOCUMENTS
                mimeType == null -> OTHERS
                mimeType.startsWith("image/") -> IMAGES
                mimeType.startsWith("video/") -> VIDEOS
                mimeType.startsWith("audio/") -> AUDIO
                mimeType.startsWith("text/") -> DOCUMENTS
                else -> OTHERS
            }
        }

        fun mimeTypeOf(extension: String): String? =
            MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension.lowercase())
    }
}
