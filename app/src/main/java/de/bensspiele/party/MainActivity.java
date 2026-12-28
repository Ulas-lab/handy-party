package de.bensspiele.party;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Duenne native Huelle: stellt der Weboberflaeche (assets/www) die Funkverbindung bereit.
 * Raum- und Spiellogik liegen komplett in JavaScript.
 */
public class MainActivity extends Activity {
    private static final String SERVICE_ID = "de.bensspiele.party";
    private static final String PAGE = "file:///android_asset/www/index.html";
    private static final String UPDATES = "https://github.com/Ulas-lab/handy-party";
    private static final int PERMISSION_REQUEST = 7;
    private static final int MAX_PENDING = 3;

    private WebView web;
    private ConnectionsClient nearby;
    private Runnable afterPermission;
    /** Noch nicht uebertragene Nachrichten je Gegenstelle; nur im UI-Thread benutzt. */
    private final Map<String, Set<Long>> pending = new HashMap<>();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        nearby = Nearby.getConnectionsClient(this);

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true; // Nie eine fremde Seite laden: sie bekaeme sonst Zugriff auf die Bridge.
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(web);
        setContentView(frame);
        // Ab Android 15 zeichnet die App unter die Systemleisten: Platz fuer Leisten und Tastatur lassen.
        if (Build.VERSION.SDK_INT >= 30) {
            frame.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
            getWindow().setDecorFitsSystemWindows(false);
        }
        web.loadUrl(PAGE);
    }

    @Override
    protected void onDestroy() {
        nearby.stopAdvertising();
        nearby.stopDiscovery();
        nearby.stopAllEndpoints();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        emit("back", null, null, null);
    }

    // ---------- Ereignisse an JavaScript ----------

    private void emit(String type, String id, String key, Object value) {
        if (web == null) return;
        try {
            JSONObject o = new JSONObject().put("type", type);
            if (id != null) o.put("id", id);
            if (key != null) o.put(key, value);
            web.evaluateJavascript("window.onNative&&window.onNative(" + JSONObject.quote(o.toString()) + ")", null);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private void emitError(String what, Exception e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : -1;
        emit("error", null, "text", what + " (" + code + ")");
    }

    // ---------- Berechtigungen ----------

    private String[] neededPermissions() {
        List<String> p = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 31) {
            p.add(Manifest.permission.BLUETOOTH_ADVERTISE);
            p.add(Manifest.permission.BLUETOOTH_CONNECT);
            p.add(Manifest.permission.BLUETOOTH_SCAN);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            p.add(Manifest.permission.NEARBY_WIFI_DEVICES);
        } else {
            p.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            p.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        p.removeIf(x -> checkSelfPermission(x) == PackageManager.PERMISSION_GRANTED);
        return p.toArray(new String[0]);
    }

    private void withPermissions(Runnable r) {
        String[] missing = neededPermissions();
        if (missing.length == 0) {
            r.run();
        } else {
            afterPermission = r;
            requestPermissions(missing, PERMISSION_REQUEST);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != PERMISSION_REQUEST) return;
        Runnable r = afterPermission;
        afterPermission = null;
        if (neededPermissions().length == 0) {
            if (r != null) r.run();
        } else {
            emit("denied", null, null, null);
        }
    }

    // ---------- Nearby ----------

    private final PayloadCallback payloads = new PayloadCallback() {
        @Override
        public void onPayloadReceived(String id, Payload p) {
            byte[] b = p.asBytes();
            if (b != null) emit("message", id, "data", new String(b, StandardCharsets.UTF_8));
        }

        @Override
        public void onPayloadTransferUpdate(String id, PayloadTransferUpdate u) {
            Set<Long> open = pending.get(id);
            if (open != null && u.getStatus() != PayloadTransferUpdate.Status.IN_PROGRESS) open.remove(u.getPayloadId());
        }
    };

    private final ConnectionLifecycleCallback lifecycle = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(String id, ConnectionInfo info) {
            // Funkverbindung annehmen; ob jemand mitspielen darf, entscheidet der Gastgeber in der Lobby.
            nearby.acceptConnection(id, payloads);
        }

        @Override
        public void onConnectionResult(String id, ConnectionResolution r) {
            pending.remove(id);
            emit(r.getStatus().isSuccess() ? "connected" : "connectFailed", id, null, null);
        }

        @Override
        public void onDisconnected(String id) {
            pending.remove(id);
            emit("disconnected", id, null, null);
        }
    };

    private final EndpointDiscoveryCallback discovery = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(String id, DiscoveredEndpointInfo info) {
            if (SERVICE_ID.equals(info.getServiceId())) emit("found", id, "name", info.getEndpointName());
        }

        @Override
        public void onEndpointLost(String id) {
            emit("lost", id, null, null);
        }
    };

    private class Bridge {
        @JavascriptInterface
        public void host(String name) {
            runOnUiThread(() -> withPermissions(() -> {
                nearby.stopAdvertising();
                nearby.startAdvertising(name, SERVICE_ID, lifecycle,
                                new AdvertisingOptions.Builder().setStrategy(Strategy.P2P_STAR).build())
                        .addOnSuccessListener(x -> emit("hosting", null, null, null))
                        .addOnFailureListener(e -> emitError("Raum kann nicht geöffnet werden", e));
            }));
        }

        @JavascriptInterface
        public void discover() {
            runOnUiThread(() -> withPermissions(() -> {
                nearby.stopDiscovery();
                nearby.startDiscovery(SERVICE_ID, discovery,
                                new DiscoveryOptions.Builder().setStrategy(Strategy.P2P_STAR).build())
                        .addOnFailureListener(e -> emitError("Suche nicht möglich", e));
            }));
        }

        @JavascriptInterface
        public void connect(String id, String name) {
            runOnUiThread(() -> {
                nearby.stopDiscovery();
                nearby.requestConnection(name, id, lifecycle)
                        .addOnFailureListener(e -> emit("connectFailed", id, null, null));
            });
        }

        @JavascriptInterface
        public void send(String id, String data, boolean skippable) {
            runOnUiThread(() -> {
                Set<Long> open = pending.computeIfAbsent(id, k -> new HashSet<>());
                // Stau auf der Funkstrecke: alte Spielstaende weglassen, der naechste ersetzt sie ohnehin.
                if (skippable && open.size() >= MAX_PENDING) return;
                Payload p = Payload.fromBytes(data.getBytes(StandardCharsets.UTF_8));
                open.add(p.getId());
                nearby.sendPayload(id, p).addOnFailureListener(e -> open.remove(p.getId()));
            });
        }

        @JavascriptInterface
        public void disconnect(String id) {
            runOnUiThread(() -> nearby.disconnectFromEndpoint(id));
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                nearby.stopAdvertising();
                nearby.stopDiscovery();
                nearby.stopAllEndpoints();
                pending.clear();
            });
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            int d = Math.max(1, Math.min(ms, 500));
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
            else v.vibrate(d);
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                throw new IllegalStateException(e);
            }
        }

        /** Oeffnet die Download-Seite im Browser; die App selbst geht nie ins Internet. */
        @JavascriptInterface
        public void update() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(UPDATES)));
                } catch (ActivityNotFoundException e) {
                    emit("error", null, "text", "Kein Browser gefunden");
                }
            });
        }

        @JavascriptInterface
        public void landscape(boolean on) {
            runOnUiThread(() -> setRequestedOrientation(on
                    ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(MainActivity.this::finish);
        }
    }
}
