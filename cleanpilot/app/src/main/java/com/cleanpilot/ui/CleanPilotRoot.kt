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
import com.cleanpilot.ui.cleanup.CleanupScreen
import com.cleanpilot.ui.history.HistoryScreen
import com.cleanpilot.ui.home.HomeScreen
import com.cleanpilot.ui.organize.OrganizeScreen
import com.cleanpilot.ui.permission.PermissionScreen
import com.cleanpilot.ui.suggestions.SuggestionsScreen
import com.cleanpilot.ui.trash.TrashScreen

private enum class Tab(val route: String, val label: Int, val icon: ImageVector) {
    HOME("home", R.string.tab_home, Icons.Filled.Home),
    CLEAN("clean", R.string.tab_clean, Icons.Filled.CleaningServices),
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

    Scaffold(
        bottomBar = {
            NavigationBar {
                Tab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = currentRoute == tab.route || (tab == Tab.ORGANIZE && currentRoute == "history"),
                        onClick = {
                            nav.navigate(tab.route) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(stringResource(tab.label)) }
                    )
                }
            }
        }
    ) { padding ->
        NavHost(nav, startDestination = Tab.HOME.route, modifier = Modifier.padding(padding)) {
            composable(Tab.HOME.route) { HomeScreen(container) }
            composable(Tab.CLEAN.route) { CleanupScreen(container) }
            composable(Tab.CLAUDE.route) { SuggestionsScreen(container) }
            composable(Tab.ORGANIZE.route) { OrganizeScreen(container) { nav.navigate("history") } }
            composable(Tab.TRASH.route) { TrashScreen(container) }
            composable("history") { HistoryScreen(container) { nav.popBackStack() } }
        }
    }
}
