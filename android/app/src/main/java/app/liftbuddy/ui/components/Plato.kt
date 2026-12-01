package app.liftbuddy.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.liftbuddy.ui.theme.LB

enum class Mood { Happy, Tired }

/**
 * Plato, the weight plate with a headband. Drawn on a 160×170 grid
 * (same geometry as the design canvas) and scaled to [size].
 */
@Composable
fun Plato(mood: Mood = Mood.Happy, size: Dp = 120.dp, modifier: Modifier = Modifier) {
    val desc = if (mood == Mood.Happy) "Plato, the weight-plate mascot" else "Plato looking tired and sweaty"
    Canvas(
        modifier
            .size(width = size, height = size * (170f / 160f))
            .semantics { contentDescription = desc },
    ) {
        val k = this.size.width / 160f
        scale(k, k, pivot = Offset.Zero) { drawPlato(mood) }
    }
}

private fun DrawScope.line(a: Offset, b: Offset, w: Float = 5f) =
    drawLine(LB.Ink, a, b, strokeWidth = w, cap = StrokeCap.Round)

private fun DrawScope.drawPlato(mood: Mood) {
    val ink = LB.Ink
    val tired = mood == Mood.Tired
    val cy = if (tired) 84f else 80f

    // shadow
    drawOval(ink.copy(alpha = 0.15f), topLeft = Offset(32f, 154f), size = Size(96f, 14f))

    // legs + feet
    if (tired) {
        line(Offset(60f, 130f), Offset(48f, 158f)); line(Offset(100f, 130f), Offset(112f, 158f))
        line(Offset(40f, 158f), Offset(54f, 158f)); line(Offset(106f, 158f), Offset(120f, 158f))
        // droopy arms
        line(Offset(22f, 96f), Offset(10f, 122f)); line(Offset(138f, 96f), Offset(150f, 122f))
    } else {
        line(Offset(62f, 128f), Offset(56f, 156f)); line(Offset(98f, 128f), Offset(104f, 156f))
        line(Offset(48f, 156f), Offset(62f, 156f)); line(Offset(98f, 156f), Offset(112f, 156f))
        // arms up holding tiny weights
        line(Offset(22f, 86f), Offset(6f, 62f)); line(Offset(138f, 86f), Offset(154f, 62f))
        drawRoundRect(ink, topLeft = Offset(0f, 50f), size = Size(14f, 22f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(3f))
        drawRoundRect(ink, topLeft = Offset(146f, 50f), size = Size(14f, 22f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(3f))
    }

    // the plate
    drawCircle(LB.Orange, radius = 62f, center = Offset(80f, cy))
    drawCircle(ink, radius = 62f, center = Offset(80f, cy), style = Stroke(5f))
    drawCircle(ink.copy(alpha = 0.35f), radius = 46f, center = Offset(80f, cy), style = Stroke(2.5f))

    // headband
    val top = cy - 28f
    val band = Path().apply {
        moveTo(24f, top); quadraticBezierTo(80f, top - 30f, 136f, top)
        lineTo(132f, top + 12f); quadraticBezierTo(80f, top - 14f, 28f, top + 12f); close()
    }
    drawPath(band, LB.Blue)
    drawPath(band, ink, style = Stroke(4f, join = StrokeJoin.Round))

    if (tired) {
        // squinty eyes, wobbly mouth, sweat drops
        val eyes = Path().apply {
            moveTo(50f, cy); quadraticBezierTo(62f, cy + 8f, 74f, cy)
            moveTo(86f, cy); quadraticBezierTo(98f, cy + 8f, 110f, cy)
        }
        drawPath(eyes, ink, style = Stroke(5f, cap = StrokeCap.Round))
        val mouth = Path().apply { moveTo(66f, cy + 30f); quadraticBezierTo(80f, cy + 20f, 94f, cy + 30f) }
        drawPath(mouth, ink, style = Stroke(5f, cap = StrokeCap.Round))
        drop(Offset(140f, 40f), 9f)
        drop(Offset(150f, 64f), 6f)
    } else {
        for (x in listOf(62f, 98f)) {
            drawCircle(LB.White, radius = 11f, center = Offset(x, cy))
            drawCircle(ink, radius = 11f, center = Offset(x, cy), style = Stroke(4f))
            drawCircle(ink, radius = 5f, center = Offset(x + 3f, cy + 1f))
        }
        val smile = Path().apply { moveTo(64f, cy + 24f); quadraticBezierTo(80f, cy + 38f, 96f, cy + 24f) }
        drawPath(smile, ink, style = Stroke(5f, cap = StrokeCap.Round))
    }
}

private fun DrawScope.drop(tip: Offset, h: Float) {
    val p = Path().apply {
        moveTo(tip.x, tip.y)
        quadraticBezierTo(tip.x + h * 0.7f, tip.y + h * 1.3f, tip.x, tip.y + h * 1.8f)
        quadraticBezierTo(tip.x - h * 0.7f, tip.y + h * 1.3f, tip.x, tip.y)
        close()
    }
    drawPath(p, androidx.compose.ui.graphics.Color(0xFF7FC4F5))
    drawPath(p, LB.Ink, style = Stroke(2.5f))
}
