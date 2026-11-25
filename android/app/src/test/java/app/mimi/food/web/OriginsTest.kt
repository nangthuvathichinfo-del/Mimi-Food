package app.mimi.food.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OriginsTest {
    private val allowed = Origins.allowed("https://mimi-food-devpost.web.app/food")

    @Test fun packagedAndLiveAppAreAllowed() {
        assertTrue(Origins.isAllowed("https://appassets.androidplatform.net/assets/mimi/index.html#/food", allowed))
        assertTrue(Origins.isAllowed("https://mimi-food-devpost.web.app/food/scan", allowed))
        assertTrue(Origins.isAllowed("https://MIMI-FOOD-DEVPOST.web.app:443/", allowed))
    }

    @Test fun thirdPartyPagesAreNotAllowed() {
        // Link cửa hàng trong So sánh giá, Google Calendar, trang lừa đảo có tên gần giống.
        for (u in listOf(
            "https://www.walmart.com/ip/123",
            "https://calendar.google.com/calendar/render",
            "https://mimi-food-devpost.web.app.evil.com/",
            "https://evil.com/?https://appassets.androidplatform.net",
            "https://appassets.androidplatform.net@evil.com/",
            "http://appassets.androidplatform.net/assets/mimi/index.html",
            "https://mimi-food-devpost.web.app:8443/",
            "file:///android_asset/mimi/index.html",
            "javascript:alert(1)",
            "data:text/html,<script>1</script>",
            "",
            null,
        )) assertFalse(u ?: "null", Origins.isAllowed(u, allowed))
    }

    @Test fun noWebUrlMeansOnlyPackagedApp() {
        assertEquals(setOf(Origins.LOCAL), Origins.allowed(""))
        assertNull(Origins.of("not a url"))
    }
}
