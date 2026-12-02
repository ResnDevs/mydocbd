package com.mydocbd.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Reads one endpoint. Supplied by the app so :core:ui needs no network dependency. */
typealias JsonFetch = suspend (String) -> Result<JsonElement>

/**
 * How to draw one list endpoint.
 *
 * Field names are candidates, not guarantees: the first that yields text wins,
 * and if none do the row falls back to its own scalar fields. That is what makes
 * one engine safe to point at eighty endpoints — a renamed field degrades the
 * row, it does not blank the screen.
 */
data class ListSpec(
    val path: String,
    val collection: String? = null,
    val title: List<String> = listOf("name", "title", "label", "patient.name", "doctor.name", "analyte"),
    val subtitle: List<String> = emptyList(),
    val meta: List<String> = emptyList(),
    val trailing: List<String> = emptyList(),
    val lead: List<String> = emptyList(),
    val status: List<String> = listOf("status", "state", "result"),
    val searchable: Boolean = false,
    val searchHint: String = "Search this list",
    /** Label to dotted path, read off the response root — totals, counts, sums. */
    val stats: List<Pair<String, String>> = emptyList(),
    val emptyTitle: String = "Nothing here yet",
    val emptyBody: String? = null,
    val header: String? = null,
    /** Rows per request. The rest arrive when the reader asks for them. */
    val pageSize: Int = 50,
)

/** Rows gathered across pages, plus whether the server has more to give. */
class PagedRows(
    val rows: List<JsonObject>,
    val loading: Boolean,
    val loadingMore: Boolean,
    val error: String?,
    val total: Int?,
    val hasMore: Boolean,
    val reload: () -> Unit,
    val loadMore: () -> Unit,
)

/**
 * Read a list endpoint one page at a time.
 *
 * The specs used to carry a hard `?limit=100`, which on a clinic with more
 * patients than that silently showed a truncated list with nothing to say so —
 * the worst kind of wrong, because it looks complete. The API has always
 * returned `hasMore` and `total`; this reads them and fetches the rest on
 * demand. Endpoints that return a bare array simply report no more pages.
 */
@Composable
fun rememberPagedRows(spec: ListSpec, fetch: JsonFetch): PagedRows {
    val pageSize = spec.pageSize
    var rows by remember(spec.path) { mutableStateOf<List<JsonObject>>(emptyList()) }
    var offset by remember(spec.path) { mutableIntStateOf(0) }
    var total by remember(spec.path) { mutableStateOf<Int?>(null) }
    var hasMore by remember(spec.path) { mutableStateOf(false) }
    var loading by remember(spec.path) { mutableStateOf(true) }
    var loadingMore by remember(spec.path) { mutableStateOf(false) }
    var error by remember(spec.path) { mutableStateOf<String?>(null) }
    var nonce by remember(spec.path) { mutableIntStateOf(0) }
    var wanted by remember(spec.path) { mutableIntStateOf(0) }

    suspend fun fetchPage(from: Int) {
        val sep = if (spec.path.contains('?')) "&" else "?"
        val url = "${spec.path}${sep}limit=$pageSize&offset=$from"
        fetch(url).fold(
            onSuccess = { payload ->
                val page = payload.findRows(spec.collection).filterIsInstance<JsonObject>()
                rows = if (from == 0) page else rows + page
                total = payload.int("total")
                // A bare array has no envelope; a short page means the end.
                hasMore = payload.bool("hasMore") ?: (total?.let { rows.size < it } ?: false)
                offset = rows.size
                error = null
            },
            onFailure = { error = it.message ?: "Request failed." },
        )
    }

    LaunchedEffect(spec.path, nonce) {
        loading = true
        rows = emptyList()
        offset = 0
        fetchPage(0)
        loading = false
    }

    // Same healing behaviour for paged lists.
    val online = rememberIsOnline()
    LaunchedEffect(online) {
        if (online && error != null) nonce++
    }

    LaunchedEffect(wanted) {
        if (wanted == 0) return@LaunchedEffect
        loadingMore = true
        fetchPage(offset)
        loadingMore = false
    }

    return PagedRows(
        rows = rows,
        loading = loading,
        loadingMore = loadingMore,
        error = error,
        total = total,
        hasMore = hasMore,
        reload = { nonce++ },
        loadMore = { if (!loadingMore && hasMore) wanted++ },
    )
}

/**
 * A whole list screen from a spec.
 *
 * Tapping a row expands it to every field the server sent for that record. The
 * web shows a wide table; a phone cannot, and truncating to three columns would
 * hide data a doctor may need mid-consultation, so the full record is one tap
 * away instead of unavailable.
 */
@Composable
fun RemoteListScreen(
    spec: ListSpec,
    fetch: JsonFetch,
    modifier: Modifier = Modifier,
    actions: List<ActionSpec> = emptyList(),
    submit: JsonSubmit? = null,
    rowAction: (@Composable (JsonObject) -> Unit)? = null,
    footer: (@Composable () -> Unit)? = null,
) {
    val paged = rememberPagedRows(spec, fetch)
    var query by remember(spec.path) { mutableStateOf("") }
    var open by remember(spec.path) { mutableStateOf<Int?>(null) }
    var notice by remember(spec.path) { mutableStateOf<String?>(null) }

    // Stats come off the first page's envelope, so they are fetched separately
    // only when a screen actually declares them.
    val statsRemote = if (spec.stats.isNotEmpty()) {
        rememberRemote(spec.path) { fetch(spec.path) }
    } else null

    Column(modifier.fillMaxSize()) {
        notice?.let { msg ->
            Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s2)) {
                MdBanner(msg, MdTone.Success, onDismiss = { notice = null })
            }
        }
        if (spec.searchable) {
            Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                MdSearchField(query, { query = it }, spec.searchHint)
            }
        }
        if (paged.loadingMore) {
            LinearProgressIndicator(Modifier.fillMaxWidth(), color = com.mydocbd.designsystem.Md.accent.primary)
        }
        MdPageState(paged.loading, paged.error, onRetry = paged.reload) {
            val rows = paged.rows
            // Search filters what has been loaded. The count line says so, because
            // "no match" across 50 of 4,000 rows is a different fact from "none".
            val shown = if (query.isBlank()) rows else rows.filter { it.toString().contains(query, ignoreCase = true) }

            LazyColumn(Modifier.fillMaxSize()) {
                if (spec.stats.isNotEmpty()) {
                    item {
                        val root = statsRemote?.data
                        val tiles = spec.stats.mapNotNull { (label, path) ->
                            root.at(path).asText()?.let { label to it }
                        }
                        if (tiles.isNotEmpty()) {
                            Box(Modifier.padding(CcSpace.s4)) { MdStatGrid(tiles) }
                        }
                    }
                }
                item {
                    Row(
                        Modifier.fillMaxWidth().padding(start = CcSpace.s4, end = CcSpace.s2),
                        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                    ) {
                        Text(
                            spec.header ?: countLabel(shown.size, rows.size, paged.total, query.isNotBlank()),
                            fontSize = CcType.sm,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(onClick = paged.reload) {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                }

                if (shown.isEmpty()) {
                    item {
                        MdEmptyState(
                            if (query.isBlank()) spec.emptyTitle else "Nothing loaded matches \u201C$query\u201D",
                            if (query.isBlank()) spec.emptyBody
                            else if (paged.hasMore) "Only ${rows.size} of ${paged.total ?: rows.size} records are loaded. Load more, then search again."
                            else "Clear the search to see all ${rows.size} records.",
                        )
                    }
                } else {
                    itemsIndexed(shown) { i, row ->
                        val status = row.firstText(spec.status)
                        MdRow(
                            title = row.firstText(spec.title) ?: row.firstText("id") ?: "Record ${i + 1}",
                            subtitle = row.firstText(spec.subtitle),
                            meta = row.firstText(spec.meta),
                            trailing = row.firstText(spec.trailing),
                            lead = row.firstText(spec.lead),
                            badge = status?.let { { MdBadge(it, toneFor(it)) } },
                            onClick = { open = if (open == i) null else i },
                            expanded = open == i,
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                                    row.scalarPairs(limit = 40).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (actions.isNotEmpty() && submit != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        RowActionsBar(
                                            row = row,
                                            actions = actions,
                                            submit = submit,
                                            onSuccess = { msg ->
                                                notice = msg
                                                open = null
                                                paged.reload()
                                            },
                                        )
                                    }
                                    rowAction?.let {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        it(row)
                                    }
                                }
                            },
                        )
                    }
                }

                // The truncation is now visible and actionable instead of silent.
                if (paged.hasMore) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(CcSpace.s4)) {
                            MdGhostButton(
                                if (paged.loadingMore) "Loading\u2026"
                                else "Load more" + (paged.total?.let { " (${rows.size} of $it)" } ?: ""),
                                onClick = paged.loadMore,
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !paged.loadingMore,
                            )
                        }
                    }
                }
                footer?.let { item { Box(Modifier.padding(CcSpace.s4)) { it() } } }
                item { Spacer(Modifier.height(CcSpace.s8)) }
            }
        }
    }
}

/** "12 of 340 records", and honest about filtering a partial set. */
private fun countLabel(shown: Int, loaded: Int, total: Int?, filtered: Boolean): String = when {
    filtered && total != null && loaded < total -> "$shown of $loaded loaded \u00b7 $total in total"
    filtered -> "$shown of $loaded"
    total != null && loaded < total -> "$loaded of $total records"
    else -> "$loaded record" + if (loaded == 1) "" else "s"
}

/**
 * A whole detail screen from one object endpoint — overviews, settings, profiles.
 *
 * Numbers at the top as tiles, then every other field grouped by the object it
 * came from, so a settings payload with five nested groups reads as five cards
 * rather than one wall.
 */
@Composable
fun RemoteObjectScreen(
    path: String,
    fetch: JsonFetch,
    statPaths: List<Pair<String, String>> = emptyList(),
    root: String? = null,
    intro: String? = null,
    modifier: Modifier = Modifier,
    extra: (@Composable (JsonElement) -> Unit)? = null,
) {
    val remote = rememberRemote(path) { fetch(path) }
    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val body = root?.let { remote.data.at(it) } ?: remote.data
        MdScreen(modifier) {
            intro?.let { MdBanner(it, MdTone.Info) }

            // The dashboard endpoints all return `kpis: [{ value, label }]`, which
            // is already the shape of a tile row — read it before falling back to
            // guessing tiles from numeric fields.
            val kpis = body.at("kpis").list().filterIsInstance<JsonObject>().mapNotNull { k ->
                val label = k.firstText("label") ?: return@mapNotNull null
                val value = k.firstText("value") ?: return@mapNotNull null
                label to value
            }
            val tiles = when {
                statPaths.isNotEmpty() -> statPaths.mapNotNull { (l, p) -> body.at(p).asText()?.let { l to it } }
                kpis.isNotEmpty() -> kpis
                else -> autoTiles(body)
            }
            if (tiles.isNotEmpty()) MdStatGrid(tiles)

            body.firstText("subtitle")?.let {
                Text(it, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            val obj = body.jobj()
            if (obj != null) {
                val flat = obj.scalarPairs(limit = 60)
                if (flat.isNotEmpty()) {
                    MdCard {
                        MdCardHeader("Details")
                        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                            flat.forEach { (k, v) -> MdKeyValue(k, v) }
                        }
                    }
                }
                obj.entries.filter { it.value is JsonObject }.forEach { (key, value) ->
                    val pairs = value.jobj()?.scalarPairs(limit = 40).orEmpty()
                    if (pairs.isNotEmpty()) {
                        MdCard {
                            MdCardHeader(humanizeKey(key))
                            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                                pairs.forEach { (k, v) -> MdKeyValue(k, v) }
                            }
                        }
                    }
                }
                obj.entries
                    .filter { e -> e.value.jarr()?.any { it is JsonObject } == true }
                    .filter { it.key != "kpis" }
                    .forEach { (key, value) ->
                    MdCard {
                        MdCardHeader(humanizeKey(key), badge = { MdBadge("${value.list().size}") })
                        value.list().filterIsInstance<JsonObject>().take(25).forEach { r ->
                            MdRow(
                                title = r.firstText("name", "title", "label", "analyte", "patient.name") ?: "—",
                                subtitle = r.scalarPairs(limit = 3).joinToString(" · ") { "${it.first}: ${it.second}" },
                                badge = r.firstText("status", "state")?.let { s -> { MdBadge(s, toneFor(s)) } },
                            )
                        }
                    }
                }
            }
            extra?.invoke(remote.data ?: return@MdScreen)
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}

/** Numeric top-level fields become tiles when a screen doesn't name its own. */
private fun autoTiles(body: JsonElement?): List<Pair<String, String>> {
    val obj = body.jobj() ?: return emptyList()
    return obj.entries.asSequence()
        .mapNotNull { (k, v) ->
            val n = (v as? kotlinx.serialization.json.JsonPrimitive)?.takeIf { !it.isString }?.content
            n?.toDoubleOrNull()?.let { humanizeKey(k) to it.toString().removeSuffix(".0") }
        }
        .take(6)
        .toList()
}
