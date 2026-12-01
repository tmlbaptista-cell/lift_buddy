package app.liftbuddy.ui.components

import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Menu
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import app.liftbuddy.ui.theme.LB

/**
 * A column whose rows you reorder by dragging their handle (≡).
 *
 * Not lazy: meant for plans and workouts (a dozen rows), placed inside a
 * scrolling parent if needed. The handle grabs the drag before the parent
 * scrolls. TalkBack users get "Move up"/"Move down" actions on the handle.
 *
 * [onMove] is called as the dragged row passes its neighbours; the caller
 * swaps the items in its list.
 */
@Composable
fun <T> ReorderableColumn(
    items: List<T>,
    keyOf: (T) -> Any,
    onMove: (from: Int, to: Int) -> Unit,
    modifier: Modifier = Modifier,
    spacing: Dp = 8.dp,
    row: @Composable (item: T, index: Int, dragging: Boolean, handle: @Composable () -> Unit) -> Unit,
) {
    val spacingPx = with(LocalDensity.current) { spacing.toPx() }
    val haptics = LocalHapticFeedback.current
    val heights = remember { mutableStateMapOf<Any, Int>() }
    var draggingKey by remember { mutableStateOf<Any?>(null) }
    var offset by remember { mutableFloatStateOf(0f) }
    val currentItems by rememberUpdatedState(items)
    val currentOnMove by rememberUpdatedState(onMove)

    fun drag(dy: Float) {
        val k = draggingKey ?: return
        offset += dy
        val list = currentItems
        val i = list.indexOfFirst { keyOf(it) == k }
        if (i < 0) return
        if (offset > 0 && i < list.lastIndex) {
            val next = (heights[keyOf(list[i + 1])] ?: 0) + spacingPx
            if (offset > next / 2) {
                currentOnMove(i, i + 1)
                offset -= next
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            }
        } else if (offset < 0 && i > 0) {
            val prev = (heights[keyOf(list[i - 1])] ?: 0) + spacingPx
            if (-offset > prev / 2) {
                currentOnMove(i, i - 1)
                offset += prev
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            }
        }
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(spacing)) {
        items.forEachIndexed { index, item ->
            val k = keyOf(item)
            key(k) {
                val dragging = draggingKey == k
                Box(
                    Modifier
                        .onSizeChanged { heights[k] = it.height }
                        .zIndex(if (dragging) 1f else 0f)
                        .graphicsLayer {
                            translationY = if (dragging) offset else 0f
                            if (dragging) {
                                scaleX = 1.02f
                                scaleY = 1.02f
                            }
                        },
                ) {
                    row(item, index, dragging) {
                        DragHandle(
                            onStart = {
                                draggingKey = k
                                offset = 0f
                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            },
                            onDrag = ::drag,
                            onEnd = {
                                draggingKey = null
                                offset = 0f
                            },
                            canUp = index > 0,
                            canDown = index < items.lastIndex,
                            onMoveUp = { currentOnMove(index, index - 1) },
                            onMoveDown = { currentOnMove(index, index + 1) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun DragHandle(
    onStart: () -> Unit,
    onDrag: (Float) -> Unit,
    onEnd: () -> Unit,
    canUp: Boolean,
    canDown: Boolean,
    onMoveUp: () -> Unit,
    onMoveDown: () -> Unit,
) {
    val start by rememberUpdatedState(onStart)
    val move by rememberUpdatedState(onDrag)
    val end by rememberUpdatedState(onEnd)
    val actions = buildList {
        if (canUp) add(CustomAccessibilityAction("Move up") { onMoveUp(); true })
        if (canDown) add(CustomAccessibilityAction("Move down") { onMoveDown(); true })
    }
    Box(
        Modifier
            .size(44.dp)
            .pointerInput(Unit) {
                detectDragGestures(
                    onDragStart = { start() },
                    onDragEnd = { end() },
                    onDragCancel = { end() },
                    onDrag = { change, amount ->
                        change.consume()
                        move(amount.y)
                    },
                )
            }
            .semantics {
                contentDescription = "Drag to reorder"
                customActions = actions
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(Icons.Filled.Menu, contentDescription = null, tint = LB.Ink)
    }
}
