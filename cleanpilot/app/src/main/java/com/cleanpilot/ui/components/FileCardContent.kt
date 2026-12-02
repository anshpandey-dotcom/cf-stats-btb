package com.cleanpilot.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AssistChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.cleanpilot.core.FileCategory
import com.cleanpilot.core.Format

@Composable
fun FileCardContent(
    path: String,
    name: String,
    sizeBytes: Long,
    modifiedAt: Long,
    category: FileCategory,
    badge: String?,
    reason: String?,
    extra: (@Composable () -> Unit)? = null
) {
    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp).padding(bottom = 76.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        FileThumb(path, category, Modifier.fillMaxWidth().weight(1f))
        if (badge != null) AssistChip(onClick = {}, label = { Text(badge) })
        Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(
            "${Format.bytes(sizeBytes)}  •  ${Format.date(modifiedAt)}",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            path,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        if (!reason.isNullOrBlank()) Text(reason, style = MaterialTheme.typography.bodyMedium)
        extra?.invoke()
    }
}
