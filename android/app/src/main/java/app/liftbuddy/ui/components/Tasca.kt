package app.liftbuddy.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.ui.theme.Fonts
import app.liftbuddy.ui.theme.SkinState
import kotlin.math.PI
import kotlin.math.sin

/*
 * Tasca Musculada skin: a Portuguese tavern-gym drawn like a 32-bit game
 * menu. Navy panels with light borders, gold for "go", azulejo tiles and
 * string lights up top, and a moustached regular (with a mini) as host.
 * All original pixel art, drawn in code.
 */

val TascaNight = Color(0xFF0A0E2C)
val TascaNavy = Color(0xFF121A52)
val TascaGold = Color(0xFFFFD54A)
private val Azul = Color(0xFF2E46B8)
private val AzulLight = Color(0xFFDDE4FF)

@Composable
private fun tascaClock(): State<Float> {
    if (!SkinState.motion) return remember { mutableFloatStateOf(0.25f) }
    val inf = rememberInfiniteTransition(label = "tasca")
    return inf.animateFloat(0f, 1f, infiniteRepeatable(tween(6_000, easing = LinearEasing)), label = "t")
}

/** Painted once behind every screen: night gradient, an azulejo band and twinkling string lights. */
@Composable
fun TascaBackground(modifier: Modifier = Modifier) {
    val t by tascaClock()
    Canvas(modifier.fillMaxSize()) {
        drawRect(Brush.verticalGradient(listOf(TascaNavy, TascaNight)))
        drawAzulejos(bandHeight = 56.dp.toPx(), tile = 14.dp.toPx())
        drawLights(t, y0 = 58.dp.toPx())
    }
}

/** A faint row of blue-and-white tiles, each a little four-petal pattern in pixels. */
private fun DrawScope.drawAzulejos(bandHeight: Float, tile: Float) {
    val px = tile / 7f
    // 7×7 tile: corners + centre flower.
    val pattern = listOf(
        "b..x..b",
        "..xxx..",
        ".x.b.x.",
        "xxbbbxx",
        ".x.b.x.",
        "..xxx..",
        "b..x..b",
    )
    var y = 0f
    while (y < bandHeight) {
        var x = 0f
        while (x < size.width) {
            drawRect(AzulLight.copy(alpha = 0.10f), Offset(x, y), Size(tile, tile))
            pattern.forEachIndexed { r, row ->
                row.forEachIndexed { c, ch ->
                    val col = when (ch) {
                        'x' -> Azul.copy(alpha = 0.55f)
                        'b' -> AzulLight.copy(alpha = 0.25f)
                        else -> null
                    }
                    if (col != null) drawRect(col, Offset(x + c * px, y + r * px), Size(px, px))
                }
            }
            x += tile
        }
        y += tile
    }
    // Fade the tiles into the night.
    drawRect(
        Brush.verticalGradient(listOf(Color.Transparent, TascaNavy), startY = 0f, endY = bandHeight),
        Offset.Zero,
        Size(size.width, bandHeight),
    )
}

/** Sagging wire with square bulbs; each bulb pulses on its own beat. */
private fun DrawScope.drawLights(t: Float, y0: Float) {
    val n = 9
    val step = size.width / n
    val sag = 10.dp.toPx()
    val bulb = 6.dp.toPx()
    for (i in 0..n) {
        val x = i * step
        val y = y0 + sag * sin(PI * ((x % (step * 3)) / (step * 3))).toFloat()
        drawRect(Color(0xFF05081E), Offset(x, y), Size(step, 2.dp.toPx()))
        if (i < n) {
            val bx = x + step / 2 - bulb / 2
            val by = y0 + sag * sin(PI * (((x + step / 2) % (step * 3)) / (step * 3))).toFloat() + 3.dp.toPx()
            val glow = 0.55f + 0.45f * sin(2 * PI * (t + i * 0.37)).toFloat().coerceIn(-1f, 1f)
            val c = if (i % 3 == 1) Color(0xFFFF8A98) else TascaGold
            drawRect(c.copy(alpha = 0.18f * glow), Offset(bx - bulb, by - bulb), Size(bulb * 3, bulb * 3))
            drawRect(c.copy(alpha = 0.6f + 0.4f * glow), Offset(bx, by), Size(bulb, bulb))
        }
    }
}

/** RPG dialogue box for the host's lines: gold name tab, pixel font, blinking ▼. */
@Composable
fun TascaDialog(text: String, modifier: Modifier = Modifier) {
    val t by tascaClock()
    val shape = RoundedCornerShape(4.dp)
    Box(
        modifier
            .drawBehind { drawRect(Color(0xFF05081E), Offset(0f, 4.dp.toPx()), size) }
            .background(Brush.verticalGradient(listOf(Azul, Color(0xFF172170))), shape)
            .border(2.dp, AzulLight, shape)
            .padding(start = 14.dp, end = 26.dp, top = 12.dp, bottom = 12.dp),
    ) {
        Text(text, fontFamily = Fonts.Pixel, fontWeight = FontWeight.Medium, fontSize = 19.sp, lineHeight = 23.sp, color = Color.White)
        if (!SkinState.motion || (t * 6f).toInt() % 2 == 0) {
            Text("▼", color = TascaGold, fontSize = 12.sp, modifier = Modifier.align(androidx.compose.ui.Alignment.BottomEnd).padding(end = 0.dp))
        }
    }
}

// ---------- the host ----------

private val Px = mapOf(
    'k' to Color(0xFF1A1020), 'h' to Color(0xFF3A2418), 'H' to Color(0xFF5A3A26),
    's' to Color(0xFFF2B48A), 'S' to Color(0xFFC98760), 'e' to Color(0xFF1A1020), 'm' to Color(0xFF2A1810),
    'w' to Color(0xFFF8F4E8), 'W' to Color(0xFFB9B2A6), 'g' to Color(0xFF783E12), 'G' to Color(0xFFAA601E),
    'l' to Color(0xFFF2C230), 'r' to Color(0xFF962828), 'f' to Color(0xFFFFF6D6), 'p' to Color(0xFF2E46B8),
    'P' to Color(0xFF172170), 't' to Color(0xFF8BD3FF),
)

/** Raising a mini: "ISSO É QUE É!" */
private val Cheers = listOf(
    "..........................",
    "...................kk.....",
    "..................kffk....",
    "..................kggk....",
    ".......kkkkkk.....kGgk....",
    "......khhhhhHk...kGGgk....",
    ".....khhhhhhhHk..klllk....",
    ".....khhhhhhhhk..klllk....",
    ".....ksssssssSk..kGGgk....",
    "....kssekssekSSk.kGGgk....",
    "....kssekssekSSk..kkk.....",
    "....kssssSssssSk.kssk.....",
    ".....kmmmmmmmmk..kssk.....",
    ".....ksmmrrmmSk.kssk......",
    "......ksssssSk..kssk......",
    ".......kkSSkk..kssk.......",
    ".....kkwwwwwwkkkssk.......",
    "....kwwwwwwwwwwkk.........",
    "...kwwwwwwwwwwWWk.........",
    "..kssk.wwwwwwwWWk.........",
    "..kssk.wwwwwwwWWk.........",
    "..kssk.wwwwwwwWWk.........",
    "..kSSkwwwwwwwwWWk.........",
    "...kkkpppppppppPk.........",
    "......kpppppppPPk.........",
    "......kppPk.kppPk.........",
)

/** Knackered, mini on the floor, sweating. */
private val Knackered = listOf(
    "..........................",
    "..........................",
    "..........................",
    "..........................",
    ".......kkkkkk.............",
    "......khhhhhHk............",
    ".....khhhhhhhHk...t.......",
    ".....khhhhhhhhk..ttt......",
    ".....ksssssssSk...t.......",
    "....kssssssssSSk..........",
    "....ksskkskkSSSk..t.......",
    "....kssssSssssSk..........",
    ".....kmmmmmmmmk...........",
    ".....ksmmmmmmSk...........",
    "......ksrrrrSk............",
    ".......kkSSkk.............",
    ".....kkwwwwwwkk...........",
    "....kwwwwwwwwwWk..........",
    "...kwwwwwwwwwwWWk.........",
    "..kssk.wwwwwwwWWkssk......",
    "..kssk.wwwwwwwWWkssk......",
    "..kssk.wwwwwwwWWkssk..kk..",
    "..kSSkwwwwwwwwWWkSSk.kffk.",
    "...kkkpppppppppPkkk..kGgk.",
    "......kpppppppPPk....klgk.",
    "......kppPk.kppPk....kkkk.",
)

/** O Tasqueiro: the Tasca host. Bobs gently when animations are on. */
@Composable
fun Tasqueiro(mood: Mood = Mood.Happy, size: Dp = 110.dp, modifier: Modifier = Modifier) {
    val t by tascaClock()
    val grid = if (mood == Mood.Happy) Cheers else Knackered
    Canvas(
        modifier.size(size).semantics {
            contentDescription = if (mood == Mood.Happy) "Tavern host raising a mini" else "Tavern host, out of breath"
        },
    ) {
        val cell = this.size.minDimension / grid.size
        val bob = if (mood == Mood.Happy && SkinState.motion) (if ((t * 4f).toInt() % 2 == 0) 0f else -cell) else 0f
        grid.forEachIndexed { r, row ->
            row.forEachIndexed { c, ch ->
                Px[ch]?.let { drawRect(it, Offset(c * cell, r * cell + bob), Size(cell + 0.5f, cell + 0.5f)) }
            }
        }
    }
}
