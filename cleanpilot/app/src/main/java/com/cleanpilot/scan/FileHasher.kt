package com.cleanpilot.scan

import java.io.File
import java.io.RandomAccessFile
import java.security.MessageDigest

object FileHasher {
    private const val SAMPLE = 1024 * 1024

    fun hash(file: File): String? = runCatching {
        val digest = MessageDigest.getInstance("SHA-256")
        val length = file.length()
        digest.update(length.toString().toByteArray())
        RandomAccessFile(file, "r").use { raf ->
            val buffer = ByteArray(64 * 1024)
            if (length <= SAMPLE * 2L) {
                readInto(raf, 0, length, buffer, digest)
            } else {
                readInto(raf, 0, SAMPLE.toLong(), buffer, digest)
                readInto(raf, length / 2 - SAMPLE / 2, SAMPLE.toLong(), buffer, digest)
                readInto(raf, length - SAMPLE, SAMPLE.toLong(), buffer, digest)
            }
        }
        digest.digest().joinToString("") { "%02x".format(it) }
    }.getOrNull()

    private fun readInto(raf: RandomAccessFile, start: Long, count: Long, buffer: ByteArray, digest: MessageDigest) {
        raf.seek(start)
        var remaining = count
        while (remaining > 0) {
            val read = raf.read(buffer, 0, minOf(buffer.size.toLong(), remaining).toInt())
            if (read <= 0) break
            digest.update(buffer, 0, read)
            remaining -= read
        }
    }
}
