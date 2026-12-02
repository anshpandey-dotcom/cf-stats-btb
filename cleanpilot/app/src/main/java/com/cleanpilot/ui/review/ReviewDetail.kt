package com.cleanpilot.ui.review

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DriveFileMove
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.cleanup.FindingKind
import com.cleanpilot.cleanup.VersionRole
import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.Format
import com.cleanpilot.core.StoragePaths
import com.cleanpilot.data.db.AppSuggestionEntity
import com.cleanpilot.preview.PreviewItem
import com.cleanpilot.ui.components.FileCardContent
import com.cleanpilot.ui.components.FileThumb
import com.cleanpilot.ui.components.SwipeDeck
import com.cleanpilot.ui.components.SwipeDefaults
import com.cleanpilot.ui.components.TrashGateDialog
import com.cleanpilot.ui.components.rememberTrashGate
import com.cleanpilot.ui.theme.KeepGreen
import com.cleanpilot.ui.theme.TrashRed
import java.io.File

private fun categoryOfPath(path: String): FileCategory =
    File(path).extension.let { FileCategory.from(it, FileCategory.mimeTypeOf(it)) }

@Composable
fun DeckReview(container: AppContainer, vm: ReviewViewModel, kind: FindingKind, onOpenPreview: () -> Unit) {
    val items by vm.pending(kind).collectAsState(initial = emptyList())
    val gate = rememberTrashGate(container)
    val badge = kind.title()
    val trashLabel = stringResource(R.string.trash)
    val keepLabel = stringResource(R.string.keep)

    fun open(item: AppSuggestionEntity) {
        vm.openPreview(items, items.indexOf(item).coerceAtLeast(0), badge)
        onOpenPreview()
    }

    if (items.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(stringResource(R.string.cleanup_all_reviewed)) }
        return
    }
    Column(Modifier.fillMaxSize()) {
        Text(
            stringResource(R.string.review_deck_hint, items.size),
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.padding(horizontal = 16.dp)
        )
        SwipeDeck(
            items = items,
            itemKey = { it.id },
            left = { if (container.protection.isProtected(it.path)) null else SwipeDefaults.trash(trashLabel) },
            right = { SwipeDefaults.keep(keepLabel) },
            onLeft = vm::trash,
            onRight = vm::keep,
            onTap = ::open,
            allowLeft = { gate.allows(it.path) },
            onLeftBlocked = { item -> gate.block(item.path, trash = { vm.trash(item) }, open = { open(item) }) },
            modifier = Modifier.weight(1f)
        ) { item ->
            val file = File(item.path)
            FileCardContent(
                path = item.path,
                name = file.name,
                sizeBytes = item.sizeBytes,
                modifiedAt = file.lastModified(),
                category = categoryOfPath(item.path),
                badge = badge,
                reason = item.reason + "\n" + stringResource(R.string.review_tap_to_open)
            )
        }
    }
    TrashGateDialog(gate)
}

@Composable
fun VersionStacks(container: AppContainer, vm: ReviewViewModel, onOpenPreview: () -> Unit) {
    val items by vm.pending(FindingKind.VERSION).collectAsState(initial = emptyList())
    val gate = rememberTrashGate(container)
    val stacks = remember(items) { items.groupBy { it.groupKey ?: it.relatedPath ?: it.path }.values.toList() }
    val badge = FindingKind.VERSION.title()
    val finalLabel = stringResource(R.string.version_final)

    fun open(stack: List<AppSuggestionEntity>, item: AppSuggestionEntity?) {
        val finalPath = stack.first().relatedPath
        val finalItem = finalPath?.let { PreviewItem(it, badge = finalLabel, canTrash = false, canKeep = false) }
        vm.openPreview(stack, if (item == null) -1 else stack.indexOf(item), badge, finalItem)
        onOpenPreview()
    }

    if (stacks.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(stringResource(R.string.cleanup_all_reviewed)) }
        return
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(stringResource(R.string.version_hint), style = MaterialTheme.typography.bodySmall)
        }
        items(stacks, key = { it.first().groupKey ?: it.first().path }) { stack ->
            Card(Modifier.fillMaxWidth()) {
                val finalPath = stack.first().relatedPath
                if (finalPath != null) {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.primaryContainer)
                            .clickable { open(stack, null) }
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        FileThumb(finalPath, categoryOfPath(finalPath), Modifier.size(52.dp))
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(File(finalPath).name, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(
                                "${Format.bytes(File(finalPath).length())}  •  ${Format.date(File(finalPath).lastModified())}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        AssistChip(
                            onClick = {},
                            label = { Text(finalLabel) },
                            leadingIcon = { Icon(Icons.Filled.Verified, contentDescription = null) },
                            colors = AssistChipDefaults.assistChipColors(leadingIconContentColor = KeepGreen)
                        )
                    }
                }
                stack.forEachIndexed { index, item ->
                    if (index > 0 || finalPath != null) HorizontalDivider()
                    VersionRow(
                        item = item,
                        onOpen = { open(stack, item) },
                        onKeep = { vm.keep(item) },
                        onTrash = {
                            if (gate.allows(item.path)) vm.trash(item)
                            else gate.block(item.path, trash = { vm.trash(item) }, open = { open(stack, item) })
                        }
                    )
                }
            }
        }
    }
    TrashGateDialog(gate)
}

@Composable
private fun VersionRow(item: AppSuggestionEntity, onOpen: () -> Unit, onKeep: () -> Unit, onTrash: () -> Unit) {
    val state = rememberSwipeToDismissBoxState(confirmValueChange = { value ->
        when (value) {
            SwipeToDismissBoxValue.EndToStart -> onTrash()
            SwipeToDismissBoxValue.StartToEnd -> onKeep()
            SwipeToDismissBoxValue.Settled -> Unit
        }
        false
    })
    val roleLabel = stringResource(
        if (item.role == VersionRole.DUPLICATE.name) R.string.version_role_duplicate else R.string.version_role_older
    )
    SwipeToDismissBox(
        state = state,
        backgroundContent = {
            val toTrash = state.dismissDirection == SwipeToDismissBoxValue.EndToStart
            Box(
                Modifier.fillMaxSize().background((if (toTrash) TrashRed else KeepGreen).copy(alpha = 0.2f)).padding(horizontal = 20.dp),
                contentAlignment = if (toTrash) Alignment.CenterEnd else Alignment.CenterStart
            ) {
                Text(
                    stringResource(if (toTrash) R.string.trash else R.string.keep),
                    color = if (toTrash) TrashRed else KeepGreen,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    ) {
        Row(
            Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerLow).clickable(onClick = onOpen).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            FileThumb(item.path, categoryOfPath(item.path), Modifier.size(44.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(File(item.path).name, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
                Text(
                    "$roleLabel  •  ${Format.bytes(item.sizeBytes)}  •  ${Format.date(File(item.path).lastModified())}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(item.reason, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = onKeep) { Icon(Icons.Filled.Check, contentDescription = stringResource(R.string.keep), tint = KeepGreen) }
            IconButton(onClick = onTrash) { Icon(Icons.Filled.Delete, contentDescription = stringResource(R.string.trash), tint = TrashRed) }
        }
    }
}

@Composable
fun AddonMoves(container: AppContainer, vm: ReviewViewModel, onOpenPreview: () -> Unit) {
    val items by vm.pending(FindingKind.ADDON_MOVE).collectAsState(initial = emptyList())
    val sorted = remember(items) { items.sortedBy { File(it.path).name.lowercase() } }
    var subfolders by remember { mutableStateOf(container.settings.addonSubfolders) }
    var confirmAll by remember { mutableStateOf(false) }
    val badge = FindingKind.ADDON_MOVE.title()
    val root = StoragePaths.root.absolutePath

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Lock, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(stringResource(R.string.addon_protected_note), style = MaterialTheme.typography.bodyMedium)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.addon_subfolders), style = MaterialTheme.typography.titleSmall)
                            Text(stringResource(R.string.addon_subfolders_body), style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = subfolders, onCheckedChange = {
                            subfolders = it
                            vm.setAddonSubfolders(it)
                        })
                    }
                    Button(onClick = { confirmAll = true }, enabled = sorted.isNotEmpty(), modifier = Modifier.fillMaxWidth()) {
                        Text(stringResource(R.string.addon_move_all_count, sorted.size))
                    }
                }
            }
        }
        if (sorted.isEmpty()) {
            item { Text(stringResource(R.string.addon_nothing), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(24.dp)) }
        }
        items(sorted, key = { it.id }) { item ->
            Card(Modifier.fillMaxWidth().clickable {
                vm.openViewOnly(sorted.map { it.path }, sorted.indexOf(item), badge)
                onOpenPreview()
            }) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    FileThumb(item.path, categoryOfPath(item.path), Modifier.size(44.dp))
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(File(item.path).name, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(
                            File(item.path).parent.orEmpty().removePrefix(root).trimStart('/'),
                            style = MaterialTheme.typography.bodySmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            SmallIcon(Icons.AutoMirrored.Filled.ArrowForward)
                            Spacer(Modifier.width(4.dp))
                            Text(
                                item.targetDir.orEmpty().removePrefix(root).trimStart('/'),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    TextButton(onClick = { vm.keep(item) }) { Text(stringResource(R.string.skip)) }
                    IconButton(onClick = { vm.move(item) }) {
                        Icon(Icons.Filled.DriveFileMove, contentDescription = stringResource(R.string.addon_move))
                    }
                }
            }
        }
    }

    if (confirmAll) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmAll = false },
            title = { Text(stringResource(R.string.addon_confirm_title)) },
            text = { Text(stringResource(R.string.addon_confirm_body, sorted.size)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmAll = false
                    vm.moveAll(sorted)
                }) { Text(stringResource(R.string.addon_move_all)) }
            },
            dismissButton = { TextButton(onClick = { confirmAll = false }) { Text(stringResource(R.string.cancel)) } }
        )
    }
}
