package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import com.anvesha.iloveyou.AgnnuFirebaseAuthClient;
import com.anvesha.iloveyou.AgnnuSyncWorker;
import org.junit.Test;

/**
 * JVM unit tests for Agnnu native utilities (Semver comparison & Firebase token expiry window).
 */
public class ExampleUnitTest {

    @Test
    public void semverComparison_ordersVersionsCorrectly() {
        assertTrue(AgnnuSyncWorker.compareSemver("2.10.0", "2.6.4") > 0);
        assertEquals(0, AgnnuSyncWorker.compareSemver("v2.6.4", "2.6.4"));
        assertTrue(AgnnuSyncWorker.compareSemver("2.6.3", "2.6.4") < 0);
    }

    @Test
    public void tokenExpiry_respectsRefreshBufferWindow() {
        long now = 1_700_000_000_000L;
        assertFalse(AgnnuFirebaseAuthClient.isTokenExpired(0L, now));
        assertFalse(AgnnuFirebaseAuthClient.isTokenExpired(now + 300_000L, now));
        assertTrue(AgnnuFirebaseAuthClient.isTokenExpired(now + 60_000L, now));
        assertTrue(AgnnuFirebaseAuthClient.isTokenExpired(now - 5_000L, now));
    }
}
