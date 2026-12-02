package com.cleanpilot.core

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.ln
import kotlin.math.pow

object Format {
    private val units = arrayOf("B", "KB", "MB", "GB", "TB")

    fun bytes(size: Long): String {
        if (size < 1024) return "$size B"
        val exp = (ln(size.toDouble()) / ln(1024.0)).toInt().coerceAtMost(units.size - 1)
        return String.format(Locale.US, "%.1f %s", size / 1024.0.pow(exp), units[exp])
    }

    fun date(millis: Long): String =
        SimpleDateFormat("d MMM yyyy", Locale.getDefault()).format(Date(millis))

    fun dateTime(millis: Long): String =
        SimpleDateFormat("d MMM yyyy, HH:mm", Locale.getDefault()).format(Date(millis))
}
