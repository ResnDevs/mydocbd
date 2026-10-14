package com.mydocbd.ui

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The JSON layer is load-bearing: ~90 screens render through [findRows] and
 * [asText], and a regression here blanks them rather than failing a build.
 */
class JsonTest {
    private fun parse(raw: String) = Json.parseToJsonElement(raw)

    @Test
    fun `asText renders booleans and whole numbers for people`() {
        val o = parse("""{"a":true,"b":false,"c":34.0,"d":3.5,"e":"x","f":null}""")
        assertEquals("Yes", o.at("a").asText())
        assertEquals("No", o.at("b").asText())
        // kotlinx parses every JSON number as a double; "Age 34.0" reads as a bug.
        assertEquals("34", o.at("c").asText())
        assertEquals("3.5", o.at("d").asText())
        assertEquals("x", o.at("e").asText())
        assertNull(o.at("f").asText())
    }

    @Test
    fun `asText joins arrays and names objects`() {
        assertEquals("a, b", parse("""["a","b"]""").asText())
        assertEquals("Dr Who", parse("""{"name":"Dr Who"}""").asText())
    }

    @Test
    fun `at walks dotted paths including array indices`() {
        val o = parse("""{"patient":{"name":"Karim"},"items":[{"n":1},{"n":2}]}""")
        assertEquals("Karim", o.at("patient.name").asText())
        assertEquals("2", o.at("items.1.n").asText())
        assertNull(o.at("patient.missing.deep").asText())
        assertNull(o.at("items.9.n").asText())
    }

    @Test
    fun `findRows handles every envelope the API actually uses`() {
        assertEquals(2, parse("""[{"a":1},{"a":2}]""").findRows().size)
        assertEquals(1, parse("""{"items":[{"a":1}]}""").findRows().size)
        assertEquals(3, parse("""{"rows":[{"a":1},{"a":2},{"a":3}]}""").findRows().size)
        // An unknown wrapper still resolves: first array of objects wins.
        assertEquals(1, parse("""{"weirdKey":[{"a":1}]}""").findRows().size)
        // An explicit collection overrides the guess.
        assertEquals(1, parse("""{"items":[{"a":1}],"other":[{"b":1},{"b":2}]}""").findRows().size)
        assertEquals(2, parse("""{"items":[{"a":1}],"other":[{"b":1},{"b":2}]}""").findRows("other").size)
    }

    @Test
    fun `findRows is empty rather than throwing on junk`() {
        assertTrue(parse("""{"a":1}""").findRows().isEmpty())
        assertTrue(parse(""""just a string"""").findRows().isEmpty())
        assertTrue(null.findRows().isEmpty())
    }

    @Test
    fun `firstText takes the first path that yields something`() {
        val o = parse("""{"a":"","b":null,"c":"third"}""")
        assertEquals("third", o.firstText("a", "b", "c"))
        assertNull(o.firstText("x", "y"))
    }

    @Test
    fun `humanizeKey turns wire names into labels`() {
        assertEquals("Created at", humanizeKey("createdAt"))
        assertEquals("Price BDT", humanizeKey("priceBdt"))
        assertEquals("Organization name", humanizeKey("organization_name"))
        assertEquals("SMS templates", humanizeKey("smsTemplates"))
    }

    @Test
    fun `scalarPairs skips identifiers and nested objects`() {
        val o = parse("""{"id":"x","orgId":"y","name":"Karim","age":30,"nested":{"a":1}}""")
            as kotlinx.serialization.json.JsonObject
        val keys = o.scalarPairs().map { it.first }
        assertTrue(keys.contains("Name"))
        assertTrue(keys.contains("Age"))
        assertTrue(!keys.contains("Id"))
        assertTrue(!keys.contains("Nested"))
    }

    @Test
    fun `timestamps are localised but other strings are untouched`() {
        val formatted = parse("""{"t":"2026-10-10T20:26:28.852Z"}""").at("t").asText()
        assertTrue("expected a formatted date, got $formatted", formatted!!.contains("2026"))
        assertTrue("should not still be ISO", !formatted.contains("T20:26"))

        // A drug name or an id must never be reinterpreted as a date.
        assertEquals("Napa Extend", parse("""{"t":"Napa Extend"}""").at("t").asText())
        assertEquals("2026-10-10", parse("""{"t":"2026-10-10"}""").at("t").asText())
        assertEquals("P-1042", parse("""{"t":"P-1042"}""").at("t").asText())
    }

    @Test
    fun `int and bool read through dotted paths`() {
        val o = parse("""{"a":{"n":7,"flag":true}}""")
        assertEquals(7, o.int("a.n"))
        assertEquals(true, o.bool("a.flag"))
        assertNull(o.int("a.missing"))
    }
}
