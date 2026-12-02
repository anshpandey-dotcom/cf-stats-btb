package com.cleanpilot.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

private val Green = Color(0xFF1F7A5C)
private val GreenLight = Color(0xFF7ED3B2)

private val LightColors = lightColorScheme(
    primary = Green,
    secondary = Color(0xFF4F6358),
    tertiary = Color(0xFF3C6472),
    background = Color(0xFFF6F8F7),
    surface = Color(0xFFF6F8F7)
)

private val DarkColors = darkColorScheme(
    primary = GreenLight,
    secondary = Color(0xFFB6CCBF),
    tertiary = Color(0xFFA4CDDD)
)

val TrashRed = Color(0xFFC62828)
val KeepGreen = Color(0xFF2E7D32)

@Composable
fun CleanPilotTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val context = LocalContext.current
    val colors = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        dark -> DarkColors
        else -> LightColors
    }
    MaterialTheme(colorScheme = colors, content = content)
}
