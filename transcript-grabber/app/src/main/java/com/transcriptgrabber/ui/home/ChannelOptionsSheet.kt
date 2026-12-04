package com.transcriptgrabber.ui.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.AllInclusive
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Numbers
import androidx.compose.material.icons.outlined.OndemandVideo
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material.icons.outlined.ViewAgenda
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.transcriptgrabber.domain.ChannelJobOptions
import com.transcriptgrabber.domain.ContentType
import com.transcriptgrabber.domain.SortOrder
import com.transcriptgrabber.ui.common.FormatSelector
import com.transcriptgrabber.ui.common.LabeledSwitch
import com.transcriptgrabber.ui.common.LanguagePicker
import kotlin.math.roundToInt

private val presetCounts = listOf(10, 20, 50, 100)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ChannelOptionsSheet(
    options: ChannelJobOptions,
    onChange: ((ChannelJobOptions) -> ChannelJobOptions) -> Unit,
    onDismiss: () -> Unit,
    onStart: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var custom by remember { mutableStateOf(options.count?.takeIf { it !in presetCounts }?.toString().orEmpty()) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp)
                .padding(bottom = 24.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text("Channel options", style = MaterialTheme.typography.titleLarge)

            Label(Icons.Outlined.ViewAgenda, "Content")
            val contents = listOf(ContentType.SHORTS to "Shorts", ContentType.VIDEOS to "Videos", ContentType.BOTH to "Both")
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                contents.forEachIndexed { index, (value, label) ->
                    SegmentedButton(
                        selected = options.contentType == value,
                        onClick = { onChange { it.copy(contentType = value) } },
                        shape = SegmentedButtonDefaults.itemShape(index, contents.size)
                    ) { Text(label) }
                }
            }

            Label(Icons.AutoMirrored.Outlined.TrendingUp, "Sort")
            val sorts = listOf(SortOrder.POPULAR to Icons.Outlined.Bolt, SortOrder.LATEST to Icons.Outlined.Schedule)
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                sorts.forEachIndexed { index, (value, icon) ->
                    SegmentedButton(
                        selected = options.sort == value,
                        onClick = { onChange { it.copy(sort = value) } },
                        shape = SegmentedButtonDefaults.itemShape(index, sorts.size),
                        icon = { SegmentedButtonDefaults.Icon(options.sort == value) { Icon(icon, null, Modifier.size(18.dp)) } }
                    ) { Text(value.label) }
                }
            }

            Label(Icons.Outlined.Numbers, "How many")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                presetCounts.forEach { count ->
                    FilterChip(
                        selected = options.count == count,
                        onClick = { custom = ""; onChange { it.copy(count = count) } },
                        label = { Text(count.toString()) },
                        leadingIcon = if (options.count == count) {
                            { Icon(Icons.Outlined.Check, null, Modifier.size(18.dp)) }
                        } else {
                            null
                        }
                    )
                }
                FilterChip(
                    selected = options.count == null,
                    onClick = { custom = ""; onChange { it.copy(count = null) } },
                    label = { Text("All") },
                    leadingIcon = { Icon(Icons.Outlined.AllInclusive, null, Modifier.size(18.dp)) }
                )
            }
            OutlinedTextField(
                value = custom,
                onValueChange = { value ->
                    custom = value.filter(Char::isDigit).take(7)
                    custom.toIntOrNull()?.takeIf { it > 0 }?.let { number -> onChange { it.copy(count = number) } }
                },
                label = { Text("Custom number") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium
            )

            Label(Icons.Outlined.Translate, "Language")
            LanguagePicker(
                code = options.language.code,
                onChange = { code -> onChange { it.copy(language = it.language.copy(code = code)) } }
            )
            LabeledSwitch(
                label = "Allow auto-translate if the language is missing",
                checked = options.language.allowAutoTranslate,
                onChange = { value -> onChange { it.copy(language = it.language.copy(allowAutoTranslate = value)) } },
                supporting = "Off: videos without that language are skipped and listed as failed"
            )

            Label(Icons.Outlined.OndemandVideo, "File format")
            FormatSelector(options.format) { format -> onChange { it.copy(format = format) } }

            Label(Icons.Outlined.Schedule, "Delay between requests: ${"%.1f".format(options.delaySeconds)} s (plus random jitter)")
            Slider(
                value = options.delaySeconds,
                onValueChange = { value -> onChange { it.copy(delaySeconds = (value * 2).roundToInt() / 2f) } },
                valueRange = 0.5f..10f,
                steps = 18
            )

            Button(onClick = onStart, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Icon(Icons.Outlined.Bolt, null)
                Text("  Start job")
            }
        }
    }
}

@Composable
private fun Label(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}
