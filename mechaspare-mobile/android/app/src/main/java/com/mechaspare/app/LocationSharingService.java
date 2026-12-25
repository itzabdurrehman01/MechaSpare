package com.mechaspare.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Sends the mechanic's position to MechaSpare while they drive to a customer, also with the
 * screen off or another app open. A notification shows the whole time. It ends when the page
 * stops it, when the server answers that the drive is over, when the app is swiped away, or
 * after MAX_MS.
 */
public class LocationSharingService extends Service implements LocationListener {

    static final String URL = "url";
    static final String TOKEN = "token";
    static final String TITLE = "title";
    static final String TEXT = "text";

    private static final String CHANNEL = "location-sharing";
    private static final int NOTIFICATION = 4201;
    private static final long EVERY_MS = 5_000;
    private static final long AT_LEAST_EVERY_MS = 30_000; // standing still, e.g. at a red light
    private static final float MOVED_M = 15;
    private static final long NETWORK_AFTER_MS = 20_000; // Wi-Fi positions count only when GPS is quiet
    private static final long MAX_MS = 3 * 60 * 60 * 1000L;

    private HandlerThread thread;
    private Handler worker;
    private LocationManager locations;
    private PowerManager.WakeLock awake;
    private volatile String url;
    private volatile String token;
    private Location sent;
    private long sentAt;
    private long gpsAt;
    private boolean listening;

    @Override
    public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("location-sharing");
        thread.start();
        worker = new Handler(thread.getLooper());
        locations = (LocationManager) getSystemService(LOCATION_SERVICE);
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        awake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mechaspare:location-sharing");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        url = intent.getStringExtra(URL);
        token = intent.getStringExtra(TOKEN);
        try {
            ServiceCompat.startForeground(this, NOTIFICATION, notification(intent.getStringExtra(TITLE), intent.getStringExtra(TEXT)),
                Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0);
        } catch (RuntimeException e) { // location was taken away in the meantime
            stopSelf();
            return START_NOT_STICKY;
        }
        listen();
        return START_NOT_STICKY;
    }

    @SuppressLint("MissingPermission") // checked in LocationSharingPlugin
    private void listen() {
        if (listening) return;
        listening = true;
        awake.acquire(MAX_MS);
        worker.postDelayed(this::stopSelf, MAX_MS);
        for (String provider : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
            try {
                if (locations.getAllProviders().contains(provider)) {
                    locations.requestLocationUpdates(provider, EVERY_MS, 0, this, thread.getLooper());
                }
            } catch (SecurityException e) {
                stopSelf();
            }
        }
    }

    // Runs on `thread`, so sending here holds nothing up.
    @Override
    public void onLocationChanged(Location now) {
        long at = System.currentTimeMillis();
        if (LocationManager.GPS_PROVIDER.equals(now.getProvider())) gpsAt = at;
        else if (at - gpsAt < NETWORK_AFTER_MS) return;
        boolean moved = sent == null || now.distanceTo(sent) >= MOVED_M;
        if (at - sentAt < (moved ? EVERY_MS - 500 : AT_LEAST_EVERY_MS)) return;
        sentAt = at;
        sent = now;
        if (!send(now)) stopSelf();
    }

    /** False once there is no more need to share. A failed connection is tried again with the next position. */
    private boolean send(Location at) {
        HttpURLConnection http = null;
        try {
            http = (HttpURLConnection) new URL(url).openConnection();
            http.setRequestMethod("PUT");
            http.setConnectTimeout(10_000);
            http.setReadTimeout(10_000);
            http.setDoOutput(true);
            http.setRequestProperty("Content-Type", "application/json");
            http.setRequestProperty("Authorization", "Bearer " + token);
            byte[] body = String.format(Locale.US, "{\"lat\":%.6f,\"lng\":%.6f}", at.getLatitude(), at.getLongitude()).getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = http.getOutputStream()) {
                out.write(body);
            }
            int status = http.getResponseCode();
            if (status == 401 || status == 403) return false;
            if (status != 200) return true;
            ByteArrayOutputStream answer = new ByteArrayOutputStream();
            try (InputStream in = http.getInputStream()) {
                byte[] part = new byte[1024];
                for (int n = in.read(part); n > 0; n = in.read(part)) answer.write(part, 0, n);
            }
            return new JSONObject(answer.toString("UTF-8")).optBoolean("driving", true);
        } catch (Exception e) {
            return true;
        } finally {
            if (http != null) http.disconnect();
        }
    }

    private Notification notification(String title, String text) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.location_sharing_channel), NotificationManager.IMPORTANCE_LOW));
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setOngoing(true)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    @Override
    public void onDestroy() {
        locations.removeUpdates(this);
        worker.removeCallbacksAndMessages(null);
        thread.quitSafely();
        if (awake.isHeld()) awake.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // Phones before Android 11 crash without these.
    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}
}
