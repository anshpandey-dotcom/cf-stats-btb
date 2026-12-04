package com.transcriptgrabber.ui.progress

import android.net.Uri
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.transcriptgrabber.container
import com.transcriptgrabber.domain.Durations
import com.transcriptgrabber.domain.JobPhase
import com.transcriptgrabber.domain.JobProgress
import com.transcriptgrabber.domain.JobResultItem
import com.transcriptgrabber.ui.common.Actions
import com.transcriptgrabber.ui.common.EmptyState
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProgressScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val controller = context.container.jobController
    val progress by controller.progress.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    val results = remember(progress.results, query) {
        val q = query.trim()
        progress.results
            .filter { q.isEmpty() || it.title.contains(q, true) || it.transcript?.plainText()?.contains(q, true) == true }
            .sortedWith(compareBy({ it.sourceTitle }, { it.position }))
    }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text("Job progress") },
            navigationIcon = {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back") }
            }
        )
        if (progress.phase == JobPhase.IDLE && progress.results.isEmpty()) {
            EmptyState(Icons.Outlined.Inbox, "No job yet. Paste a channel or several links on Home.")
            return
        }
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            item { StatusCard(progress, onPause = controller::pause, onResume = controller::resume, onStop = controller::stop) }
            if (progress.files.isNotEmpty()) {
                items(progress.files, key = { "file-" + it.uri }) { file ->
                    Card(shape = MaterialTheme.shapes.large) {
                        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.FolderOpen, null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(file.name, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text(context.container.outputFiles.locationLabel, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            IconButton(onClick = { Actions.openFile(context, Uri.parse(file.uri), file.mimeType) }) {
                                Icon(Icons.Outlined.FolderOpen, contentDescription = "Open file")
                            }
                            IconButton(onClick = { Actions.shareFile(context, Uri.parse(file.uri), file.mimeType, file.name) }) {
                                Icon(Icons.Outlined.Share, contentDescription = "Share file")
                            }
                        }
                    }
                }
            }
            if (progress.results.isNotEmpty()) {
                item {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        leadingIcon = { Icon(Icons.Outlined.Search, null) },
                        placeholder = { Text("Search in results") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = MaterialTheme.shapes.medium
                    )
                }
                item {
                    Text(
                        "Tap a card to expand. Long-press to copy its transcript.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            items(results, key = { it.sourceTitle + "#" + it.position + it.videoId + (it.failure != null) }) { item ->
                ResultCard(item)
            }
        }
    }
}

@Composable
private fun StatusCard(progress: JobProgress, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(progress.cooldownUntil) {
        while (progress.cooldownUntil != null) {
            now = System.currentTimeMillis()
            delay(1000)
        }
    }
    val warning = progress.phase == JobPhase.BLOCKED || progress.phase == JobPhase.COOLING_DOWN
    ElevatedCard(
        shape = MaterialTheme.shapes.large,
        colors = if (warning) {
            CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
        } else {
            CardDefaults.elevatedCardColors()
        }
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    when {
                        warning -> Icons.Outlined.Warning
                        progress.phase == JobPhase.FINISHED -> Icons.Outlined.CheckCircle
                        else -> Icons.Outlined.HourglassTop
                    },
                    null,
                    tint = MaterialTheme.colorScheme.primary
                )
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(progress.phase.label, style = MaterialTheme.typography.titleMedium)
                    Text(progress.sourceTitle, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                if (progress.sourceCount > 1) {
                    Text("${progress.sourceIndex + 1}/${progress.sourceCount}", style = MaterialTheme.typography.labelLarge)
                }
            }
            if (progress.phase.isActive) {
                val fraction = progress.fraction
                if (fraction != null) {
                    LinearProgressIndicator(progress = { fraction }, modifier = Modifier.fillMaxWidth())
                } else {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Stat(Icons.Outlined.CheckCircle, "${progress.done} done")
                Stat(Icons.Outlined.ErrorOutline, "${progress.failed} failed")
                progress.total?.let { Stat(Icons.Outlined.Inbox, "of $it") }
            }
            progress.currentTitle?.let {
                Text("Now: $it", style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (progress.phase.isActive) {
                val eta = progress.etaSeconds?.let { "About ${Durations.clock(it)} left" } ?: "Estimating time left"
                Text(eta, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            val cooldown = progress.cooldownUntil?.let { ((it - now) / 1000).coerceAtLeast(0) }
            val message = progress.message
            if (message != null) {
                Text(
                    if (cooldown != null) "$message (${cooldown}s left)" else message,
                    style = MaterialTheme.typography.bodyMedium
                )
            }
            if (progress.phase.isActive) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val paused = progress.phase == JobPhase.PAUSED || progress.phase == JobPhase.BLOCKED
                    FilledTonalButton(onClick = if (paused) onResume else onPause, modifier = Modifier.weight(1f)) {
                        Icon(if (paused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause, null)
                        Text(if (paused) "  Resume" else "  Pause")
                    }
                    OutlinedButton(onClick = onStop, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Outlined.Stop, null)
                        Text("  Stop")
                    }
                }
            }
        }
    }
}

@Composable
private fun Stat(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.width(4.dp))
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ResultCard(item: JobResultItem) {
    val context = LocalContext.current
    var expanded by rememberSaveable(item.sourceTitle, item.position, item.videoId) { mutableStateOf(false) }
    val transcript = item.transcript
    Card(
        shape = MaterialTheme.shapes.large,
        modifier = Modifier
            .fillMaxWidth()
            .animateContentSize()
            .combinedClickable(
                onClick = { expanded = !expanded },
                onLongClick = {
                    if (transcript != null) Actions.copy(context, transcript.video.title, transcript.plainText())
                },
                onLongClickLabel = "Copy transcript"
            ),
        colors = if (transcript == null) {
            CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHighest)
        } else {
            CardDefaults.cardColors()
        }
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    if (transcript != null) Icons.Outlined.CheckCircle else Icons.Outlined.ErrorOutline,
                    null,
                    tint = if (transcript != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(Modifier.width(10.dp))
                Text(
                    "#${item.position}  ${item.title}",
                    style = MaterialTheme.typography.titleSmall,
                    maxLines = if (expanded) 4 else 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Icon(if (expanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, contentDescription = null)
            }
            val subtitle = transcript?.choice?.label ?: item.failure?.reason
            subtitle?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (expanded && transcript != null) {
                Text(transcript.plainText().ifEmpty { "(empty transcript)" }, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}
