package app.mimi.food.data

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

class LogRetentionTest {
    private val now = Instant.parse("2027-02-01T00:00:00Z")
    private fun line(ts: String) = """{"type":"inference","timestamp":"$ts","error":"429"}"""

    @Test fun dropsLinesOlderThan30Days() {
        val old = line("2026-12-31T23:59:59Z")      // 31 ngày + 1 giây
        val edge = line("2027-01-02T00:00:00Z")     // đúng 30 ngày: giữ
        val fresh = line("2027-01-31T12:00:00Z")
        assertEquals(listOf(edge, fresh), LogRetention.keep(listOf(old, edge, fresh), now))
    }

    @Test fun dropsLinesWithoutReadableTimestamp() {
        val fresh = line("2027-01-31T12:00:00Z")
        val noTs = """{"type":"inference"}"""
        val broken = """{"type":"infer"""
        assertEquals(listOf(fresh), LogRetention.keep(listOf(noTs, broken, "", fresh), now))
    }

    @Test fun keepsEverythingWhenAllRecent() {
        val a = line("2027-01-20T00:00:00Z")
        val b = line("2027-01-25T00:00:00Z")
        assertEquals(listOf(a, b), LogRetention.keep(listOf(a, b), now))
    }
}
