package com.cleanpilot.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CleaningServices
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.FolderCopy
import androidx.compose.material.icons.filled.Home
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.cleanpilot.AppContainer
import com.cleanpilot.R
import com.cleanpilot.ui.history.HistoryScreen
import com.cleanpilot.ui.home.HomeScreen
import com.cleanpilot.ui.organize.OrganizeScreen
import com.cleanpilot.ui.permission.PermissionScreen
import com.cleanpilot.ui.preview.PreviewScreen
import com.cleanpilot.ui.review.ReviewScreen
import com.cleanpilot.ui.settings.SettingsScreen
import com.cleanpilot.ui.suggestions.SuggestionsScreen
import com.cleanpilot.ui.trash.TrashScreen

private enum class Tab(val route: String, val label: Int, val icon: ImageVector) {
    HOME("home", R.string.tab_home, Icons.Filled.Home),
    CLEAN("clean", R.string.tab_review, Icons.Filled.CleaningServices),
    CLAUDE("claude", R.string.tab_claude, Icons.Filled.AutoAwesome),
    ORGANIZE("organize", R.string.tab_organize, Icons.Filled.FolderCopy),
    TRASH("trash", R.string.tab_trash, Icons.Filled.Delete)
}

@Composable
fun CleanPilotRoot(container: AppContainer) {
    var granted by remember { mutableStateOf(container.permissions.hasAllFilesAccess()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        granted = container.permissions.hasAllFilesAccess()
    }
    if (!granted) {
        PermissionScreen(container.permissions) { granted = true }
        return
    }

    val nav = rememberNavController()
    val backStack by nav.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route

    val goTab: (Tab) -> Unit = { tab ->
        nav.navigate(tab.route) {
            popUpTo(nav.graph.findStartDestination().id) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }
    val openPreview = { nav.navigate("preview") }

    Scaffold(
        bottomBar = {
            if (currentRoute != "preview") NavigationBar {
                Tab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = currentRoute == tab.route ||
                            (tab == Tab.ORGANIZE && currentRoute == "history") ||
                            (tab == Tab.HOME && currentRoute == "settings"),
                        onClick = { goTab(tab) },
                        icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(stringResource(tab.label)) }
                    )
                }
            }
        }
    ) { padding ->
        NavHost(
            nav,
            startDestination = Tab.HOME.route,
            modifier = if (currentRoute == "preview") Modifier else Modifier.padding(padding)
        ) {
            composable(Tab.HOME.route) { HomeScreen(container) { nav.navigate("settings") } }
            composable(Tab.CLEAN.route) { ReviewScreen(container, openPreview) { goTab(Tab.CLAUDE) } }
            composable(Tab.CLAUDE.route) { SuggestionsScreen(container, openPreview) }
            composable(Tab.ORGANIZE.route) { OrganizeScreen(container) { nav.navigate("history") } }
            composable(Tab.TRASH.route) { TrashScreen(container) }
            composable("history") { HistoryScreen(container) { nav.popBackStack() } }
            composable("settings") { SettingsScreen(container) { nav.popBackStack() } }
            composable("preview") { PreviewScreen(container) { nav.popBackStack() } }
        }
    }
}
