package app.liftbuddy.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.ui.theme.Fonts
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.SkinState
import kotlin.math.PI
import kotlin.math.sin

/* Swole Mates skin: a sunset island behind every screen, variety-show captions, and a heart for a host. */

val CaptionYellow = Color(0xFFFFE14D)
val HotPink = Color(0xFFFF3D7F)

/** Screen ground: a flat color in Classic; see-through in Swole Mates so the island shows. */
fun Modifier.screenBg(color: Color): Modifier = if (SkinState.paintsBackground) this else this.background(color)

/** One shared 12-second clock for all island motion, or a still frame when motion is off. */
@Composable
private fun islandClock(): State<Float> {
    if (!SkinState.motion) return remember { mutableFloatStateOf(0.3f) }
    val inf = rememberInfiniteTransition(label = "island")
    return inf.animateFloat(0f, 1f, infiniteRepeatable(tween(12_000, easing = LinearEasing)), label = "t")
}

private fun wave(t: Float, cycles: Int, offset: Float = 0f) = sin(2 * PI * (t * cycles + offset)).toFloat()

/**
 * The island: sunset sky, glowing sun, sea with sliding waves and glints,
 * two swaying palms, and hearts drifting up. Drawn on one Canvas, and only
 * the draw phase re-runs each frame.
 */
@Composable
fun IslandBackground(modifier: Modifier = Modifier, night: Boolean = false) {
    val clock = islandClock()
    val moving = SkinState.motion
    Canvas(modifier.fillMaxSize().clearAndSetSemantics { }) {
        val t = clock.value
        val w = size.width
        val h = size.height
        val horizon = h * 0.70f
        val u = w / 390f // design units → px

        // Sky
        val sky = if (night) listOf(Color(0xFF3B1F6E), Color(0xFF7A3B8F), Color(0xFFC4577F))
        else listOf(Color(0xFFFFB3CF), Color(0xFFFFC8A8), Color(0xFFFFE0B0))
        drawRect(Brush.verticalGradient(sky, 0f, horizon), size = Size(w, horizon))

        // Sun, breathing glow
        val sunC = Offset(w * 0.72f, horizon - 20 * u)
        val r = 58 * u
        val glow = 0.5f + 0.5f * wave(t, 3)
        drawCircle(
            Brush.radialGradient(listOf(Color(0xAAFFC07A), Color.Transparent), sunC, r * (1.9f + 0.3f * glow)),
            radius = r * (1.9f + 0.3f * glow), center = sunC,
        )
        val sunColors = if (night) listOf(Color(0xFFFFD6E0), Color(0xFFFF8FA8), Color(0xFFD94F7A))
        else listOf(Color(0xFFFFF6C8), Color(0xFFFFC15E), Color(0xFFFF8A5B))
        drawCircle(Brush.radialGradient(sunColors, sunC, r), radius = r, center = sunC)

        // Sea (kept light enough for ink text to stay readable)
        val sea = if (night) listOf(Color(0xFF6E8FD6), Color(0xFF4E6FB8)) else listOf(Color(0xFF8BE6EC), Color(0xFF45C6D8))
        drawRect(Brush.verticalGradient(sea, horizon, h), topLeft = Offset(0f, horizon), size = Size(w, h - horizon))

        // Foam band at the horizon, sliding left
        val len = w / 4f
        val shift = if (moving) t * 3 * len else 0f
        val foam = Path().apply {
            moveTo(0f, horizon)
            var x = 0f
            while (x <= w) {
                lineTo(x, horizon + 8 * u + 5 * u * sin(2 * PI * ((x + shift) / len)).toFloat())
                x += 6f
            }
            lineTo(w, horizon); close()
        }
        drawPath(foam, if (night) Color(0xE6C4577F) else Color(0xE6FFE7B8))

        // A white wave line further out, sliding the other way
        val line = Path().apply {
            var x = 0f
            moveTo(0f, horizon + 36 * u)
            while (x <= w) {
                lineTo(x, horizon + 36 * u + 4 * u * sin(2 * PI * ((x - shift * 0.66f) / (len * 1.3f))).toFloat())
                x += 6f
            }
        }
        drawPath(line, Color.White.copy(alpha = 0.5f), style = Stroke(3 * u, cap = StrokeCap.Round))

        // Glints on the water
        for (i in 0 until 9) {
            val a = 0.5f + 0.5f * wave(t, 5, i * 0.37f)
            val gx = ((i * 97 + 20) % 360) * u
            val gy = horizon + (60 + (i * 41) % 180) * u
            if (gy < h) drawLine(Color.White.copy(alpha = a), Offset(gx, gy), Offset(gx + (10 + (i % 3) * 8) * u, gy), 3 * u, StrokeCap.Round)
        }

        // Palms, swaying from the base
        val palm = if (night) Color(0xFF1E0B2E) else Color(0xE64A1C4A)
        val sway = if (moving) 3f * wave(t, 2) else 0f
        drawPalm(Offset(-46 * u, horizon - 190 * u), u, sway, palm, mirror = false)
        drawPalm(Offset(318 * u, horizon - 150 * u), u * 0.8f, -sway * 0.8f, palm, mirror = true)

        // Hearts drifting up
        if (moving) {
            for (i in 0 until 8) {
                val p = (t * 1.5f + i / 8f) % 1f
                val hx = ((i * 53 + 14) % 370) * u + 12 * u * wave(t, 2, i / 8f)
                val hy = h + 20 * u - p * (h * 0.95f)
                val alpha = when {
                    p < 0.12f -> p / 0.12f
                    p > 0.8f -> (1f - p) / 0.2f
                    else -> 1f
                } * 0.85f
                val s = (9 + (i % 3) * 5) * u
                val c = if (i % 3 == 1) Color.White else HotPink
                drawPath(heartPath(hx, hy, s), c.copy(alpha = alpha))
            }
        }
    }
}

/** Palm silhouette from the design canvas (150×300 grid), pivoting at its base. */
private fun DrawScope.drawPalm(topLeft: Offset, k: Float, degrees: Float, color: Color, mirror: Boolean) {
    translate(topLeft.x, topLeft.y) {
        scale(if (mirror) -k else k, k, pivot = Offset(if (mirror) 75f * k else 0f, 0f)) {
            rotate(degrees, pivot = Offset(78f, 300f)) {
                val trunk = Path().apply { moveTo(78f, 300f); cubicTo(74f, 230f, 66f, 160f, 82f, 80f) }
                drawPath(trunk, color, style = Stroke(11f, cap = StrokeCap.Round))
                for (leaf in palmLeaves) {
                    val p = Path().apply {
                        moveTo(82f, 80f)
                        cubicTo(leaf[0], leaf[1], leaf[2], leaf[3], leaf[4], leaf[5])
                        cubicTo(leaf[6], leaf[7], leaf[8], leaf[9], 82f, 80f)
                        close()
                    }
                    drawPath(p, color)
                }
            }
        }
    }
}

private val palmLeaves = listOf(
    floatArrayOf(50f, 52f, 18f, 58f, 0f, 88f, 28f, 72f, 52f, 72f),
    floatArrayOf(66f, 40f, 34f, 26f, 10f, 34f, 40f, 42f, 62f, 58f),
    floatArrayOf(96f, 40f, 128f, 28f, 150f, 40f, 122f, 44f, 102f, 58f),
    floatArrayOf(114f, 62f, 142f, 72f, 150f, 100f, 126f, 84f, 106f, 82f),
    floatArrayOf(84f, 46f, 78f, 20f, 64f, 4f, 88f, 22f, 92f, 50f),
)

/** A heart centred on (cx, cy), roughly 2s wide. */
fun heartPath(cx: Float, cy: Float, s: Float) = Path().apply {
    moveTo(cx, cy + s * 0.9f)
    cubicTo(cx - s * 1.9f, cy - s * 0.2f, cx - s * 0.9f, cy - s * 1.5f, cx, cy - s * 0.55f)
    cubicTo(cx + s * 0.9f, cy - s * 1.5f, cx + s * 1.9f, cy - s * 0.2f, cx, cy + s * 0.9f)
    close()
}

/** Springs in from small whenever [key] changes, like a caption popping onto the screen. */
@Composable
fun Modifier.popIn(key: Any?): Modifier {
    val s = remember(key) { Animatable(if (SkinState.motion) 0.55f else 1f) }
    LaunchedEffect(key) { s.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = 380f)) }
    return this.graphicsLayer { scaleX = s.value; scaleY = s.value }
}

/**
 * Variety-show subtitle: chunky rounded letters with a thick outline and a
 * drop shadow, readable over anything on the island.
 */
@Composable
fun Caption(
    text: String,
    modifier: Modifier = Modifier,
    fontSize: TextUnit = 26.sp,
    fill: Color = CaptionYellow,
    outline: Color = LB.Ink,
    font: FontFamily = Fonts.Jua,
    textAlign: TextAlign = TextAlign.Start,
) {
    val strokePx = with(LocalDensity.current) { (fontSize.value * 0.26f).dp.toPx() }
    val base = TextStyle(fontFamily = font, fontSize = fontSize, lineHeight = fontSize * 1.15f, textAlign = textAlign)
    val outlined = base.copy(color = outline, drawStyle = Stroke(width = strokePx, join = StrokeJoin.Round))
    Box(modifier.semantics(mergeDescendants = true) { }) {
        Text(text, style = outlined, modifier = Modifier.offset(y = 3.dp).clearAndSetSemantics { })
        Text(text, style = outlined, modifier = Modifier.clearAndSetSemantics { })
        Text(text, style = base.copy(color = fill))
    }
}

/** Korean sound-effect sticker (두근두근, 헉, 대박): tilted and wobbling. */
@Composable
fun Sticker(text: String, modifier: Modifier = Modifier, fontSize: TextUnit = 22.sp) {
    val angle = if (SkinState.motion) {
        rememberInfiniteTransition(label = "wobble")
            .animateFloat(-7f, 7f, infiniteRepeatable(tween(800), RepeatMode.Reverse), label = "a").value
    } else -5f
    Caption(
        text,
        modifier = modifier.graphicsLayer { rotationZ = angle },
        fontSize = fontSize,
        fill = Color.White,
        outline = HotPink,
        font = Fonts.BlackHan,
    )
}

/** "● REC · INTERVIEW", the confessional-cam tag on the workout screen. */
@Composable
fun RecBadge(modifier: Modifier = Modifier) {
    val on = if (SkinState.motion) {
        rememberInfiniteTransition(label = "rec")
            .animateFloat(0f, 1f, infiniteRepeatable(tween(1000, easing = LinearEasing)), label = "b").value < 0.5f
    } else true
    Row(
        modifier
            .background(LB.Ink.copy(alpha = 0.85f), RoundedCornerShape(10.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp)
            .clearAndSetSemantics { contentDescription = "Recording, interview cam" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(10.dp).alpha(if (on) 1f else 0.15f).background(Color(0xFFFF2D2D), CircleShape))
        Spacer(Modifier.width(6.dp))
        Text("REC · INTERVIEW", fontFamily = Fonts.BlackHan, fontSize = 13.sp, color = Color.White)
    }
}

/**
 * The Swole Mates host: a heart with a face. Happy beats; tired is a
 * cracked, crying heart for deload news.
 */
@Composable
fun HeartHost(mood: Mood = Mood.Happy, size: Dp = 110.dp, modifier: Modifier = Modifier) {
    val beat = if (SkinState.motion && mood == Mood.Happy) {
        rememberInfiniteTransition(label = "beat")
            .animateFloat(0f, 1f, infiniteRepeatable(tween(1300, easing = LinearEasing)), label = "p")
    } else remember { mutableFloatStateOf(0f) }
    val desc = if (mood == Mood.Happy) "The show's host, a smiling heart" else "The show's host, a cracked heart, crying a little"
    Canvas(modifier.size(size).semantics { contentDescription = desc }) {
        val p = beat.value
        // lub-dub: two quick pulses, then rest
        val pulse = when {
            p < 0.15f -> sin(PI * p / 0.15f).toFloat() * 0.12f
            p in 0.3f..0.45f -> sin(PI * (p - 0.3f) / 0.15f).toFloat() * 0.08f
            else -> 0f
        }
        val k = this.size.width / 100f
        scale(k, k, pivot = Offset.Zero) {
            scale(1f + pulse, 1f + pulse, pivot = Offset(50f, 50f)) { drawHost(mood) }
        }
    }
}

private fun DrawScope.drawHost(mood: Mood) {
    val ink = LB.Ink
    val heart = heartPath(50f, 56f, 30f)
    val body = if (mood == Mood.Happy) HotPink else Color(0xFFB79DE0)
    drawPath(heart, ink, style = Stroke(5f, join = StrokeJoin.Round))
    drawPath(heart, body)
    drawPath(heart, ink, style = Stroke(4f, join = StrokeJoin.Round))
    if (mood == Mood.Happy) {
        // shine, sparkly eyes, blush, smile
        drawLine(Color.White.copy(alpha = 0.7f), Offset(24f, 34f), Offset(30f, 28f), 4f, StrokeCap.Round)
        for (x in listOf(39f, 61f)) {
            drawOval(ink, Offset(x - 5f, 46f), Size(10f, 13f))
            drawCircle(Color.White, 2.6f, Offset(x + 1.5f, 50f))
        }
        drawOval(Color(0xFFFFB3CF), Offset(27f, 60f), Size(9f, 5f))
        drawOval(Color(0xFFFFB3CF), Offset(64f, 60f), Size(9f, 5f))
        val smile = Path().apply { moveTo(43f, 63f); quadraticBezierTo(50f, 71f, 57f, 63f) }
        drawPath(smile, ink, style = Stroke(3.5f, cap = StrokeCap.Round))
    } else {
        // crack, > < eyes, wobbly mouth, tears
        val crack = Path().apply { moveTo(50f, 30f); lineTo(46f, 42f); lineTo(53f, 50f); lineTo(47f, 60f); lineTo(51f, 70f) }
        drawPath(crack, ink, style = Stroke(3f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        val eyes = Path().apply {
            moveTo(32f, 46f); lineTo(40f, 50f); lineTo(32f, 54f)
            moveTo(68f, 46f); lineTo(60f, 50f); lineTo(68f, 54f)
        }
        drawPath(eyes, ink, style = Stroke(3.5f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        val mouth = Path().apply { moveTo(43f, 68f); quadraticBezierTo(46.5f, 64f, 50f, 68f); quadraticBezierTo(53.5f, 64f, 57f, 68f) }
        drawPath(mouth, ink, style = Stroke(2.5f, cap = StrokeCap.Round))
        for (x in listOf(35f, 65f)) {
            val tear = Path().apply { moveTo(x, 56f); quadraticBezierTo(x - 4f, 63f, x, 65f); quadraticBezierTo(x + 4f, 63f, x, 56f); close() }
            drawPath(tear, Color(0xFF36CFDB))
        }
    }
}

/** The skin's mascot: Plato in Classic, the heart host in Swole Mates. */
@Composable
fun Mascot(mood: Mood = Mood.Happy, size: Dp = 110.dp, modifier: Modifier = Modifier) {
    when {
        SkinState.isDrama -> HeartHost(mood, size, modifier)
        SkinState.isTasca -> Tasqueiro(mood, size, modifier)
        else -> Plato(mood, size, modifier)
    }
}
