package com.cleanpilot.ui.suggestions

import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.data.remote.SuggestionCard
import com.cleanpilot.data.remote.SuggestionRepository
import com.cleanpilot.preview.PreviewItem
import com.cleanpilot.ui.components.FileCardContent
import com.cleanpilot.ui.components.SwipeAction
import com.cleanpilot.ui.components.SwipeDeck
import com.cleanpilot.ui.components.TrashGateDialog
import com.cleanpilot.ui.components.categoryOf
import com.cleanpilot.ui.components.rememberTrashGate
import com.cleanpilot.ui.theme.KeepGreen
import com.cleanpilot.ui.theme.TrashRed
import kotlinx.coroutines.launch

@Composable
fun SuggestionsScreen(container: AppContainer, onOpenPreview: () -> Unit) {
    val repo = container.suggestions
    val feed by repo.feed.collectAsState()

    LaunchedEffect(Unit) { repo.connect() }

    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(16.dp)) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.claude_title), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text(
                    stringResource(if (feed.connected) R.string.claude_live else R.string.claude_offline),
                    color = if (feed.connected) KeepGreen else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            IconButton(onClick = {
                repo.connect()
                repo.refresh()
            }) { Icon(Icons.Filled.Refresh, contentDescription = stringResource(R.string.refresh)) }
        }
        feed.error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 16.dp))
        }
        if (feed.cards.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(stringResource(R.string.claude_empty), textAlign = TextAlign.Center)
            }
        } else {
            SuggestionDeck(container, feed.cards, repo, onOpenPreview, Modifier.weight(1f))
        }
    }
}

@Composable
private fun SuggestionDeck(
    container: AppContainer,
    cards: List<SuggestionCard>,
    repo: SuggestionRepository,
    onOpenPreview: () -> Unit,
    modifier: Modifier
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val gate = rememberTrashGate(container)
    val trashLabel = stringResource(R.string.trash)
    val keepLabel = stringResource(R.string.keep)
    val applyLabel = stringResource(R.string.apply)
    val skipLabel = stringResource(R.string.skip)
    val badgeLabel = stringResource(R.string.tab_claude)

    fun accept(card: SuggestionCard) = scope.launch { report(context, repo.accept(card)) }
    fun reject(card: SuggestionCard) = scope.launch { repo.reject(card) }

    fun open(card: SuggestionCard) {
        val withFiles = cards.filter { it.file != null }
        val byPath = withFiles.associateBy { it.file!!.path }
        container.preview.open(
            items = withFiles.map {
                PreviewItem(
                    path = it.file!!.path,
                    badge = badgeLabel,
                    reason = it.row.reason,
                    canTrash = it.row.action == "trash",
                    canKeep = it.row.action == "trash"
                )
            },
            index = withFiles.indexOf(card).coerceAtLeast(0),
            onKeep = { p -> byPath[p.path]?.let { repo.reject(it) } },
            onTrash = { p -> byPath[p.path]?.let { repo.accept(it).getOrThrow() } }
        )
        onOpenPreview()
    }

    SwipeDeck(
        items = cards,
        itemKey = { it.row.id },
        left = { card ->
            when {
                card.row.action != "trash" -> SwipeAction(skipLabel, Color.Gray, Icons.Filled.Close)
                card.file != null && container.protection.isProtected(card.file.path) -> null
                else -> SwipeAction(trashLabel, TrashRed, Icons.Filled.Close)
            }
        },
        right = { card ->
            if (card.row.action == "trash") SwipeAction(keepLabel, KeepGreen, Icons.Filled.Check)
            else SwipeAction(applyLabel, KeepGreen, Icons.Filled.Check)
        },
        onLeft = { card -> if (card.row.action == "trash") accept(card) else reject(card) },
        onRight = { card -> if (card.row.action == "trash") reject(card) else accept(card) },
        onTap = { card -> if (card.file != null) open(card) },
        allowLeft = { card -> card.row.action != "trash" || card.file == null || gate.allows(card.file.path) },
        onLeftBlocked = { card ->
            card.file?.let { file -> gate.block(file.path, trash = { accept(card) }, open = { open(card) }) }
        },
        modifier = modifier
    ) { card -> SuggestionContent(card) }
    TrashGateDialog(gate)
}

private fun report(context: android.content.Context, result: Result<Unit>) {
    result.exceptionOrNull()?.let { Toast.makeText(context, it.message, Toast.LENGTH_LONG).show() }
}

@Composable
private fun SuggestionContent(card: SuggestionCard) {
    val row = card.row
    val file = card.file
    val badge = when (row.action) {
        "trash" -> stringResource(R.string.claude_action_trash)
        "move" -> stringResource(R.string.claude_action_move, row.targetFolder.orEmpty())
        "rename" -> stringResource(R.string.claude_action_rename, row.newName.orEmpty())
        else -> stringResource(R.string.claude_action_keep)
    }
    if (file == null) {
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(badge, style = MaterialTheme.typography.titleMedium)
            Text(stringResource(R.string.claude_missing_file, row.fileId))
            row.reason?.let { Text(it) }
        }
        return
    }
    FileCardContent(
        path = file.path,
        name = file.name,
        sizeBytes = file.sizeBytes,
        modifiedAt = file.modifiedAt,
        category = categoryOf(file.category),
        badge = badge,
        reason = listOfNotNull(row.reason, stringResource(R.string.review_tap_to_open)).joinToString("\n")
    )
}
