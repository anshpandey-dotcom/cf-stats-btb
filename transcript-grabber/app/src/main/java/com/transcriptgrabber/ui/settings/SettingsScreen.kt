package com.transcriptgrabber.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BugReport
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.PhoneAndroid
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.transcriptgrabber.container
import com.transcriptgrabber.domain.AppSettings
import com.transcriptgrabber.domain.ThemeMode
import com.transcriptgrabber.ui.common.FormatSelector
import com.transcriptgrabber.ui.common.LabeledSwitch
import com.transcriptgrabber.ui.common.LanguagePicker
import com.transcriptgrabber.ui.common.SectionCard
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(onOpenDebug: () -> Unit) {
    val context = LocalContext.current
    val container = context.container
    val scope = rememberCoroutineScope()
    val settings by container.settings.settings.collectAsState(initial = AppSettings())
    var confirmClear by remember { mutableStateOf(false) }
    fun update(transform: (AppSettings) -> AppSettings) {
        scope.launch { container.settings.update(transform) }
    }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(title = { Text("Settings") })
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            SectionCard(title = "Default file format", icon = Icons.Outlined.Description) {
                FormatSelector(settings.format) { format -> update { it.copy(format = format) } }
            }
            SectionCard(title = "Default language", icon = Icons.Outlined.Translate) {
                LanguagePicker(settings.languageCode, onChange = { code -> update { it.copy(languageCode = code) } })
                LabeledSwitch(
                    label = "Allow auto-translate if missing",
                    checked = settings.allowAutoTranslate,
                    onChange = { value -> update { it.copy(allowAutoTranslate = value) } }
                )
            }
            SectionCard(title = "Delay between requests", icon = Icons.Outlined.Schedule) {
                Text(
                    "${"%.1f".format(settings.delaySeconds)} s, with random jitter. Higher is safer for big channels.",
                    style = MaterialTheme.typography.bodyMedium
                )
                Slider(
                    value = settings.delaySeconds,
                    onValueChange = { value -> update { it.copy(delaySeconds = (value * 2).roundToInt() / 2f) } },
                    valueRange = 0.5f..10f,
                    steps = 18
                )
            }
            SectionCard(title = "Theme", icon = Icons.Outlined.Palette) {
                val modes = listOf(
                    ThemeMode.SYSTEM to Icons.Outlined.PhoneAndroid,
                    ThemeMode.LIGHT to Icons.Outlined.LightMode,
                    ThemeMode.DARK to Icons.Outlined.DarkMode
                )
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                    modes.forEachIndexed { index, (mode, icon) ->
                        SegmentedButton(
                            selected = settings.theme == mode,
                            onClick = { update { it.copy(theme = mode) } },
                            shape = SegmentedButtonDefaults.itemShape(index, modes.size),
                            icon = { SegmentedButtonDefaults.Icon(settings.theme == mode) { Icon(icon, null, Modifier.size(18.dp)) } }
                        ) { Text(mode.label) }
                    }
                }
            }
            SectionCard {
                ListItem(
                    headlineContent = { Text("Files are saved to") },
                    supportingContent = { Text(container.outputFiles.locationLabel) },
                    leadingContent = { Icon(Icons.Outlined.Folder, null) }
                )
                ListItem(
                    headlineContent = { Text("Debug log") },
                    supportingContent = { Text("Requests, status codes and errors") },
                    leadingContent = { Icon(Icons.Outlined.BugReport, null) },
                    trailingContent = { Icon(Icons.Outlined.ChevronRight, null) },
                    modifier = Modifier.clickableRow(onOpenDebug)
                )
                ListItem(
                    headlineContent = { Text("Clear history") },
                    supportingContent = { Text("Removes the list. Files in Downloads stay.") },
                    leadingContent = { Icon(Icons.Outlined.DeleteSweep, null) },
                    modifier = Modifier.clickableRow { confirmClear = true }
                )
            }
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            icon = { Icon(Icons.Outlined.DeleteSweep, null) },
            title = { Text("Clear history?") },
            text = { Text("Saved files are kept in Downloads.") },
            confirmButton = {
                TextButton(onClick = {
                    scope.launch { container.database.jobs().clear() }
                    confirmClear = false
                }) { Text("Clear") }
            },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } }
        )
    }
}

private fun Modifier.clickableRow(onClick: () -> Unit): Modifier = fillMaxWidth().clickable(onClick = onClick)
