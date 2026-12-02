package com.cleanpilot.ui.review

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.core.Format
import com.cleanpilot.data.db.KindTotal

@Composable
fun FindingKind.title(): String = stringResource(
    when (this) {
        FindingKind.VERSION -> R.string.kind_version
        FindingKind.DUPLICATE -> R.string.kind_duplicate
        FindingKind.LEFTOVER_APK -> R.string.kind_apk
        FindingKind.SCREEN_RECORDING -> R.string.kind_recording
        FindingKind.ADDON_MOVE -> R.string.kind_addon
        FindingKind.OLD_SCREENSHOT -> R.string.kind_screenshot
        FindingKind.HUGE -> R.string.kind_huge
        FindingKind.EMPTY -> R.string.kind_empty
        FindingKind.TEMP -> R.string.kind_temp
    }
)

@Composable
fun ReviewScreen(container: AppContainer, onOpenPreview: () -> Unit, onOpenClaude: () -> Unit) {
    val vm: ReviewViewModel = viewModel { ReviewViewModel(container) }
    val state by vm.state.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(state.message) {
        state.message?.let {
            Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            vm.clearMessage()
        }
    }

    val selected = state.selected
    if (selected != null) {
        BackHandler { vm.select(null) }
        Column(Modifier.fillMaxSize()) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(8.dp)) {
                IconButton(onClick = { vm.select(null) }) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back))
                }
                Text(selected.title(), style = MaterialTheme.typography.titleLarge)
            }
            when (selected) {
                FindingKind.VERSION -> VersionStacks(container, vm, onOpenPreview)
                FindingKind.ADDON_MOVE -> AddonMoves(container, vm, onOpenPreview)
                else -> DeckReview(container, vm, selected, onOpenPreview)
            }
        }
        return
    }

    ReviewOverview(container, vm, state, onOpenClaude)
}

@Composable
private fun ReviewOverview(container: AppContainer, vm: ReviewViewModel, state: ReviewUiState, onOpenClaude: () -> Unit) {
    val totals by vm.totals.collectAsState(initial = emptyList())
    val refreshing by vm.refreshing.collectAsState()
    val feed by container.suggestions.feed.collectAsState()
    val byKind = totals.associateBy { it.kind }
    val ordered = FindingKind.entries.mapNotNull { kind -> byKind[kind.name]?.let { kind to it } }
    val claudeBytes = feed.cards.filter { it.row.action == "trash" }.sumOf { it.file?.sizeBytes ?: 0L }
    val reclaimable = totals.sumOf { it.trashBytes } + claudeBytes
    var confirm by remember { mutableStateOf<FindingKind?>(null) }

    LaunchedEffect(Unit) { container.suggestions.connect() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.review_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(
                        stringResource(R.string.review_reclaimable, Format.bytes(reclaimable)),
                        color = MaterialTheme.colorScheme.primary,
                        style = MaterialTheme.typography.titleMedium
                    )
                }
                IconButton(onClick = vm::refresh, enabled = !refreshing) {
                    Icon(Icons.Filled.Refresh, contentDescription = stringResource(R.string.refresh))
                }
            }
            Text(stringResource(R.string.review_body), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (refreshing) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
        }
        if (ordered.isEmpty() && feed.cards.isEmpty() && !refreshing) {
            item { Text(stringResource(R.string.review_nothing), modifier = Modifier.padding(vertical = 24.dp)) }
        }
        items(ordered, key = { it.first.name }) { (kind, total) ->
            KindCard(kind, total, onReview = { vm.select(kind) }, onBulk = { confirm = kind })
        }
        if (feed.cards.isNotEmpty()) {
            item {
                Card(Modifier.fillMaxWidth().clickable(onClick = onOpenClaude)) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.kind_claude), style = MaterialTheme.typography.titleMedium)
                            Text(stringResource(R.string.review_stats, feed.cards.size, Format.bytes(claudeBytes)))
                        }
                        Button(onClick = onOpenClaude) { Text(stringResource(R.string.review_open)) }
                    }
                }
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.cleanup_empty_folders), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.cleanup_empty_folders_body), style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = vm::findEmptyFolders) { Text(stringResource(R.string.cleanup_find)) }
                }
            }
        }
    }

    confirm?.let { kind ->
        BulkConfirmDialog(vm, kind, byKind[kind.name]) { confirm = null }
    }

    state.emptyFolders?.let { folders ->
        AlertDialog(
            onDismissRequest = vm::dismissEmptyFolders,
            title = { Text(stringResource(R.string.cleanup_empty_folders)) },
            text = {
                if (folders.isEmpty()) Text(stringResource(R.string.cleanup_no_empty_folders))
                else Text(stringResource(R.string.cleanup_empty_confirm, folders.size) + "\n\n" + folders.take(8).joinToString("\n") { it.path })
            },
            confirmButton = {
                if (folders.isNotEmpty()) TextButton(onClick = vm::deleteEmptyFolders) { Text(stringResource(R.string.delete)) }
            },
            dismissButton = { TextButton(onClick = vm::dismissEmptyFolders) { Text(stringResource(R.string.cancel)) } }
        )
    }
}

@Composable
private fun KindCard(kind: FindingKind, total: KindTotal, onReview: () -> Unit, onBulk: () -> Unit) {
    val isMove = kind == FindingKind.ADDON_MOVE
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(kind.title(), style = MaterialTheme.typography.titleMedium)
            Text(
                if (isMove) stringResource(R.string.review_move_stats, total.count, Format.bytes(total.totalBytes))
                else stringResource(R.string.review_stats, total.count, Format.bytes(total.trashBytes))
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onReview) { Text(stringResource(R.string.cleanup_review)) }
                OutlinedButton(onClick = onBulk) {
                    Text(stringResource(if (isMove) R.string.addon_move_all else R.string.cleanup_trash_all))
                }
            }
        }
    }
}

@Composable
private fun BulkConfirmDialog(vm: ReviewViewModel, kind: FindingKind, total: KindTotal?, onDone: () -> Unit) {
    val items by vm.pending(kind).collectAsState(initial = emptyList())
    val isMove = kind == FindingKind.ADDON_MOVE
    AlertDialog(
        onDismissRequest = onDone,
        title = { Text(stringResource(if (isMove) R.string.addon_confirm_title else R.string.cleanup_confirm_title)) },
        text = {
            val size = Format.bytes(if (isMove) total?.totalBytes ?: 0 else total?.trashBytes ?: 0)
            Text(
                if (isMove) stringResource(R.string.addon_confirm_body, items.size)
                else stringResource(R.string.cleanup_confirm_body, items.size, size)
            )
        },
        confirmButton = {
            TextButton(
                enabled = items.isNotEmpty(),
                onClick = {
                    if (isMove) vm.moveAll(items) else vm.trashAll(items)
                    onDone()
                }
            ) { Text(stringResource(if (isMove) R.string.addon_move_all else R.string.move_to_trash)) }
        },
        dismissButton = { TextButton(onClick = onDone) { Text(stringResource(R.string.cancel)) } }
    )
}

@Composable
internal fun SmallIcon(icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
}
