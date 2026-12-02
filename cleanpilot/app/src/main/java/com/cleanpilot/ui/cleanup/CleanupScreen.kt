package com.cleanpilot.ui.cleanup

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import android.widget.Toast
import androidx.lifecycle.viewmodel.compose.viewModel
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.cleanup.FindingGroup
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.core.Format
import com.cleanpilot.ui.components.FileCardContent
import com.cleanpilot.ui.components.SwipeDeck
import com.cleanpilot.ui.components.SwipeDefaults
import com.cleanpilot.ui.components.categoryOf

@Composable
fun FindingKind.title(): String = stringResource(
    when (this) {
        FindingKind.DUPLICATE -> R.string.kind_duplicate
        FindingKind.HUGE -> R.string.kind_huge
        FindingKind.OLD_SCREENSHOT -> R.string.kind_screenshot
        FindingKind.LEFTOVER_APK -> R.string.kind_apk
        FindingKind.EMPTY -> R.string.kind_empty
        FindingKind.TEMP -> R.string.kind_temp
    }
)

@Composable
fun CleanupScreen(container: AppContainer) {
    val vm: CleanupViewModel = viewModel { CleanupViewModel(container) }
    val state by vm.state.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(state.message) {
        state.message?.let {
            Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            vm.clearMessage()
        }
    }

    val reviewing = state.reviewing
    if (reviewing != null) {
        BackHandler { vm.closeReview() }
        ReviewDeck(reviewing, state, vm)
        return
    }

    var confirmGroup by remember { mutableStateOf<FindingGroup?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(R.string.cleanup_title),
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = vm::analyze) { Icon(Icons.Filled.Refresh, contentDescription = stringResource(R.string.refresh)) }
            }
            Text(stringResource(R.string.cleanup_body), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (state.loading) {
            item { Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() } }
        } else if (state.groups.isEmpty()) {
            item { Text(stringResource(R.string.cleanup_nothing), modifier = Modifier.padding(vertical = 24.dp)) }
        }
        items(state.groups, key = { it.kind.name }) { group ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(group.kind.title(), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.cleanup_group_stats, group.findings.size, Format.bytes(group.totalBytes)))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { vm.review(group.kind) }) { Text(stringResource(R.string.cleanup_review)) }
                        OutlinedButton(onClick = { confirmGroup = group }) { Text(stringResource(R.string.cleanup_trash_all)) }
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

    confirmGroup?.let { group ->
        AlertDialog(
            onDismissRequest = { confirmGroup = null },
            title = { Text(stringResource(R.string.cleanup_confirm_title)) },
            text = { Text(stringResource(R.string.cleanup_confirm_body, group.findings.size, Format.bytes(group.totalBytes))) },
            confirmButton = {
                TextButton(onClick = {
                    vm.trashWholeGroup(group.kind)
                    confirmGroup = null
                }) { Text(stringResource(R.string.move_to_trash)) }
            },
            dismissButton = { TextButton(onClick = { confirmGroup = null }) { Text(stringResource(R.string.cancel)) } }
        )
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
                if (folders.isNotEmpty()) {
                    TextButton(onClick = vm::deleteEmptyFolders) { Text(stringResource(R.string.delete)) }
                }
            },
            dismissButton = { TextButton(onClick = vm::dismissEmptyFolders) { Text(stringResource(R.string.cancel)) } }
        )
    }
}

@Composable
private fun ReviewDeck(kind: FindingKind, state: CleanupUiState, vm: CleanupViewModel) {
    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(8.dp)) {
            IconButton(onClick = vm::closeReview) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back))
            }
            Spacer(Modifier.width(4.dp))
            Column {
                Text(kind.title(), style = MaterialTheme.typography.titleLarge)
                Text(stringResource(R.string.cleanup_left, state.deck.size), style = MaterialTheme.typography.bodySmall)
            }
        }
        if (state.deck.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(stringResource(R.string.cleanup_all_reviewed))
                    Button(onClick = vm::closeReview) { Text(stringResource(R.string.done)) }
                }
            }
        } else {
            SwipeDeck(
                items = state.deck,
                itemKey = { it.file.path },
                left = SwipeDefaults.trash(stringResource(R.string.trash)),
                right = SwipeDefaults.keep(stringResource(R.string.keep)),
                onLeft = vm::trash,
                onRight = vm::keep,
                modifier = Modifier.fillMaxSize()
            ) { finding ->
                FileCardContent(
                    path = finding.file.path,
                    name = finding.file.name,
                    sizeBytes = finding.file.sizeBytes,
                    modifiedAt = finding.file.modifiedAt,
                    category = categoryOf(finding.file.category),
                    badge = kind.title(),
                    reason = finding.reason
                )
            }
        }
    }
}
