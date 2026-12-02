package com.cleanpilot.ui.trash

import android.widget.Toast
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
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.RestoreFromTrash
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.Format
import com.cleanpilot.data.db.TrashEntity
import com.cleanpilot.trash.TrashManager
import com.cleanpilot.ui.components.FileThumb
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.launch

private sealed interface TrashConfirm {
    data object EmptyAll : TrashConfirm
    data class One(val item: TrashEntity) : TrashConfirm
}

@Composable
fun TrashScreen(container: AppContainer) {
    val items by container.trash.items.collectAsState(initial = emptyList())
    var autoPurge by remember { mutableStateOf(container.settings.autoPurgeTrash) }
    var confirm by remember { mutableStateOf<TrashConfirm?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text(stringResource(R.string.trash_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                stringResource(R.string.trash_summary, items.size, Format.bytes(items.sumOf { it.sizeBytes })),
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.trash_auto_purge), style = MaterialTheme.typography.titleSmall)
                            Text(stringResource(R.string.trash_auto_purge_body), style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = autoPurge, onCheckedChange = {
                            autoPurge = it
                            container.settings.autoPurgeTrash = it
                        })
                    }
                    OutlinedButton(
                        onClick = { confirm = TrashConfirm.EmptyAll },
                        enabled = items.isNotEmpty(),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(stringResource(R.string.trash_empty)) }
                }
            }
        }
        if (items.isEmpty()) {
            item { Text(stringResource(R.string.trash_nothing), modifier = Modifier.padding(vertical = 24.dp)) }
        }
        items(items, key = { it.id }) { item ->
            TrashRow(
                item = item,
                protected = container.trash.isProtected(item),
                onRestore = {
                    scope.launch {
                        val restored = runCatching { container.trash.restore(item.id) }
                        val text = restored.exceptionOrNull()?.message
                            ?: restored.getOrNull()?.let { context.getString(R.string.trash_restored_to, it.path) }
                            ?: context.getString(R.string.trash_restore_missing)
                        Toast.makeText(context, text, Toast.LENGTH_SHORT).show()
                    }
                },
                onDelete = { confirm = TrashConfirm.One(item) },
                modifier = Modifier.animateItem()
            )
        }
    }

    when (val pending = confirm) {
        null -> Unit
        TrashConfirm.EmptyAll -> AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(stringResource(R.string.trash_empty)) },
            text = { Text(stringResource(R.string.trash_empty_confirm, items.size, Format.bytes(items.sumOf { it.sizeBytes }))) },
            confirmButton = {
                TextButton(onClick = {
                    confirm = null
                    scope.launch { container.trash.emptyAll() }
                }) { Text(stringResource(R.string.delete_forever)) }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text(stringResource(R.string.cancel)) } }
        )
        is TrashConfirm.One -> AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(stringResource(R.string.delete_forever)) },
            text = { Text(stringResource(R.string.trash_delete_one_confirm, pending.item.name)) },
            confirmButton = {
                TextButton(onClick = {
                    confirm = null
                    scope.launch { container.trash.deleteForever(listOf(pending.item.id)) }
                }) { Text(stringResource(R.string.delete_forever)) }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text(stringResource(R.string.cancel)) } }
        )
    }
}

@Composable
private fun TrashRow(item: TrashEntity, protected: Boolean, onRestore: () -> Unit, onDelete: () -> Unit, modifier: Modifier) {
    val extension = File(item.name).extension
    val category = FileCategory.from(extension, FileCategory.mimeTypeOf(extension))
    val ageDays = TimeUnit.MILLISECONDS.toDays(System.currentTimeMillis() - item.trashedAt)
    val daysLeft = (TrashManager.RETENTION_DAYS - ageDays).coerceAtLeast(0)
    Card(modifier.fillMaxWidth()) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            FileThumb(item.trashPath, category, Modifier.size(52.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(item.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${Format.bytes(item.sizeBytes)}  •  ${stringResource(R.string.trash_days_left, daysLeft)}",
                    style = MaterialTheme.typography.bodySmall
                )
                Text(item.reason, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
            IconButton(onClick = onRestore) {
                Icon(Icons.Filled.RestoreFromTrash, contentDescription = stringResource(R.string.restore))
            }
            if (protected) {
                Icon(Icons.Filled.Lock, contentDescription = stringResource(R.string.protected_badge), modifier = Modifier.padding(12.dp))
            } else {
                IconButton(onClick = onDelete) {
                    Icon(Icons.Filled.DeleteForever, contentDescription = stringResource(R.string.delete_forever))
                }
            }
        }
    }
}
