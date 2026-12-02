package com.cleanpilot.core

import android.content.Context
import android.media.MediaScannerConnection
import java.io.File
import java.io.IOException

object FileOps {

    fun uniqueTarget(dir: File, name: String): File {
        var candidate = File(dir, name)
        if (!candidate.exists()) return candidate
        val dot = name.lastIndexOf('.')
        val base = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var index = 1
        while (candidate.exists()) {
            candidate = File(dir, "$base ($index)$ext")
            index++
        }
        return candidate
    }

    fun move(source: File, target: File) {
        if (!source.exists()) throw IOException("Missing source: ${source.path}")
        if (target.exists()) throw IOException("Target already exists: ${target.path}")
        target.parentFile?.mkdirs()
        if (source.renameTo(target)) return
        source.inputStream().use { input ->
            target.outputStream().use { output -> input.copyTo(output, 256 * 1024) }
        }
        if (target.length() != source.length()) {
            target.delete()
            throw IOException("Copy verification failed for ${source.path}")
        }
        target.setLastModified(source.lastModified())
        if (!source.delete()) {
            target.delete()
            throw IOException("Could not remove original ${source.path}")
        }
    }

    fun notifyMediaStore(context: Context, vararg paths: String) {
        MediaScannerConnection.scanFile(context, paths, null, null)
    }
}
