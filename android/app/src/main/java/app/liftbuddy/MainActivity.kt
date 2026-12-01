package app.liftbuddy

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.screens.ExerciseEditScreen
import app.liftbuddy.ui.screens.CalibrationScreen
import app.liftbuddy.ui.screens.CoachSheet
import app.liftbuddy.ui.screens.ExerciseScreen
import app.liftbuddy.ui.screens.LibraryScreen
import app.liftbuddy.ui.screens.PlanEditorScreen
import app.liftbuddy.ui.screens.PlansScreen
import app.liftbuddy.ui.screens.ProgressScreen
import app.liftbuddy.ui.screens.SettingsScreen
import app.liftbuddy.ui.screens.TodayScreen
import app.liftbuddy.ui.screens.WorkoutScreen
import app.liftbuddy.ui.screens.VolumeScreen
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.SkinState
import app.liftbuddy.ui.components.IslandBackground
import app.liftbuddy.ui.components.TascaBackground
import androidx.compose.ui.graphics.Color
import app.liftbuddy.ui.theme.LiftBuddyTheme

class MainActivity : ComponentActivity() {
    override fun onResume() {
        super.onResume()
        // Pick up a change to the phone's "Remove animations" setting.
        SkinState.refreshSystemMotion(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        SkinState.load(this)
        setContent { LiftBuddyTheme { AppRoot() } }
    }
}

private data class Tab(val route: String, val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab("today", "Today", Icons.Filled.DateRange),
    Tab("library", "Library", Icons.Filled.Search),
    Tab("plans", "Plans", Icons.AutoMirrored.Filled.List),
    Tab("stats", "Stats", Icons.Filled.Star),
)

@Composable
fun AppRoot(vm: AppViewModel = viewModel()) {
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route

    LaunchedEffect(vm.message) {
        vm.message?.let {
            snackbar.showSnackbar(it)
            vm.message = null
        }
    }

    // Swole Mates paints its island once, behind every screen.
    Box(Modifier.fillMaxSize()) {
    if (SkinState.isDrama) IslandBackground()
    if (SkinState.isTasca) TascaBackground()
    // Status-bar icons follow the skin, not the phone's dark mode.
    val view = androidx.compose.ui.platform.LocalView.current
    SideEffect {
        (view.context as? android.app.Activity)?.window?.let { w ->
            androidx.core.view.WindowCompat.getInsetsController(w, view).isAppearanceLightStatusBars = !SkinState.isDark
        }
    }
    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = { if (tabs.any { it.route == route }) BottomBar(nav, route) },
        containerColor = if (SkinState.paintsBackground) Color.Transparent else LB.White,
    ) { inner ->
        Box(Modifier.padding(inner).fillMaxSize()) {
            NavHost(nav, startDestination = "today") {
                composable("today") {
                    TodayScreen(vm, onStart = { vm.startWorkout(); nav.navigate("workout") }, onSettings = { nav.navigate("settings") })
                }
                composable("workout") {
                    WorkoutScreen(vm, onExit = { nav.popBackStack("today", inclusive = false) }, onHowTo = { nav.navigate("exercise/$it") })
                }
                composable("library") {
                    LibraryScreen(vm, onOpen = { nav.navigate("exercise/$it") }, onAdd = { nav.navigate("exercise-edit/new") })
                }
                composable("exercise/{id}") { e ->
                    ExerciseScreen(
                        vm,
                        id = e.arguments?.getString("id").orEmpty(),
                        onBack = { nav.popBackStack() },
                        onEdit = { nav.navigate("exercise-edit/$it") },
                        onCalibrate = { nav.navigate("calibrate/$it") },
                    )
                }
                composable("calibrate/{id}") { e ->
                    CalibrationScreen(vm, id = e.arguments?.getString("id").orEmpty(), onBack = { nav.popBackStack() })
                }
                composable("exercise-edit/{id}") { e ->
                    val id = e.arguments?.getString("id").orEmpty()
                    ExerciseEditScreen(vm, id = id, onDone = { saved ->
                        nav.popBackStack()
                        // A brand-new exercise: show it.
                        if (id == "new" && saved != null) nav.navigate("exercise/$saved")
                    })
                }
                composable("plans") {
                    PlansScreen(vm, onEdit = { nav.navigate("plan/$it") }, onNew = { nav.navigate("plan/new") })
                }
                composable("plan/{id}") { e ->
                    PlanEditorScreen(vm, id = e.arguments?.getString("id").orEmpty(), onDone = { nav.popBackStack() })
                }
                composable("stats") { ProgressScreen(vm, onVolume = { nav.navigate("volume") }) }
                composable("volume") { VolumeScreen(vm, onBack = { vm.cancelOptimize(); nav.popBackStack() }) }
                composable("settings") { SettingsScreen(vm, onBack = { nav.popBackStack() }) }
            }
            CoachSheet(vm, onSettings = { nav.navigate("settings") })
        }
    }
    }
}

@Composable
private fun BottomBar(nav: NavHostController, route: String?) {
    Column(Modifier.windowInsetsPadding(WindowInsets.navigationBars)) {
        HorizontalDivider(thickness = 3.dp, color = LB.Ink)
        NavigationBar(containerColor = LB.White, tonalElevation = 0.dp, modifier = Modifier.fillMaxWidth().height(68.dp), windowInsets = WindowInsets(0)) {
            tabs.forEach { t ->
                val selected = t.route == route
                NavigationBarItem(
                    selected = selected,
                    onClick = {
                        if (!selected) nav.navigate(t.route) {
                            popUpTo("today") { saveState = true }
                            launchSingleTop = true
                            restoreState = true
                        }
                    },
                    icon = { Icon(t.icon, contentDescription = null) },
                    label = { Text(t.label, fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.Medium) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = LB.Ink,
                        selectedTextColor = LB.Ink,
                        indicatorColor = LB.Lime,
                        unselectedIconColor = LB.Muted,
                        unselectedTextColor = LB.Muted,
                    ),
                    modifier = Modifier.background(LB.White),
                )
            }
        }
    }
}
