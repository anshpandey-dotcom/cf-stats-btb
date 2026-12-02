package com.cleanpilot.ui.preview

import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.AssistChip
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.core.Format
import com.cleanpilot.preview.FileOpener
import com.cleanpilot.ui.theme.KeepGreen
import com.cleanpilot.ui.theme.TrashRed
import java.io.File
import kotlinx.coroutines.launch

@Composable
fun PreviewScreen(container: AppContainer, close: () -> Unit) {
    var closed by remember { mutableStateOf(false) }
    val onClose = {
        if (!closed) {
            closed = true
            close()
        }
    }
    val controller = container.preview
    val session by controller.session.collectAsState()
    val item = session.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(item) { if (item == null) onClose() }
    if (item == null) return

    val file = File(item.path)
    val protected = container.protection.isProtected(item.path)
    val canTrash = controller.hasTrash() && item.canTrash && !protected
    val canKeep = controller.hasKeep() && item.canKeep

    fun act(trash: Boolean) {
        if (busy) return
        busy = true
        scope.launch {
            val more = runCatching { if (trash) controller.trashCurrent() else controller.keepCurrent() }
            busy = false
            more.exceptionOrNull()?.let { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
            if (more.getOrDefault(true) == false) onClose()
        }
    }

    Column(Modifier.fillMaxSize()) {
        Surface(tonalElevation = 3.dp) {
            Row(Modifier.fillMaxWidth().statusBarsPadding().padding(4.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onClose) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back)) }
                Column(Modifier.weight(1f)) {
                    Text(item.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
                    Text(
                        stringResource(R.string.preview_position, session.index + 1, session.items.size),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                IconButton(onClick = { FileOpener.openWith(context, item.path) }) {
                    Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = stringResource(R.string.preview_open_with))
                }
            }
        }

        FileViewer(item.path, item.category, Modifier.weight(1f).fillMaxWidth())

        Surface(tonalElevation = 3.dp) {
            Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item.badge?.let { AssistChip(onClick = {}, label = { Text(it) }) }
                    if (protected) {
                        AssistChip(
                            onClick = {},
                            label = { Text(stringResource(R.string.protected_badge)) },
                            leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null) }
                        )
                    }
                }
                Text(
                    "${Format.bytes(file.length())}  •  ${Format.dateTime(file.lastModified())}",
                    style = MaterialTheme.typography.bodySmall
                )
                Text(file.parent.orEmpty(), style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                item.reason?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { controller.go(-1) }, enabled = session.index > 0) {
                        Icon(Icons.Filled.ChevronLeft, contentDescription = stringResource(R.string.previous))
                    }
                    Spacer(Modifier.weight(1f))
                    if (canTrash) {
                        FilledTonalButton(
                            onClick = { act(true) },
                            enabled = !busy,
                            colors = ButtonDefaults.filledTonalButtonColors(containerColor = TrashRed.copy(alpha = 0.15f), contentColor = TrashRed)
                        ) {
                            Icon(Icons.Filled.Delete, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(R.string.trash))
                        }
                        Spacer(Modifier.width(8.dp))
                    }
                    if (canKeep) {
                        FilledTonalButton(
                            onClick = { act(false) },
                            enabled = !busy,
                            colors = ButtonDefaults.filledTonalButtonColors(containerColor = KeepGreen.copy(alpha = 0.15f), contentColor = KeepGreen)
                        ) {
                            Icon(Icons.Filled.Check, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(R.string.keep))
                        }
                    }
                    Spacer(Modifier.weight(1f))
                    IconButton(onClick = { controller.go(1) }, enabled = session.index < session.items.size - 1) {
                        Icon(Icons.Filled.ChevronRight, contentDescription = stringResource(R.string.next))
                    }
                }
            }
        }
    }
}
