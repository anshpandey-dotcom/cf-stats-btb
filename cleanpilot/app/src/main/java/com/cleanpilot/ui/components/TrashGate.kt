package com.cleanpilot.ui.components

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import java.io.File

@Stable
class TrashGate(private val container: AppContainer) {
    var pending by mutableStateOf<PendingTrash?>(null)
        private set

    data class PendingTrash(val path: String, val trash: () -> Unit, val open: () -> Unit)

    fun allows(path: String): Boolean =
        !container.settings.confirmUnopenedTrash || container.preview.wasOpened(path)

    fun block(path: String, trash: () -> Unit, open: () -> Unit) {
        pending = PendingTrash(path, trash, open)
    }

    fun dismiss() {
        pending = null
    }
}

@Composable
fun rememberTrashGate(container: AppContainer): TrashGate = remember(container) { TrashGate(container) }

@Composable
fun TrashGateDialog(gate: TrashGate) {
    val pending = gate.pending ?: return
    AlertDialog(
        onDismissRequest = gate::dismiss,
        title = { Text(stringResource(R.string.gate_title)) },
        text = { Text(stringResource(R.string.gate_body, File(pending.path).name)) },
        confirmButton = {
            TextButton(onClick = {
                gate.dismiss()
                pending.trash()
            }) { Text(stringResource(R.string.gate_trash_anyway)) }
        },
        dismissButton = {
            TextButton(onClick = {
                gate.dismiss()
                pending.open()
            }) { Text(stringResource(R.string.gate_open)) }
        }
    )
}
