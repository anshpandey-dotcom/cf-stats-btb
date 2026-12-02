package com.cleanpilot.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.Format
import com.cleanpilot.core.Protection
import java.io.File

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(container: AppContainer, onBack: () -> Unit) {
    val settings = container.settings
    val protectedTypes by settings.protectedExtensions.collectAsState()
    val log by container.db.protectionLog().observeRecent().collectAsState(initial = emptyList())
    var confirmUnopened by remember { mutableStateOf(settings.confirmUnopenedTrash) }
    var dryRun by remember { mutableStateOf(settings.dryRun) }
    var subfolders by remember { mutableStateOf(settings.addonSubfolders) }
    var newType by remember { mutableStateOf("") }
    var invalid by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back)) }
                Text(stringResource(R.string.settings_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            }
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    ToggleRow(stringResource(R.string.settings_confirm_unopened), stringResource(R.string.settings_confirm_unopened_body), confirmUnopened) {
                        confirmUnopened = it
                        settings.confirmUnopenedTrash = it
                    }
                    ToggleRow(stringResource(R.string.organize_dry_run), stringResource(R.string.organize_dry_run_body), dryRun) {
                        dryRun = it
                        settings.dryRun = it
                    }
                    ToggleRow(stringResource(R.string.addon_subfolders), stringResource(R.string.addon_subfolders_body), subfolders) {
                        subfolders = it
                        settings.addonSubfolders = it
                        container.refreshSuggestions()
                    }
                }
            }
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.settings_protected_title), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.settings_protected_body), style = MaterialTheme.typography.bodySmall)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        protectedTypes.sorted().forEach { ext ->
                            val locked = ext in Protection.MINECRAFT_EXTENSIONS
                            InputChip(
                                selected = true,
                                onClick = { if (!locked) { settings.removeProtectedExtension(ext); container.refreshSuggestions() } },
                                label = { Text(".$ext") },
                                trailingIcon = {
                                    Icon(if (locked) Icons.Filled.Lock else Icons.Filled.Close, contentDescription = null)
                                }
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = newType,
                            onValueChange = {
                                newType = it
                                invalid = false
                            },
                            label = { Text(stringResource(R.string.settings_protected_add_hint)) },
                            isError = invalid,
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = {
                            if (settings.addProtectedExtension(newType)) {
                                newType = ""
                                container.refreshSuggestions()
                            } else {
                                invalid = true
                            }
                        }) { Text(stringResource(R.string.settings_add)) }
                    }
                }
            }
        }
        item {
            Text(stringResource(R.string.settings_blocked_title), style = MaterialTheme.typography.titleMedium)
            if (log.isEmpty()) Text(stringResource(R.string.settings_blocked_empty), style = MaterialTheme.typography.bodySmall)
        }
        items(log, key = { it.id }) { entry ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(File(entry.path).name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(entry.message, style = MaterialTheme.typography.bodySmall)
                    Text("${entry.source}  •  ${Format.dateTime(entry.createdAt)}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun ToggleRow(title: String, body: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(body, style = MaterialTheme.typography.bodySmall)
        }
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
