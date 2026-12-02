package com.cleanpilot.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.cleanpilot.ui.theme.KeepGreen
import com.cleanpilot.ui.theme.TrashRed
import kotlin.math.abs
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

data class SwipeAction(val label: String, val color: Color, val icon: ImageVector)

object SwipeDefaults {
    fun trash(label: String) = SwipeAction(label, TrashRed, Icons.Filled.Close)
    fun keep(label: String) = SwipeAction(label, KeepGreen, Icons.Filled.Check)
}

@Composable
fun <T> SwipeDeck(
    items: List<T>,
    itemKey: (T) -> Any,
    left: (T) -> SwipeAction?,
    right: (T) -> SwipeAction,
    onLeft: (T) -> Unit,
    onRight: (T) -> Unit,
    modifier: Modifier = Modifier,
    onTap: (T) -> Unit = {},
    allowLeft: (T) -> Boolean = { true },
    onLeftBlocked: (T) -> Unit = {},
    content: @Composable (T) -> Unit
) {
    val top = items.firstOrNull() ?: return
    val next = items.getOrNull(1)
    val scope = rememberCoroutineScope()
    val widthPx = with(LocalDensity.current) { LocalConfiguration.current.screenWidthDp.dp.toPx() }
    val threshold = widthPx * 0.3f

    Column(modifier = modifier) {
        Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            if (next != null) {
                key(itemKey(next)) {
                    ElevatedCard(
                        modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp)
                            .graphicsLayer { scaleX = 0.95f; scaleY = 0.95f; alpha = 0.6f }
                    ) { content(next) }
                }
            }
            key(itemKey(top)) {
                val offset = remember { Animatable(0f) }
                val leftAction = left(top)
                val rightAction = right(top)
                fun fling(toLeft: Boolean) {
                    if (toLeft && (leftAction == null || !allowLeft(top))) {
                        scope.launch { offset.animateTo(0f) }
                        if (leftAction != null) onLeftBlocked(top)
                        return
                    }
                    scope.launch {
                        offset.animateTo(if (toLeft) -widthPx * 1.5f else widthPx * 1.5f, tween(220))
                        if (toLeft) onLeft(top) else onRight(top)
                        delay(600)
                        offset.snapTo(0f)
                    }
                }
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                        .graphicsLayer {
                            translationX = offset.value
                            rotationZ = offset.value / widthPx * 12f
                        }
                        .pointerInput(Unit) { detectTapGestures(onTap = { onTap(top) }) }
                        .pointerInput(Unit) {
                            detectDragGestures(
                                onDragEnd = {
                                    when {
                                        offset.value < -threshold -> fling(true)
                                        offset.value > threshold -> fling(false)
                                        else -> scope.launch { offset.animateTo(0f) }
                                    }
                                },
                                onDragCancel = { scope.launch { offset.animateTo(0f) } },
                                onDrag = { change, drag ->
                                    change.consume()
                                    val next = offset.value + drag.x
                                    scope.launch { offset.snapTo(if (leftAction == null) next.coerceAtLeast(0f) else next) }
                                }
                            )
                        }
                ) {
                    ElevatedCard(modifier = Modifier.fillMaxSize()) { content(top) }
                    val progress = (offset.value / threshold).coerceIn(-1f, 1f)
                    if (abs(progress) > 0.05f) {
                        val action = if (progress < 0) leftAction else rightAction
                        if (action != null) Text(
                            text = action.label.uppercase(),
                            color = action.color,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .align(if (progress < 0) Alignment.TopEnd else Alignment.TopStart)
                                .padding(24.dp)
                                .alpha(abs(progress))
                        )
                    }
                }
                Row(
                    modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (leftAction != null) DeckButton(leftAction, Modifier.weight(1f)) { fling(true) }
                    DeckButton(rightAction, Modifier.weight(1f)) { fling(false) }
                }
            }
        }
        Spacer(Modifier.height(4.dp))
    }
}

@Composable
private fun DeckButton(action: SwipeAction, modifier: Modifier, onClick: () -> Unit) {
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.height(52.dp),
        colors = ButtonDefaults.filledTonalButtonColors(containerColor = action.color.copy(alpha = 0.15f), contentColor = action.color)
    ) {
        Icon(action.icon, contentDescription = null)
        Spacer(Modifier.width(8.dp))
        Text(action.label)
    }
}
