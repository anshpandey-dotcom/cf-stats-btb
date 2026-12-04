package com.transcriptgrabber.data.storage

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

class OutputFile internal constructor(
    private val context: Context,
    val uri: Uri,
    val displayName: String,
    val mimeType: String
) {
    suspend fun append(text: String) = write(text, "wa")

    suspend fun rewrite(text: String) = write(text, "wt")

    private suspend fun write(text: String, mode: String) = withContext(Dispatchers.IO) {
        val stream = context.contentResolver.openOutputStream(uri, mode)
            ?: error("Cannot open $displayName for writing")
        stream.use { it.write(text.toByteArray(Charsets.UTF_8)) }
    }
}

class OutputFiles(private val context: Context) {
    val locationLabel: String
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            "Downloads/TranscriptGrabber"
        } else {
            "Android/data/${context.packageName}/files/Download"
        }

    suspend fun create(displayName: String, mimeType: String): OutputFile = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, displayName)
                put(MediaStore.Downloads.MIME_TYPE, mimeType)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/TranscriptGrabber")
            }
            val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: error("Could not create $displayName in Downloads")
            OutputFile(context, uri, displayName, mimeType)
        } else {
            val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir
            dir.mkdirs()
            val file = uniqueFile(dir, displayName)
            file.createNewFile()
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
            OutputFile(context, uri, file.name, mimeType)
        }
    }

    suspend fun delete(uri: Uri) = withContext(Dispatchers.IO) {
        runCatching { context.contentResolver.delete(uri, null, null) }
    }

    private fun uniqueFile(dir: File, name: String): File {
        var candidate = File(dir, name)
        var index = 2
        val base = name.substringBeforeLast('.')
        val ext = name.substringAfterLast('.', "")
        while (candidate.exists()) {
            candidate = File(dir, if (ext.isEmpty()) "$base ($index)" else "$base ($index).$ext")
            index++
        }
        return candidate
    }
}
