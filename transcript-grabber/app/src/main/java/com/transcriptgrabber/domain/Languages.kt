package com.transcriptgrabber.domain

import java.util.Locale

object Languages {
    val common: List<Pair<String, String>> = listOf(
        "en" to "English",
        "hi" to "Hindi",
        "es" to "Spanish",
        "pt" to "Portuguese",
        "ru" to "Russian",
        "zh" to "Chinese",
        "ar" to "Arabic",
        "fr" to "French",
        "de" to "German",
        "id" to "Indonesian",
        "ja" to "Japanese",
        "ko" to "Korean",
        "tr" to "Turkish"
    )

    fun base(code: String): String = code.substringBefore('-').substringBefore('_').lowercase(Locale.ROOT)

    fun sameLanguage(a: String, b: String): Boolean = base(a) == base(b)

    fun nameFor(code: String): String {
        common.firstOrNull { it.first.equals(code, ignoreCase = true) }?.let { return it.second }
        val locale = Locale.forLanguageTag(code.replace('_', '-'))
        val name = locale.getDisplayName(Locale.ENGLISH)
        return if (name.isBlank() || name.equals(code, ignoreCase = true)) code else name
    }
}
