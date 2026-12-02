package com.cleanpilot.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Android
import androidx.compose.material.icons.outlined.AudioFile
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FolderZip
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.InsertDriveFile
import androidx.compose.material.icons.outlined.Movie
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.decode.VideoFrameDecoder
import coil.request.ImageRequest
import com.cleanpilot.core.FileCategory
import java.io.File

fun FileCategory.icon(): ImageVector = when (this) {
    FileCategory.IMAGES -> Icons.Outlined.Image
    FileCategory.VIDEOS -> Icons.Outlined.Movie
    FileCategory.AUDIO -> Icons.Outlined.AudioFile
    FileCategory.DOCUMENTS -> Icons.Outlined.Description
    FileCategory.APKS -> Icons.Outlined.Android
    FileCategory.ARCHIVES -> Icons.Outlined.FolderZip
    FileCategory.OTHERS -> Icons.Outlined.InsertDriveFile
}

fun categoryOf(name: String): FileCategory =
    runCatching { FileCategory.valueOf(name) }.getOrDefault(FileCategory.OTHERS)

@Composable
fun FileThumb(path: String, category: FileCategory, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(12.dp)
    Box(
        modifier = modifier.clip(shape).background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center
    ) {
        if (category == FileCategory.IMAGES || category == FileCategory.VIDEOS) {
            val request = ImageRequest.Builder(LocalContext.current)
                .data(File(path))
                .apply { if (category == FileCategory.VIDEOS) decoderFactory(VideoFrameDecoder.Factory()) }
                .crossfade(true)
                .build()
            AsyncImage(
                model = request,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize()
            )
        } else {
            Icon(category.icon(), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
