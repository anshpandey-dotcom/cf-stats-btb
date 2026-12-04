package com.transcriptgrabber.ui

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.transcriptgrabber.domain.LinkTarget
import com.transcriptgrabber.ui.debug.DebugScreen
import com.transcriptgrabber.ui.history.HistoryScreen
import com.transcriptgrabber.ui.home.HomeScreen
import com.transcriptgrabber.ui.home.HomeViewModel
import com.transcriptgrabber.ui.progress.ProgressScreen
import com.transcriptgrabber.ui.settings.SettingsScreen
import com.transcriptgrabber.ui.theme.TranscriptTheme
import com.transcriptgrabber.ui.video.VideoScreen
import kotlinx.coroutines.flow.MutableStateFlow

object Routes {
    const val HOME = "home"
    const val HISTORY = "history"
    const val SETTINGS = "settings"
    const val VIDEO = "video"
    const val PROGRESS = "progress"
    const val DEBUG = "debug"
}

private data class Tab(val route: String, val label: String, val selected: ImageVector, val unselected: ImageVector)

private val tabs = listOf(
    Tab(Routes.HOME, "Home", Icons.Filled.Home, Icons.Outlined.Home),
    Tab(Routes.HISTORY, "History", Icons.Filled.History, Icons.Outlined.History),
    Tab(Routes.SETTINGS, "Settings", Icons.Filled.Settings, Icons.Outlined.Settings)
)

@Composable
fun AppRoot(viewModel: HomeViewModel, navigationRequests: MutableStateFlow<String?>) {
    val settings by viewModel.settings.collectAsStateWithLifecycle()
    TranscriptTheme(settings.theme) {
        val nav = rememberNavController()
        val snackbar = remember { SnackbarHostState() }
        val request by navigationRequests.collectAsState()
        val backStack by nav.currentBackStackEntryAsState()
        val current = backStack?.destination?.route
        var lastVideo by remember { mutableStateOf<LinkTarget.Video?>(null) }

        LaunchedEffect(request) {
            val route = request ?: return@LaunchedEffect
            if (route == Routes.HOME) switchTab(nav, Routes.HOME) else nav.navigate(route) { launchSingleTop = true }
            navigationRequests.value = null
        }

        Scaffold(
            snackbarHost = { SnackbarHost(snackbar) },
            bottomBar = {
                if (current in tabs.map { it.route }) {
                    NavigationBar {
                        tabs.forEach { tab ->
                            val selected = current == tab.route
                            NavigationBarItem(
                                selected = selected,
                                onClick = { switchTab(nav, tab.route) },
                                icon = { Icon(if (selected) tab.selected else tab.unselected, contentDescription = null) },
                                label = { Text(tab.label) }
                            )
                        }
                    }
                }
            }
        ) { padding ->
            NavHost(
                navController = nav,
                startDestination = Routes.HOME,
                modifier = Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding),
                enterTransition = {
                    fadeIn(tween(220)) + slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Start, tween(260), initialOffset = { it / 10 })
                },
                exitTransition = { fadeOut(tween(160)) },
                popEnterTransition = { fadeIn(tween(220)) },
                popExitTransition = {
                    fadeOut(tween(160)) + slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.End, tween(220), targetOffset = { it / 10 })
                }
            ) {
                composable(Routes.HOME) {
                    HomeScreen(
                        viewModel = viewModel,
                        snackbar = snackbar,
                        onOpenVideo = { target ->
                            lastVideo = target
                            viewModel.loadVideo(target)
                            nav.navigate(Routes.VIDEO)
                        },
                        onOpenProgress = { nav.navigate(Routes.PROGRESS) { launchSingleTop = true } },
                        onOpenDebug = { nav.navigate(Routes.DEBUG) }
                    )
                }
                composable(Routes.HISTORY) { HistoryScreen() }
                composable(Routes.SETTINGS) { SettingsScreen(onOpenDebug = { nav.navigate(Routes.DEBUG) }) }
                composable(Routes.VIDEO) {
                    VideoScreen(
                        viewModel = viewModel,
                        snackbar = snackbar,
                        onBack = { nav.popBackStack() },
                        onRetry = { lastVideo?.let(viewModel::loadVideo) }
                    )
                }
                composable(Routes.PROGRESS) { ProgressScreen(onBack = { nav.popBackStack() }) }
                composable(Routes.DEBUG) { DebugScreen(onBack = { nav.popBackStack() }) }
            }
        }
    }
}

private fun switchTab(nav: NavHostController, route: String) {
    nav.navigate(route) {
        popUpTo(nav.graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}
