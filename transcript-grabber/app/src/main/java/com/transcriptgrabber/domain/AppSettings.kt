package com.transcriptgrabber.domain

enum class ThemeMode(val label: String) { SYSTEM("System"), LIGHT("Light"), DARK("Dark") }

data class AppSettings(
    val format: OutputFormat = OutputFormat.MD,
    val languageCode: String? = null,
    val allowAutoTranslate: Boolean = false,
    val delaySeconds: Float = 2f,
    val theme: ThemeMode = ThemeMode.SYSTEM
) {
    val language: LanguagePreference get() = LanguagePreference(languageCode, allowAutoTranslate)
}
