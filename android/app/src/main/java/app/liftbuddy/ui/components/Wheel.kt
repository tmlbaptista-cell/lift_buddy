package app.liftbuddy.ui.components

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

private val ItemHeight = 46.dp
private const val VISIBLE = 5

/**
 * A scroll wheel: flick to spin, it snaps to the value in the middle band and
 * ticks (haptic) on every value. Tap a value to jump to it. TalkBack reads the
 * current value and offers Increase / Decrease actions.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Wheel(
    values: List<String>,
    selected: Int,
    onSelect: (Int) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    width: Dp = 96.dp,
) {
    if (values.isEmpty()) return
    val start = selected.coerceIn(0, values.lastIndex)
    val state = rememberLazyListState(initialFirstVisibleItemIndex = start)
    val fling = rememberSnapFlingBehavior(lazyListState = state)
    val itemPx = with(LocalDensity.current) { ItemHeight.toPx() }
    val center by remember {
        derivedStateOf {
            val i = state.firstVisibleItemIndex + if (state.firstVisibleItemScrollOffset > itemPx / 2) 1 else 0
            i.coerceIn(0, values.lastIndex)
        }
    }
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val select by rememberUpdatedState(onSelect)
    LaunchedEffect(state) {
        var first = true
        snapshotFlow { center }.distinctUntilChanged().collect {
            if (!first) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            first = false
            select(it)
        }
    }

    Column(modifier.width(width), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall)
        Box(
            Modifier.width(width).height(ItemHeight * VISIBLE)
                .clearAndSetSemantics {
                    contentDescription = label
                    stateDescription = values[center]
                    customActions = listOf(
                        CustomAccessibilityAction("Increase") {
                            scope.launch { state.animateScrollToItem((center + 1).coerceAtMost(values.lastIndex)) }; true
                        },
                        CustomAccessibilityAction("Decrease") {
                            scope.launch { state.animateScrollToItem((center - 1).coerceAtLeast(0)) }; true
                        },
                    )
                },
            contentAlignment = Alignment.Center,
        ) {
            // The selection band.
            Box(
                Modifier.fillMaxWidth().height(ItemHeight)
                    .background(LB.InputFill, RoundedCornerShape(skinRadius(12.dp)))
                    .border(2.5.dp, LB.Ink, RoundedCornerShape(skinRadius(12.dp))),
            )
            LazyColumn(
                state = state,
                flingBehavior = fling,
                contentPadding = PaddingValues(vertical = ItemHeight * (VISIBLE / 2)),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Top,
                modifier = Modifier.fillMaxWidth().height(ItemHeight * VISIBLE),
            ) {
                items(values.size) { i ->
                    val d = kotlin.math.abs(i - center)
                    Box(
                        Modifier.fillMaxWidth().height(ItemHeight)
                            .clickable { scope.launch { state.animateScrollToItem(i) } },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            values[i],
                            style = Numbers.copy(
                                fontSize = if (d == 0) 26.sp else 19.sp,
                                fontWeight = if (d == 0) FontWeight.ExtraBold else FontWeight.SemiBold,
                                color = if (d == 0) LB.Ink else LB.Muted.copy(alpha = if (d == 1) 1f else 0.55f),
                            ),
                        )
                    }
                }
            }
        }
    }
}
