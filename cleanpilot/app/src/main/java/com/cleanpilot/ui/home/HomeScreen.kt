package com.cleanpilot.ui.home

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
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
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.Format
import com.cleanpilot.ui.components.categoryOf
import com.cleanpilot.ui.components.icon

@Composable
fun HomeScreen(container: AppContainer, onOpenSettings: () -> Unit) {
    val scan by container.scanner.state.collectAsState()
    val sync by container.sync.state.collectAsState()
    val count by container.db.files().count().collectAsState(initial = 0)
    val total by container.db.files().totalBytes().collectAsState(initial = 0L)
    val unsynced by container.db.files().unsyncedCount().collectAsState(initial = 0)
    val categories by container.db.files().categoryTotals().collectAsState(initial = emptyList())
    var upload by remember { mutableStateOf(container.settings.uploadMetadata) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                stringResource(R.string.app_name),
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f)
            )
            IconButton(onClick = onOpenSettings) {
                Icon(Icons.Filled.Settings, contentDescription = stringResource(R.string.settings_title))
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.home_indexed, count), style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.home_total_size, Format.bytes(total)), color = MaterialTheme.colorScheme.onSurfaceVariant)
                scan.lastFinishedAt?.let {
                    Text(stringResource(R.string.home_last_scan, Format.dateTime(it)), style = MaterialTheme.typography.bodySmall)
                }
                AnimatedVisibility(scan.running) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                        Text(stringResource(R.string.home_scanning, scan.currentRoot, scan.filesSeen, Format.bytes(scan.bytesSeen)))
                        Text(stringResource(R.string.home_hashed, scan.hashed), style = MaterialTheme.typography.bodySmall)
                    }
                }
                scan.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                if (scan.running) {
                    OutlinedButton(onClick = { container.scanner.cancel() }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Filled.Stop, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(stringResource(R.string.home_stop_scan))
                    }
                } else {
                    Button(onClick = { container.scanAndSync() }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Filled.Search, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(stringResource(if (count == 0) R.string.home_scan else R.string.home_rescan))
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.home_cloud_title), style = MaterialTheme.typography.titleMedium)
                        Text(
                            stringResource(R.string.home_cloud_body),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(checked = upload, onCheckedChange = {
                        upload = it
                        container.settings.uploadMetadata = it
                    })
                }
                Text(stringResource(R.string.home_cloud_pending, unsynced), style = MaterialTheme.typography.bodyMedium)
                if (sync.running) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    Text(stringResource(R.string.home_cloud_uploading, sync.uploaded))
                }
                sync.lastSyncedAt?.let {
                    Text(stringResource(R.string.home_cloud_last, Format.dateTime(it)), style = MaterialTheme.typography.bodySmall)
                }
                sync.error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                OutlinedButton(
                    onClick = { container.sync.start() },
                    enabled = upload && !sync.running && container.supabase.configured,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.CloudSync, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.home_cloud_sync_now))
                }
            }
        }

        if (categories.isNotEmpty()) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(stringResource(R.string.home_by_type), style = MaterialTheme.typography.titleMedium)
                    categories.forEach { item ->
                        val category = categoryOf(item.category)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(category.icon(), contentDescription = null, modifier = Modifier.size(22.dp))
                            Spacer(Modifier.width(12.dp))
                            Text(category.folderName, modifier = Modifier.weight(1f))
                            Text("${item.count}  •  ${Format.bytes(item.totalBytes)}", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}
