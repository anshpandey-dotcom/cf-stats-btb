package com.transcriptgrabber.ui.home

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.BugReport
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.PlayCircle
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material.icons.outlined.Subtitles
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.transcriptgrabber.domain.LinkTarget
import com.transcriptgrabber.domain.ParsedInput
import com.transcriptgrabber.domain.VideoKind
import com.transcriptgrabber.ui.common.Actions
import com.transcriptgrabber.ui.common.LanguagePicker
import com.transcriptgrabber.ui.common.SectionCard
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: HomeViewModel,
    snackbar: SnackbarHostState,
    onOpenVideo: (LinkTarget.Video) -> Unit,
    onOpenProgress: () -> Unit,
    onOpenDebug: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by viewModel.home.collectAsStateWithLifecycle()
    val progress by viewModel.jobProgress.collectAsStateWithLifecycle()
    var showSheet by remember { mutableStateOf(false) }
    val windowFocused = LocalWindowInfo.current.isWindowFocused

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }

    fun launchJob() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (viewModel.startJob()) {
            showSheet = false
            onOpenProgress()
        } else {
            scope.launch { snackbar.showSnackbar("A job is already running") }
        }
    }

    LaunchedEffect(windowFocused) {
        if (!windowFocused) return@LaunchedEffect
        if (!viewModel.isNewClip(Actions.clipStamp(context))) return@LaunchedEffect
        val clip = Actions.readClipboard(context)
        if (viewModel.shouldOfferClip(clip)) {
            val result = snackbar.showSnackbar("Link found, use it?", actionLabel = "Use", withDismissAction = true)
            if (result == SnackbarResult.ActionPerformed && clip != null) viewModel.appendInput(clip)
        }
    }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text("Transcript Grabber") },
            actions = {
                IconButton(onClick = onOpenDebug) { Icon(Icons.Outlined.BugReport, contentDescription = "Debug log") }
            }
        )
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            AnimatedVisibility(progress.phase.isActive) {
                Card(
                    onClick = onOpenProgress,
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer),
                    shape = MaterialTheme.shapes.large
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.Sync, null)
                            Spacer(Modifier.width(10.dp))
                            Text(
                                "${progress.phase.label}: ${progress.sourceTitle}",
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.weight(1f)
                            )
                            Icon(Icons.Outlined.ChevronRight, null)
                        }
                        val fraction = progress.fraction
                        if (fraction != null) {
                            LinearProgressIndicator(progress = { fraction }, modifier = Modifier.fillMaxWidth())
                        } else {
                            LinearProgressIndicator(Modifier.fillMaxWidth())
                        }
                    }
                }
            }

            SectionCard(title = "YouTube links", icon = Icons.Outlined.Link) {
                OutlinedTextField(
                    value = state.input,
                    onValueChange = viewModel::setInput,
                    placeholder = { Text("Paste a video, Short or channel link. Several links? One per line.") },
                    minLines = 3,
                    maxLines = 8,
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.medium
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    DetectionChip(state.parsed)
                    Spacer(Modifier.weight(1f))
                    IconButton(onClick = {
                        val clip = Actions.readClipboard(context)
                        if (clip.isNullOrBlank()) {
                            scope.launch { snackbar.showSnackbar("Clipboard is empty") }
                        } else {
                            viewModel.appendInput(clip)
                        }
                    }) {
                        Icon(Icons.Outlined.ContentPaste, contentDescription = "Paste")
                    }
                    IconButton(onClick = { viewModel.setInput("") }, enabled = state.input.isNotEmpty()) {
                        Icon(Icons.Outlined.Close, contentDescription = "Clear")
                    }
                }
            }

            val hasChannel = state.parsed.channels.isNotEmpty()
            AnimatedVisibility(hasChannel) {
                Card(
                    onClick = { showSheet = true },
                    shape = MaterialTheme.shapes.large,
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                ) {
                    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.Tune, null)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text("Channel options", style = MaterialTheme.typography.titleSmall)
                            val o = state.options
                            Text(
                                "${o.contentType.label}, ${o.sort.label}, ${o.count ?: "All"}, ${o.language.label}, .${o.format.extension}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        Icon(Icons.Outlined.ChevronRight, null)
                    }
                }
            }
            AnimatedVisibility(!hasChannel && state.parsed.videos.isNotEmpty()) {
                SectionCard {
                    LanguagePicker(
                        code = state.options.language.code,
                        onChange = { code -> viewModel.updateOptions { it.copy(language = it.language.copy(code = code)) } }
                    )
                    if (state.options.language.code != null) {
                        com.transcriptgrabber.ui.common.LabeledSwitch(
                            label = "Allow auto-translate if missing",
                            checked = state.options.language.allowAutoTranslate,
                            onChange = { value ->
                                viewModel.updateOptions { it.copy(language = it.language.copy(allowAutoTranslate = value)) }
                            }
                        )
                    }
                }
            }

            Button(
                onClick = {
                    val parsed = state.parsed
                    val single = parsed.targets.singleOrNull()
                    when {
                        single is LinkTarget.Video -> onOpenVideo(single)
                        parsed.channels.isNotEmpty() -> showSheet = true
                        parsed.videos.isNotEmpty() -> launchJob()
                    }
                },
                enabled = !state.parsed.isEmpty,
                modifier = Modifier.fillMaxWidth().height(56.dp)
            ) {
                Icon(Icons.Outlined.Subtitles, null)
                Spacer(Modifier.width(10.dp))
                Text("Get transcripts", style = MaterialTheme.typography.titleMedium)
            }
            if (state.parsed.videos.size > 1 && state.parsed.channels.isEmpty()) {
                Text(
                    "Several links run as a background job and are saved to one file.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            if (progress.files.isNotEmpty() && !progress.phase.isActive) {
                OutlinedButton(onClick = onOpenProgress, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.ChevronRight, null)
                    Text(" Last job results")
                }
            }
        }
    }

    if (showSheet) {
        ChannelOptionsSheet(
            options = state.options,
            onChange = viewModel::updateOptions,
            onDismiss = { showSheet = false },
            onStart = { launchJob() }
        )
    }
}

@Composable
private fun DetectionChip(parsed: ParsedInput) {
    val summary = parsed.summary() ?: return
    val icon: ImageVector = when {
        parsed.targets.isEmpty() -> Icons.Outlined.ErrorOutline
        parsed.targets.size > 1 -> Icons.Outlined.Link
        else -> when (val target = parsed.targets.first()) {
            is LinkTarget.Channel -> Icons.Outlined.AccountCircle
            is LinkTarget.Video -> if (target.kind == VideoKind.SHORT) Icons.Outlined.Smartphone else Icons.Outlined.PlayCircle
        }
    }
    AssistChip(
        onClick = {},
        label = { Text(summary) },
        leadingIcon = { Icon(icon, null, Modifier.size(AssistChipDefaults.IconSize)) }
    )
}

