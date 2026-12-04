package com.transcriptgrabber.ui.history

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.transcriptgrabber.container
import com.transcriptgrabber.data.storage.JobRecord
import com.transcriptgrabber.ui.common.Actions
import com.transcriptgrabber.ui.common.EmptyState
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HistoryScreen() {
    val context = LocalContext.current
    val container = context.container
    val scope = rememberCoroutineScope()
    val records by remember { container.database.jobs().observeAll() }.collectAsState(initial = null)
    var pendingDelete by remember { mutableStateOf<JobRecord?>(null) }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(title = { Text("History") })
        val list = records
        when {
            list == null -> Unit
            list.isEmpty() -> EmptyState(Icons.Outlined.History, "No saved transcripts yet")
            else -> LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(list, key = { it.id }) { record ->
                    HistoryRow(
                        record = record,
                        onOpen = { record.fileUri?.let { Actions.openFile(context, Uri.parse(it), record.mimeType) } },
                        onShare = {
                            record.fileUri?.let { Actions.shareFile(context, Uri.parse(it), record.mimeType, record.fileName) }
                        },
                        onDelete = { pendingDelete = record }
                    )
                }
            }
        }
    }

    pendingDelete?.let { record ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            icon = { Icon(Icons.Outlined.DeleteOutline, null) },
            title = { Text("Delete this file?") },
            text = { Text("${record.fileName} will be removed from Downloads and from history.") },
            confirmButton = {
                TextButton(onClick = {
                    scope.launch {
                        record.fileUri?.let { container.outputFiles.delete(Uri.parse(it)) }
                        container.database.jobs().delete(record.id)
                    }
                    pendingDelete = null
                }) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { pendingDelete = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun HistoryRow(record: JobRecord, onOpen: () -> Unit, onShare: () -> Unit, onDelete: () -> Unit) {
    val date = remember(record.createdAt) {
        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(record.createdAt))
    }
    ElevatedCard(onClick = onOpen, shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Description, null, tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(record.title, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(date, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text(
                "${record.summary}\n${record.saved} saved, ${record.failed} failed, ${record.status}",
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(top = 8.dp)
            )
            Text(record.fileName, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                IconButton(onClick = onOpen) { Icon(Icons.Outlined.FolderOpen, contentDescription = "Open") }
                IconButton(onClick = onShare) { Icon(Icons.Outlined.Share, contentDescription = "Share") }
                IconButton(onClick = onDelete) { Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete") }
            }
        }
    }
}
