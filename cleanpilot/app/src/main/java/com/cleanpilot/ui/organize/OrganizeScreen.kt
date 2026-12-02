package com.cleanpilot.ui.organize

import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.fadeIn
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.Format
import com.cleanpilot.organize.OrganizePlanner
import com.cleanpilot.organize.PlanItem
import com.cleanpilot.ui.components.FileThumb
import com.cleanpilot.ui.components.icon

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun OrganizeScreen(container: AppContainer, onOpenHistory: () -> Unit) {
    val vm: OrganizeViewModel = viewModel { OrganizeViewModel(container) }
    val state by vm.state.collectAsState()
    val apply by vm.apply.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(state.undoMessage) {
        state.undoMessage?.let {
            Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            vm.clearUndoMessage()
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(stringResource(R.string.organize_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(stringResource(R.string.organize_body), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.organize_sources), style = MaterialTheme.typography.titleMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OrganizePlanner.ALL_ROOTS.forEach { root ->
                            FilterChip(
                                selected = root in state.roots,
                                onClick = { vm.toggleRoot(root) },
                                label = { Text(root) }
                            )
                        }
                    }
                    Text(stringResource(R.string.organize_sources_hint), style = MaterialTheme.typography.bodySmall)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.organize_dry_run), style = MaterialTheme.typography.titleSmall)
                            Text(stringResource(R.string.organize_dry_run_body), style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = state.dryRun, onCheckedChange = vm::setDryRun)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = vm::buildPlan, enabled = !state.planning && !apply.running && state.roots.isNotEmpty()) {
                            Text(stringResource(R.string.organize_build_plan))
                        }
                        OutlinedButton(onClick = vm::undoLastRun, enabled = !apply.running) {
                            Icon(Icons.AutoMirrored.Filled.Undo, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(R.string.organize_undo_last))
                        }
                    }
                    TextButton(onClick = onOpenHistory) {
                        Icon(Icons.Filled.History, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(stringResource(R.string.history_title))
                    }
                }
            }
        }

        if (state.planning) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }

        if (apply.total > 0) {
            item {
                Card(Modifier.fillMaxWidth().animateContentSize()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            stringResource(if (apply.running) R.string.organize_applying else R.string.organize_applied),
                            style = MaterialTheme.typography.titleMedium
                        )
                        LinearProgressIndicator(
                            progress = { (apply.done + apply.failed).toFloat() / apply.total },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text(stringResource(R.string.organize_counts, apply.done, apply.failed, apply.total))
                        if (apply.current.isNotEmpty()) {
                            Text(apply.current, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            apply.createdFolders.forEach { folder ->
                                AnimatedVisibility(visible = true, enter = fadeIn() + scaleIn()) {
                                    AssistChip(
                                        onClick = {},
                                        label = { Text(stringResource(R.string.organize_folder_created, folder)) },
                                        leadingIcon = { Icon(Icons.Filled.CreateNewFolder, contentDescription = null) }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        state.plan?.let { plan ->
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.organize_plan_title, plan.size), style = MaterialTheme.typography.titleMedium)
                        Text(Format.bytes(plan.sumOf { it.sizeBytes }), style = MaterialTheme.typography.bodySmall)
                    }
                    if (plan.isNotEmpty() && apply.total == 0) {
                        Button(onClick = vm::requestApply) { Text(stringResource(R.string.organize_apply)) }
                    } else if (!apply.running) {
                        TextButton(onClick = vm::clearPlan) { Text(stringResource(R.string.done)) }
                    }
                }
                if (plan.isEmpty()) Text(stringResource(R.string.organize_plan_empty))
            }
            items(plan.take(PREVIEW_LIMIT), key = { it.sourcePath }) { item -> PlanRow(item, Modifier.animateItem()) }
            if (plan.size > PREVIEW_LIMIT) {
                item { Text(stringResource(R.string.organize_more, plan.size - PREVIEW_LIMIT), style = MaterialTheme.typography.bodySmall) }
            }
        }
    }

    if (state.confirmApply) {
        val plan = state.plan.orEmpty()
        AlertDialog(
            onDismissRequest = vm::dismissApply,
            title = { Text(stringResource(R.string.organize_confirm_title)) },
            text = { Text(stringResource(R.string.organize_confirm_body, plan.size, Format.bytes(plan.sumOf { it.sizeBytes }))) },
            confirmButton = { TextButton(onClick = vm::confirmApply) { Text(stringResource(R.string.organize_apply)) } },
            dismissButton = { TextButton(onClick = vm::dismissApply) { Text(stringResource(R.string.cancel)) } }
        )
    }
}

private const val PREVIEW_LIMIT = 300

@Composable
private fun PlanRow(item: PlanItem, modifier: Modifier = Modifier) {
    Card(modifier.fillMaxWidth()) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            FileThumb(item.sourcePath, item.category, Modifier.size(48.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(item.sourceName, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(4.dp))
                    Icon(item.category.icon(), contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(
                        "Organized/${item.targetFolder}/${item.targetName}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
