package com.cleanpilot.ui.preview

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.cleanpilot.R
import com.cleanpilot.core.FileCategory
import com.cleanpilot.preview.FileOpener
import com.cleanpilot.ui.components.icon
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

private val textExtensions = setOf("txt", "md", "json", "xml", "csv", "log", "html", "htm", "yml", "yaml", "ini", "cfg", "properties", "js", "kt", "java", "py", "lang", "mcfunction")

@Composable
fun FileViewer(path: String, category: FileCategory, modifier: Modifier = Modifier) {
    val extension = File(path).extension.lowercase()
    Box(modifier.background(Color.Black), contentAlignment = Alignment.Center) {
        when {
            category == FileCategory.IMAGES -> ZoomableImage(path)
            category == FileCategory.VIDEOS || category == FileCategory.AUDIO -> MediaPlayer(path, category)
            extension == "pdf" -> PdfViewer(path)
            extension in textExtensions -> TextViewer(path)
            else -> OpenWithPlaceholder(path, category)
        }
    }
}

@Composable
private fun ZoomableImage(path: String) {
    var scale by remember(path) { mutableFloatStateOf(1f) }
    var offset by remember(path) { mutableStateOf(Offset.Zero) }
    AsyncImage(
        model = File(path),
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = Modifier
            .fillMaxSize()
            .pointerInput(path) {
                detectTapGestures(onDoubleTap = {
                    if (scale > 1f) {
                        scale = 1f
                        offset = Offset.Zero
                    } else {
                        scale = 2.5f
                    }
                })
            }
            .pointerInput(path) {
                detectTransformGestures { _, pan, zoom, _ ->
                    scale = (scale * zoom).coerceIn(1f, 6f)
                    offset = if (scale == 1f) Offset.Zero else offset + pan
                }
            }
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                translationX = offset.x
                translationY = offset.y
            }
    )
}

@Composable
private fun MediaPlayer(path: String, category: FileCategory) {
    val context = LocalContext.current
    val player = remember(path) {
        ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(Uri.fromFile(File(path))))
            prepare()
        }
    }
    DisposableEffect(player) { onDispose { player.release() } }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        if (category == FileCategory.AUDIO) {
            Icon(category.icon(), contentDescription = null, tint = Color.White, modifier = Modifier.size(96.dp))
        }
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    this.player = player
                    controllerShowTimeoutMs = if (category == FileCategory.AUDIO) 0 else 3000
                    controllerHideOnTouch = category != FileCategory.AUDIO
                    setShutterBackgroundColor(AndroidColor.TRANSPARENT)
                }
            },
            update = { it.player = player },
            modifier = Modifier.fillMaxSize()
        )
    }
}

@Composable
private fun PdfViewer(path: String) {
    val lock = remember(path) { Mutex() }
    val renderer by produceState<PdfRenderer?>(null, path) {
        value = withContext(Dispatchers.IO) {
            runCatching { PdfRenderer(ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY)) }.getOrNull()
        }
    }
    DisposableEffect(renderer) {
        val current = renderer
        onDispose { current?.let { r -> runCatching { r.close() } } }
    }
    val pdf = renderer
    if (pdf == null) {
        CircularProgressIndicator()
        return
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(Color.DarkGray)) {
        val widthPx = with(LocalDensity.current) { maxWidth.toPx().toInt() }
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(pdf.pageCount) { pageIndex ->
                val page by produceState<Bitmap?>(null, pageIndex) {
                    value = withContext(Dispatchers.IO) {
                        lock.withLock {
                            runCatching {
                                pdf.openPage(pageIndex).use { p ->
                                    val height = (widthPx.toFloat() * p.height / p.width).toInt().coerceAtLeast(1)
                                    Bitmap.createBitmap(widthPx, height, Bitmap.Config.ARGB_8888).also { bmp ->
                                        bmp.eraseColor(AndroidColor.WHITE)
                                        p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                    }
                                }
                            }.getOrNull()
                        }
                    }
                }
                val bitmap = page
                if (bitmap != null) {
                    Image(
                        bitmap = bitmap.asImageBitmap(),
                        contentDescription = null,
                        modifier = Modifier.fillMaxWidth().aspectRatio(bitmap.width.toFloat() / bitmap.height)
                    )
                } else {
                    Box(Modifier.fillMaxWidth().aspectRatio(0.707f).background(Color.White))
                }
            }
        }
    }
}

@Composable
private fun TextViewer(path: String) {
    val text by produceState<String?>(null, path) {
        value = withContext(Dispatchers.IO) {
            runCatching {
                File(path).inputStream().use { input ->
                    val buffer = ByteArray(256 * 1024)
                    val read = input.read(buffer).coerceAtLeast(0)
                    String(buffer, 0, read, Charsets.UTF_8)
                }
            }.getOrElse { it.message.orEmpty() }
        }
    }
    val content = text
    if (content == null) {
        CircularProgressIndicator()
        return
    }
    SelectionContainer(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surface)) {
        Text(
            content,
            fontFamily = FontFamily.Monospace,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .horizontalScroll(rememberScrollState())
                .padding(12.dp)
        )
    }
}

@Composable
private fun OpenWithPlaceholder(path: String, category: FileCategory) {
    val context = LocalContext.current
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Icon(category.icon(), contentDescription = null, tint = Color.White, modifier = Modifier.size(96.dp))
        Text(stringResource(R.string.preview_no_inline), color = Color.White)
        OutlinedButton(onClick = { FileOpener.openWith(context, path) }) {
            Text(stringResource(R.string.preview_open_with), color = Color.White)
        }
    }
}
