package com.transcriptgrabber.ui.video

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.ThumbUp
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.transcriptgrabber.domain.Durations
import com.transcriptgrabber.domain.OutputFormat
import com.transcriptgrabber.domain.Transcript
import com.transcriptgrabber.domain.TranscriptFormatter
import com.transcriptgrabber.ui.common.Actions
import com.transcriptgrabber.ui.common.EmptyState
import com.transcriptgrabber.ui.common.LabeledSwitch
import com.transcriptgrabber.ui.common.SectionCard
import com.transcriptgrabber.ui.home.HomeViewModel
import com.transcriptgrabber.ui.home.VideoState
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VideoScreen(viewModel: HomeViewModel, snackbar: SnackbarHostState, onBack: () -> Unit, onRetry: () -> Unit) {
    val state by viewModel.videoState.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text("Transcript") },
            navigationIcon = {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back") }
            }
        )
        when (val current = state) {
            VideoState.Idle -> EmptyState(Icons.Outlined.Language, "Paste a link on the Home tab to start")
            is VideoState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator()
                    Spacer(Modifier.size(16.dp))
                    Text("Fetching transcript", style = MaterialTheme.typography.bodyLarge)
                }
            }
            is VideoState.Error -> Column(
                Modifier.fillMaxSize().padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                EmptyState(Icons.Outlined.ErrorOutline, current.message, Modifier.weight(1f, fill = false))
                Button(onClick = onRetry) {
                    Icon(Icons.Outlined.Refresh, null)
                    Text("  Try again")
                }
            }
            is VideoState.Loaded -> Loaded(current.transcript, viewModel, snackbar)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Loaded(transcript: Transcript, viewModel: HomeViewModel, snackbar: SnackbarHostState) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val settings by viewModel.settings.collectAsStateWithLifecycle()
    var timestamps by remember { mutableStateOf(false) }
    var formatMenu by remember { mutableStateOf(false) }
    val video = transcript.video
    val text = if (timestamps) transcript.timestampedText() else transcript.plainText()

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        SectionCard {
            Text(video.title, style = MaterialTheme.typography.titleLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                video.channelName?.let { Fact(Icons.Outlined.Person, it) }
                video.viewCount?.let { Fact(Icons.Outlined.Visibility, TranscriptFormatter.formatCount(it) + " views") }
                video.likes?.let { Fact(Icons.Outlined.ThumbUp, "$it likes") }
                video.comments?.let { Fact(Icons.Outlined.ChatBubbleOutline, "$it comments") }
                video.publishDate?.let { Fact(Icons.Outlined.CalendarToday, it) }
                video.durationSeconds?.let { Fact(Icons.Outlined.Timer, Durations.clock(it)) }
                Fact(Icons.Outlined.Language, transcript.choice.label)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            FilledTonalButton(onClick = { Actions.copy(context, video.title, text) }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Outlined.ContentCopy, null, Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Copy")
            }
            Box(Modifier.weight(1f)) {
                FilledTonalButton(onClick = { formatMenu = true }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.Download, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Download")
                }
                DropdownMenu(expanded = formatMenu, onDismissRequest = { formatMenu = false }) {
                    listOf(settings.format, OutputFormat.entries.first { it != settings.format }).forEach { format ->
                        DropdownMenuItem(
                            text = { Text("Save as .${format.extension}") },
                            leadingIcon = { Icon(Icons.Outlined.Download, null) },
                            onClick = {
                                formatMenu = false
                                scope.launch {
                                    val message = runCatching { "Saved to " + viewModel.saveSingle(transcript, format, timestamps) }
                                        .getOrElse { "Could not save: ${it.message}" }
                                    snackbar.showSnackbar(message)
                                }
                            }
                        )
                    }
                }
            }
            FilledTonalButton(
                onClick = {
                    Actions.shareText(context, video.title, TranscriptFormatter.single(transcript, OutputFormat.TXT, timestamps))
                },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Outlined.Share, null, Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Share")
            }
        }
        SectionCard {
            LabeledSwitch(label = "Show timestamps", checked = timestamps, onChange = { timestamps = it }, icon = Icons.Outlined.AccessTime)
            SelectionContainer {
                Text(text.ifEmpty { "(empty transcript)" }, style = MaterialTheme.typography.bodyLarge)
            }
        }
        OutlinedButton(onClick = { Actions.openUrl(context, video.link) }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Outlined.Visibility, null)
            Text("  Open on YouTube")
        }
    }
}

@Composable
private fun Fact(icon: ImageVector, text: String) {
    AssistChip(
        onClick = {},
        label = { Text(text) },
        leadingIcon = { Icon(icon, null, Modifier.size(AssistChipDefaults.IconSize)) }
    )
}
