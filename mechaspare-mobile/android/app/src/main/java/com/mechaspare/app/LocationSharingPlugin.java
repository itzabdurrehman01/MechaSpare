package com.mechaspare.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the job page start and stop LocationSharingService (src/native.js in the website). */
@CapacitorPlugin(name = "LocationSharing")
public class LocationSharingPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        String url = call.getString("url");
        String token = call.getString("token");
        if (url == null || token == null) {
            call.reject("url and token are needed");
            return;
        }
        // The page has asked for this already; without it Android refuses the service.
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Location isn't allowed");
            return;
        }
        Intent intent = new Intent(getContext(), LocationSharingService.class)
            .putExtra(LocationSharingService.URL, url)
            .putExtra(LocationSharingService.TOKEN, token)
            .putExtra(LocationSharingService.TITLE, call.getString("title", "MechaSpare"))
            .putExtra(LocationSharingService.TEXT, call.getString("text", ""));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException e) { // not allowed from the background
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), LocationSharingService.class));
        call.resolve();
    }
}
