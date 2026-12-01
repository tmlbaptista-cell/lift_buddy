package app.liftbuddy.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.sp
import app.liftbuddy.ui.components.Caption
import app.liftbuddy.ui.components.HotPink
import app.liftbuddy.ui.components.TascaGold
import app.liftbuddy.ui.components.TascaNavy
import app.liftbuddy.ui.components.TascaNight
import app.liftbuddy.ui.components.Tasqueiro
import app.liftbuddy.ui.components.Mood
import app.liftbuddy.ui.components.Plato
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.Palettes
import app.liftbuddy.ui.theme.SkinId
import app.liftbuddy.ui.theme.SkinState
import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.components.screenBg
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.rust.AiTestStage
import app.liftbuddy.rust.AiTestResult
import app.liftbuddy.rust.Experience
import app.liftbuddy.rust.Goal
import app.liftbuddy.rust.CoachProfile
import app.liftbuddy.ui.components.ToggleChip
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import app.liftbuddy.rust.AiSettings
import app.liftbuddy.rust.AiProvider
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.theme.LB

/** Where to get a key for each AI, in one line. */
private fun AiProvider.howTo(): String = when (this) {
    AiProvider.GEMINI -> "Free key: aistudio.google.com → Get API key."
    AiProvider.CLAUDE -> "Key: console.anthropic.com → API keys (pay as you go)."
    AiProvider.OPEN_AI -> "Key: platform.openai.com → API keys (pay as you go)."
    AiProvider.COMPATIBLE -> "Any OpenAI-compatible server: OpenRouter (https://openrouter.ai/api/v1), Mistral, Groq, or a model on your own computer with Ollama (http://<pc-ip>:11434/v1) or LM Studio. A key is only needed if the server asks for one."
}

private fun AiProvider.label(): String = when (this) {
    AiProvider.GEMINI -> "Gemini"
    AiProvider.CLAUDE -> "Claude"
    AiProvider.OPEN_AI -> "ChatGPT"
    AiProvider.COMPATIBLE -> "Other"
}

private fun AiProvider.company(): String = when (this) {
    AiProvider.GEMINI -> "Google"
    AiProvider.CLAUDE -> "Anthropic"
    AiProvider.OPEN_AI -> "OpenAI"
    AiProvider.COMPATIBLE -> "the server you enter"
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(vm: AppViewModel, onBack: () -> Unit) {
    var picked by remember { mutableStateOf(vm.ai?.provider ?: AiProvider.GEMINI) }
    var shown by remember { mutableStateOf<AiSettings?>(null) }
    var key by remember { mutableStateOf("") }
    var model by remember { mutableStateOf("") }
    var base by remember { mutableStateOf("") }
    var testing by remember { mutableStateOf(false) }
    var test by remember { mutableStateOf<AiTestResult?>(null) }
    // Load the picked provider's saved settings (each provider keeps its own key).
    LaunchedEffect(picked) { test = null }
    LaunchedEffect(picked, vm.ai) {
        vm.loadAiFor(picked) { s -> shown = s; model = s.model; base = s.baseUrl; key = "" }
    }
    val inUse = vm.ai?.provider == picked && vm.ai?.ready == true

    Column(
        Modifier.fillMaxSize().screenBg(LB.Sky).statusBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row { RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back", onBack, size = 42.dp) }
        LookSection()

        Text("AI coach", style = MaterialTheme.typography.displaySmall)
        Text(
            "Pick an AI for tune-ups mid-workout, targets for next time and plan reviews. Everything else in the app works without it.",
            style = MaterialTheme.typography.bodyMedium,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            AiProvider.entries.forEach { p ->
                ToggleChip(p.label() + if (vm.ai?.provider == p && vm.ai?.ready == true) " ✓" else "", picked == p, onClick = { picked = p })
            }
        }
        Text(picked.howTo(), style = MaterialTheme.typography.bodySmall)
        val sh = shown
        Text(
            when {
                sh == null -> " "
                inUse -> "In use" + if (sh.hasKey) " · key ${sh.keyHint}" else ""
                sh.hasKey -> "Key saved (${sh.keyHint}) · not in use"
                else -> "No key yet"
            },
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.fillMaxWidth().chunky(if (inUse) LB.Lime else LB.White).padding(14.dp),
        )
        if (picked == AiProvider.COMPATIBLE) {
            ChunkyField(base, { base = it.trim() }, label = "Server address", placeholder = "https://openrouter.ai/api/v1")
        }
        ChunkyField(
            key, { key = it.trim() },
            label = when {
                sh?.hasKey == true -> "Replace key"
                picked == AiProvider.COMPATIBLE -> "API key (if needed)"
                else -> "API key"
            },
            placeholder = when (picked) {
                AiProvider.GEMINI -> "AIza…"
                AiProvider.CLAUDE -> "sk-ant-…"
                AiProvider.OPEN_AI -> "sk-…"
                AiProvider.COMPATIBLE -> "optional"
            },
            keyboard = KeyboardType.Password,
        )
        ChunkyField(
            model, { model = it.trim() },
            label = "Model",
            placeholder = sh?.defaultModel?.takeIf { it.isNotEmpty() } ?: "e.g. llama3.1:8b",
        )
        Text(
            "When you ask, your plans, the last few sessions of each exercise, your notes and this week's sets are sent to ${picked.company()} with your key. Nothing is sent otherwise. Keys stay on this phone.",
            style = MaterialTheme.typography.bodySmall,
        )
        // Test before saving (typed key) or the saved key (nothing typed).
        ChunkyButton(
            when {
                testing -> "TESTING…"
                key.isNotEmpty() || sh?.hasKey != true -> "TEST CONNECTION"
                else -> "TEST SAVED KEY"
            },
            enabled = !testing,
            color = LB.White,
            onClick = {
                testing = true
                test = null
                vm.testAi(picked, key.takeIf { it.isNotEmpty() }, model, base.takeIf { picked == AiProvider.COMPATIBLE }) {
                    test = it
                    testing = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        )
        test?.let { t -> TestResultCard(t, current = model.ifEmpty { sh?.model.orEmpty() }, onPick = { model = it }) }
        ChunkyButton(
            if (inUse) "SAVE" else "USE ${picked.label().uppercase()}",
            onClick = {
                vm.saveAi(picked, key.takeIf { it.isNotEmpty() }, model, base.takeIf { picked == AiProvider.COMPATIBLE })
                key = ""
            },
            modifier = Modifier.fillMaxWidth(),
        )
        if (sh?.hasKey == true) {
            ChunkyButton("Remove key", onClick = { vm.saveAi(picked, "", model, null) }, color = LB.White, modifier = Modifier.fillMaxWidth())
        }

        vm.profile?.let { ProfileSection(it, onSave = vm::saveProfile) }
    }
}

/** What the connection test found, with the key's models to tap. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TestResultCard(t: AiTestResult, current: String, onPick: (String) -> Unit) {
    val where = when (t.stage) {
        AiTestStage.OK -> "Working"
        AiTestStage.CONFIG -> "Check your settings"
        AiTestStage.AUTH -> "Key problem"
        AiTestStage.MODEL -> "Model problem"
        AiTestStage.QUOTA -> "Quota or billing"
        AiTestStage.FORMAT -> "Request not accepted"
        AiTestStage.NETWORK -> "Connection problem"
    }
    Column(
        Modifier.fillMaxWidth().chunky(if (t.ok) LB.Lime else LB.Pink, radius = 18.dp).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text((if (t.ok) "✓ " else "✕ ") + where + (t.status?.let { " · $it" } ?: ""), style = MaterialTheme.typography.titleMedium)
        Text(t.message, style = MaterialTheme.typography.bodyMedium)
        t.detail?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        if (t.availableModels.isNotEmpty()) {
            Text("Models on this key (tap to use, then Save):", style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                t.availableModels.forEach { m -> ToggleChip(m, m == current, onClick = { onPick(m) }) }
            }
        }
    }
}

private fun Goal.label() = when (this) {
    Goal.MUSCLE -> "Build muscle"
    Goal.STRENGTH -> "Get stronger"
    Goal.GENERAL -> "Stay fit"
    Goal.FAT_LOSS -> "Lose fat, keep muscle"
}

private fun Experience.label() = when (this) {
    Experience.BEGINNER -> "Under 1 year"
    Experience.INTERMEDIATE -> "1–4 years"
    Experience.ADVANCED -> "4+ years"
}

/** About you: the coach reads this with every question. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProfileSection(start: CoachProfile, onSave: (CoachProfile) -> Unit) {
    var p by remember(start) { mutableStateOf(start) }
    var age by remember(start) { mutableStateOf(start.age?.toString().orEmpty()) }
    Text("About you", style = MaterialTheme.typography.displaySmall)
    Text("The coach reads this every time you ask. All optional.", style = MaterialTheme.typography.bodyMedium)

    Text("Goal", style = MaterialTheme.typography.titleMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Goal.entries.forEach { g -> ToggleChip(g.label(), p.goal == g, onClick = { p = p.copy(goal = g) }) }
    }
    Text("Training for", style = MaterialTheme.typography.titleMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Experience.entries.forEach { e -> ToggleChip(e.label(), p.experience == e, onClick = { p = p.copy(experience = e) }) }
    }
    Text("Days a week", style = MaterialTheme.typography.titleMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        (2..7).forEach { d ->
            ToggleChip("$d", p.daysPerWeek?.toInt() == d, onClick = {
                p = p.copy(daysPerWeek = if (p.daysPerWeek?.toInt() == d) null else d.toUByte())
            })
        }
    }
    Text("Minutes per workout", style = MaterialTheme.typography.titleMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(30, 45, 60, 75, 90).forEach { m ->
            ToggleChip("$m", p.sessionMinutes?.toInt() == m, onClick = {
                p = p.copy(sessionMinutes = if (p.sessionMinutes?.toInt() == m) null else m.toUShort())
            })
        }
    }
    ChunkyField(age, { age = it.filter(Char::isDigit).take(3) }, label = "Age", placeholder = "optional", keyboard = KeyboardType.Number)
    ChunkyField(
        p.limits, { p = p.copy(limits = it.take(300)) },
        label = "Injuries or limits",
        placeholder = "e.g. left shoulder impingement, no barbell at my gym",
    )
    Row(
        Modifier.fillMaxWidth().outlined(radius = 16.dp).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(end = 10.dp)) {
            Text("Review after each workout", style = MaterialTheme.typography.titleMedium)
            Text("When you finish, the coach gives feedback and suggests next time. Nothing changes until you tap Apply.", style = MaterialTheme.typography.bodySmall)
        }
        Switch(checked = p.reviewAfterWorkout, onCheckedChange = { p = p.copy(reviewAfterWorkout = it) })
    }
    ChunkyButton(
        "SAVE ABOUT YOU",
        onClick = { onSave(p.copy(age = age.toIntOrNull()?.takeIf { it in 12..100 }?.toUByte())) },
        modifier = Modifier.fillMaxWidth(),
    )
}

/** Skin picker + animation switch. Same app either way; only the look and voice change. */
@Composable
private fun LookSection() {
    val context = LocalContext.current
    Text("Look", style = MaterialTheme.typography.displaySmall)
    Row(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SkinId.entries.forEach { skin ->
            val selected = SkinState.id == skin
            Column(
                Modifier.weight(1f)
                    .then(if (selected) Modifier.chunky(LB.White, radius = 18.dp, shadowColor = when (skin) { SkinId.DRAMA -> HotPink; SkinId.TASCA -> TascaGold; else -> LB.Shadow }) else Modifier.outlined(LB.White.copy(alpha = 0.75f), radius = 18.dp))
                    .selectable(selected = selected, role = Role.RadioButton) { SkinState.setSkin(context, skin) }
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                SkinPreview(skin)
                Text(skin.label, style = MaterialTheme.typography.titleMedium)
                Text(skin.blurb, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
    Row(
        Modifier.fillMaxWidth().chunky(LB.White).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(end = 10.dp)) {
            Text(
                when {
                    SkinState.isDrama -> "Island vibes (animations)"
                    SkinState.isTasca -> "Animações"
                    else -> "Animations"
                },
                style = MaterialTheme.typography.titleMedium,
            )
            Text(
                if (!SkinState.systemAllowsMotion) "Off because your phone's \"Remove animations\" setting is on."
                else if (SkinState.isTasca) "Luzes a piscar e o tasqueiro a brindar. Off is calmer and easier on the battery."
                else "Waves, floating hearts, pop-in captions. Off is calmer and easier on the battery."
                ,
                style = MaterialTheme.typography.bodySmall,
            )
        }
        Switch(
            checked = SkinState.motionSetting && SkinState.systemAllowsMotion,
            enabled = SkinState.systemAllowsMotion,
            onCheckedChange = { SkinState.setMotion(context, it) },
            colors = SwitchDefaults.colors(
                checkedTrackColor = LB.Orange,
                checkedThumbColor = LB.White,
                checkedBorderColor = LB.Ink,
                uncheckedTrackColor = LB.Grey,
                uncheckedBorderColor = LB.Ink,
                uncheckedThumbColor = LB.Ink,
            ),
        )
    }
}

/** Little swatch of each skin. */
@Composable
private fun SkinPreview(skin: SkinId) {
    val shape = RoundedCornerShape(12.dp)
    Box(
        Modifier.fillMaxWidth().height(84.dp).clip(shape).border(2.5.dp, LB.Ink, shape),
        contentAlignment = Alignment.Center,
    ) {
        when (skin) {
            SkinId.CLASSIC -> {
                Box(Modifier.matchParentSize().background(Palettes.classic.sky))
                Plato(Mood.Happy, size = 54.dp)
            }
            SkinId.DRAMA -> {
                Box(
                    Modifier.matchParentSize().background(
                        Brush.verticalGradient(0f to Color(0xFFFFB3CF), 0.6f to Color(0xFFFFE0B0), 0.6f to Color(0xFF8BE6EC), 1f to Color(0xFF45C6D8)),
                    ),
                )
                Caption("두근두근 ♥", fontSize = 18.sp)
            }
            SkinId.TASCA -> {
                Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(TascaNavy, TascaNight))))
                Tasqueiro(Mood.Happy, size = 70.dp)
            }
        }
    }
}
