package com.transcriptgrabber.data.storage

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.transcriptgrabber.domain.AppSettings
import com.transcriptgrabber.domain.OutputFormat
import com.transcriptgrabber.domain.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "settings")

class SettingsStore(private val context: Context) {
    private object Keys {
        val format = stringPreferencesKey("format")
        val language = stringPreferencesKey("language")
        val translate = booleanPreferencesKey("allow_translate")
        val delay = floatPreferencesKey("delay_seconds")
        val theme = stringPreferencesKey("theme")
    }

    val settings: Flow<AppSettings> = context.dataStore.data.map(::read)

    private fun read(prefs: Preferences) = AppSettings(
        format = prefs[Keys.format]?.let { runCatching { OutputFormat.valueOf(it) }.getOrNull() } ?: OutputFormat.MD,
        languageCode = prefs[Keys.language]?.takeIf { it.isNotBlank() },
        allowAutoTranslate = prefs[Keys.translate] ?: false,
        delaySeconds = prefs[Keys.delay] ?: 2f,
        theme = prefs[Keys.theme]?.let { runCatching { ThemeMode.valueOf(it) }.getOrNull() } ?: ThemeMode.SYSTEM
    )

    suspend fun update(transform: (AppSettings) -> AppSettings) {
        context.dataStore.edit { prefs ->
            val next = transform(read(prefs))
            prefs[Keys.format] = next.format.name
            prefs[Keys.language] = next.languageCode.orEmpty()
            prefs[Keys.translate] = next.allowAutoTranslate
            prefs[Keys.delay] = next.delaySeconds
            prefs[Keys.theme] = next.theme.name
        }
    }
}
