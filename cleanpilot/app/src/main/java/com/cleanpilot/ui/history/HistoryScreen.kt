package com.cleanpilot.ui.history

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.Format
import com.cleanpilot.data.db.JournalEntity
import com.cleanpilot.data.db.RunSummary
import kotlinx.coroutines.launch
import java.io.File

@Composable
fun HistoryScreen(container: AppContainer, onBack: () -> Unit) {
    val runs by container.journal.runs.collectAsState(initial = emptyList())
    var expanded by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    fun toast(done: Int, failed: Int) {
        val text = context.getString(R.string.history_undo_result, done, failed)
        Toast.makeText(context, text, Toast.LENGTH_SHORT).show()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back)) }
                Text(stringResource(R.string.history_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            }
        }
        if (runs.isEmpty()) item { Text(stringResource(R.string.history_empty)) }
        items(runs, key = { it.runId }) { run ->
            RunCard(
                run = run,
                expanded = expanded == run.runId,
                container = container,
                onToggle = { expanded = if (expanded == run.runId) null else run.runId },
                onUndoRun = {
                    scope.launch {
                        val (done, failed) = container.journal.undoRun(run.runId)
                        toast(done, failed)
                    }
                },
                onUndoEntry = { entry ->
                    scope.launch {
                        val ok = container.journal.undoEntry(entry.id)
                        toast(if (ok) 1 else 0, if (ok) 0 else 1)
                    }
                }
            )
        }
    }
}

@Composable
private fun RunCard(
    run: RunSummary,
    expanded: Boolean,
    container: AppContainer,
    onToggle: () -> Unit,
    onUndoRun: () -> Unit,
    onUndoEntry: (JournalEntity) -> Unit
) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.clickable(onClick = onToggle), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(run.runLabel, style = MaterialTheme.typography.titleMedium)
                    Text(
                        stringResource(R.string.history_run_stats, Format.dateTime(run.startedAt), run.total, run.undoneCount),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                if (run.undoneCount < run.total) {
                    TextButton(onClick = onUndoRun) { Text(stringResource(R.string.history_undo_run)) }
                }
            }
            if (expanded) {
                val entries by container.journal.entries(run.runId).collectAsState(initial = emptyList())
                entries.forEach { entry ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                File(entry.fromPath).name,
                                style = MaterialTheme.typography.bodyMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                textDecoration = if (entry.undone) TextDecoration.LineThrough else null
                            )
                            Text(
                                "${entry.op.lowercase()} → ${File(entry.toPath).parentFile?.name}/${File(entry.toPath).name}",
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        if (!entry.undone) {
                            IconButton(onClick = { onUndoEntry(entry) }) {
                                Icon(Icons.AutoMirrored.Filled.Undo, contentDescription = stringResource(R.string.undo))
                            }
                        }
                    }
                }
            }
        }
    }
}
