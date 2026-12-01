package app.liftbuddy.ui.components

import app.liftbuddy.ui.theme.SkinState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.ui.theme.LB

/**
 * The signature look: ink outline plus a hard drop shadow underneath.
 * Leaves room for the shadow by padding the bottom.
 */
fun Modifier.chunky(
    color: Color,
    radius: Dp = 18.dp,
    border: Dp = 3.dp,
    shadow: Dp = 4.dp,
    shadowColor: Color = LB.Shadow,
): Modifier {
    val r = skinRadius(radius)
    val shape = RoundedCornerShape(r)
    return this
        .padding(bottom = shadow)
        .drawBehind {
            if (shadow > 0.dp) {
                drawRoundRect(
                    color = shadowColor,
                    topLeft = Offset(0f, shadow.toPx()),
                    size = size,
                    cornerRadius = CornerRadius(r.toPx()),
                )
            }
        }
        .clip(shape)
        .background(color)
        .border(border, LB.Ink, shape)
}

/** Flat outlined box (cards inside lists). */
fun Modifier.outlined(color: Color = LB.White, radius: Dp = 16.dp, border: Dp = 2.5.dp, shape: Shape = RoundedCornerShape(skinRadius(radius))): Modifier =
    this.clip(shape).background(color).border(border, LB.Ink, shape)

/** Tasca is a game menu: square-ish corners everywhere. */
fun skinRadius(radius: Dp): Dp = if (SkinState.isTasca) minOf(radius, 5.dp) else radius

/** Readable text on a fill: dark on light accents in Tasca, ink otherwise. */
fun contentOn(fill: Color, default: Color = LB.Ink): Color =
    if (SkinState.isDark && default == LB.Ink && fill.luminance() > 0.45f) LB.OnAccent else default

/** Big pill button. Sinks into its shadow while pressed. */
@Composable
fun ChunkyButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = LB.Orange,
    enabled: Boolean = true,
    height: Dp = 58.dp,
    fontSize: Int = 19,
) {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val sink = if (pressed && enabled) 4.dp else 0.dp
    Box(
        modifier = modifier
            .height(height + 5.dp)
            .offset(y = sink)
            .chunky(
                color = if (enabled) color else LB.Grey,
                radius = 999.dp,
                shadow = 5.dp - sink,
            )
            .clickable(
                enabled = enabled,
                role = Role.Button,
                interactionSource = source,
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            fontWeight = FontWeight.ExtraBold,
            fontSize = fontSize.sp,
            color = if (enabled) contentOn(color) else LB.Muted,
            fontFamily = if (SkinState.isTasca) app.liftbuddy.ui.theme.Fonts.Pixel else null,
            modifier = Modifier.padding(horizontal = 20.dp),
        )
    }
}

/** Round icon button with outline (back, add, settings). */
@Composable
fun RoundButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = LB.White,
    size: Dp = 46.dp,
) {
    Box(
        modifier = modifier
            .size(size + 3.dp)
            .chunky(color, radius = 999.dp, border = 2.5.dp, shadow = 3.dp)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = contentDescription, tint = contentOn(color))
    }
}

/** Small rounded label; clickable when [onClick] is given. */
@Composable
fun Pill(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = LB.White,
    textColor: Color = LB.Ink,
    bold: Boolean = true,
    onClick: (() -> Unit)? = null,
) {
    val shape = if (SkinState.isTasca) RoundedCornerShape(4.dp) else CircleShape
    val base = modifier
        .clip(shape)
        .background(color)
        .border(BorderStroke(2.dp, LB.Ink), shape)
    val m = if (onClick != null) base.clickable(role = Role.Button, onClick = onClick).defaultMinSize(minHeight = 44.dp) else base
    Box(m.padding(horizontal = 12.dp, vertical = 5.dp), contentAlignment = Alignment.Center) {
        Text(
            text,
            fontSize = 13.sp,
            fontWeight = if (bold) FontWeight.ExtraBold else FontWeight.SemiBold,
            color = contentOn(color, textColor),
        )
    }
}

/** Filter/toggle chip: black when selected. */
@Composable
fun ToggleChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Pill(
        text = text,
        modifier = modifier,
        color = if (selected) LB.Ink else LB.White,
        textColor = if (selected) LB.White else LB.Ink,
        onClick = onClick,
    )
}

/** Text field in the house style. */
@Composable
fun ChunkyField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    keyboard: KeyboardType = KeyboardType.Text,
    singleLine: Boolean = true,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        placeholder = { Text(placeholder) },
        singleLine = singleLine,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard),
        shape = RoundedCornerShape(14.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = LB.Ink,
            unfocusedBorderColor = LB.Ink,
            focusedContainerColor = LB.White,
            unfocusedContainerColor = LB.White,
            focusedLabelColor = LB.Ink,
            cursorColor = LB.Ink,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

/** Speech bubble for the mascot's lines (a pop-in caption in Swole Mates). */
@Composable
fun Bubble(text: String, modifier: Modifier = Modifier) {
    if (SkinState.isTasca) {
        // Tasca: an RPG dialogue box.
        TascaDialog(text, modifier)
        return
    }
    if (SkinState.isDrama) {
        // Swole Mates: no bubble, the line pops on screen as a show caption.
        Caption(text, modifier.popIn(text), fontSize = 22.sp)
        return
    }
    Box(
        modifier
            .chunky(LB.White, radius = 18.dp, shadow = 4.dp)
            .padding(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Text(text, style = MaterialTheme.typography.titleLarge)
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, modifier = modifier)
}

@Composable
fun Row2(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) =
    Row(modifier, verticalAlignment = Alignment.CenterVertically, content = content)
