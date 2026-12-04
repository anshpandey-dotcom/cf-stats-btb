package com.transcriptgrabber.ui.debug

import android.os.Build
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.Terminal
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.transcriptgrabber.container
import com.transcriptgrabber.data.youtube.YouTubeConfig
import com.transcriptgrabber.ui.common.Actions
import com.transcriptgrabber.ui.common.EmptyState
import com.transcriptgrabber.ui.theme.MonoStyle

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DebugScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val log = context.container.debugLog
    val entries by log.entries.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text("Debug log") },
            navigationIcon = {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back") }
            },
            actions = {
                IconButton(onClick = {
                    val version = runCatching {
                        context.packageManager.getPackageInfo(context.packageName, 0).versionName
                    }.getOrNull()
                    val header = "Transcript Grabber $version, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}), " +
                        "player client ${YouTubeConfig.android.name} ${YouTubeConfig.android.version}, " +
                        "web client ${YouTubeConfig.web.version}"
                    Actions.copy(context, "Debug log", log.export(header))
                }) { Icon(Icons.Outlined.ContentCopy, contentDescription = "Copy log") }
                IconButton(onClick = log::clear) { Icon(Icons.Outlined.DeleteSweep, contentDescription = "Clear log") }
            }
        )
        if (entries.isEmpty()) {
            EmptyState(Icons.Outlined.Terminal, "No requests yet. Fetch a transcript and every call shows up here.")
            return
        }
        LazyColumn(contentPadding = PaddingValues(12.dp)) {
            items(entries.reversed()) { entry ->
                Text(
                    entry.line(),
                    style = MonoStyle,
                    color = if (entry.status.firstOrNull()?.isDigit() == true && entry.status.startsWith("2")) {
                        MaterialTheme.colorScheme.onSurface
                    } else if (entry.status == "info") {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.error
                    },
                    modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)
                )
                HorizontalDivider()
            }
        }
    }
}
