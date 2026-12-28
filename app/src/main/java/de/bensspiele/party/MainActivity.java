package de.bensspiele.party;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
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
import com.google.android.gms.nearby.connection.ConnectionOptions;
import com.google.android.gms.nearby.connection.ConnectionType;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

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

    private Updater updater;
    /** Raumcode aus einem angetippten Einladungslink, bis JavaScript ihn abholt. */
    private volatile String invite = "";
    private boolean playing;

    private TextToSpeech tts;
    private boolean ttsStarted;
    private boolean ttsReady;
    private int spoken;
    /** Ansagen, die auf den Start der Sprachausgabe warten; nur im UI-Thread benutzt. */
    private final List<String> unspoken = new ArrayList<>();
    /** Laufende Sprachauftraege: Nummer -> Text. */
    private final Map<String, String> speaking = new ConcurrentHashMap<>();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        nearby = Nearby.getConnectionsClient(this);
        updater = new Updater(this, (state, info) -> emit("update", state, "info", info == null ? new JSONObject() : info));

        // Aus der Liste der letzten Apps kommt der alte Link noch einmal: dann nicht wieder beitreten.
        if (saved == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) invite = roomCode(getIntent());
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setTextZoom(100);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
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
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> guardEdges());
        web.loadUrl(PAGE);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String code = roomCode(i);
        if (!code.isEmpty()) emit("invite", code, null, null);
    }

    /** Der Code steht hinter # (Weblink) oder als Pfad (handyparty://raum/CODE); geprueft wird er in JavaScript. */
    private static String roomCode(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !Intent.ACTION_VIEW.equals(i.getAction())) return "";
        String c = "handyparty".equals(u.getScheme()) ? u.getLastPathSegment() : u.getFragment();
        return c == null ? "" : c;
    }

    @Override
    protected void onResume() {
        super.onResume();
        updater.resumed();
    }

    @Override
    protected void onDestroy() {
        updater.close();
        nearby.stopAdvertising();
        nearby.stopDiscovery();
        nearby.stopAllEndpoints();
        if (tts != null) tts.shutdown();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        emit("back", null, null, null);
    }

    /**
     * Waehrend eines Actionspiels: Systemleisten weg und die Zurueck-Geste am Rand aus.
     * Sonst haelt Android das Ziehen am Stick fuer "Zurueck" und bricht die Beruehrung ab.
     */
    private void action(boolean on) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (on) c.hide(WindowInsets.Type.systemBars());
            else c.show(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : View.SYSTEM_UI_FLAG_VISIBLE);
        }
        playing = on;
        guardEdges();
    }

    private void guardEdges() {
        if (Build.VERSION.SDK_INT >= 29 && web != null) {
            web.setSystemGestureExclusionRects(playing
                    ? Collections.singletonList(new Rect(0, 0, web.getWidth(), web.getHeight())) : Collections.emptyList());
        }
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

    // ---------- Sprachausgabe ----------

    /** Spricht den Text in eine WAV-Datei und reicht sie an JavaScript weiter; den Robotereffekt macht klang.js. */
    private void speak(String text) {
        if (web == null) return;
        if (ttsStarted) {
            if (ttsReady) record(text);
            else voice(text, "");
            return;
        }
        unspoken.add(text);
        if (tts == null) {
            tts = new TextToSpeech(this, status -> runOnUiThread(() -> startVoice(status == TextToSpeech.SUCCESS)));
        }
    }

    private void startVoice(boolean ok) {
        if (web == null) return;
        ttsStarted = true;
        if (ok) {
            // Englisch wie am Spielautomaten; fehlt es, spricht die Sprache des Handys.
            ttsReady = tts.setLanguage(Locale.US) >= TextToSpeech.LANG_AVAILABLE
                    || tts.setLanguage(Locale.getDefault()) >= TextToSpeech.LANG_AVAILABLE;
            tts.setPitch(0.75f);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) { }

                @Override
                public void onDone(String id) {
                    finishVoice(id, true);
                }

                @Override
                public void onError(String id) {
                    finishVoice(id, false);
                }
            });
        }
        for (String t : unspoken) speak(t);
        unspoken.clear();
    }

    private File voiceFile(String id) {
        return new File(getCacheDir(), "stimme-" + id + ".wav");
    }

    private void record(String text) {
        String id = String.valueOf(++spoken);
        speaking.put(id, text);
        if (tts.synthesizeToFile(text, new Bundle(), voiceFile(id), id) != TextToSpeech.SUCCESS) finishVoice(id, false);
    }

    private void finishVoice(String id, boolean ok) {
        String text = speaking.remove(id);
        if (text == null) return;
        File f = voiceFile(id);
        String data = "";
        if (ok) {
            byte[] b = new byte[(int) f.length()];
            try (FileInputStream in = new FileInputStream(f)) {
                int n = 0;
                while (n < b.length) {
                    int k = in.read(b, n, b.length - n);
                    if (k < 0) break;
                    n += k;
                }
                data = Base64.encodeToString(b, Base64.NO_WRAP);
            } catch (IOException e) {
                data = ""; // Ohne Ansage weiterspielen.
            }
        }
        if (f.exists() && !f.delete()) f.deleteOnExit();
        voice(text, data);
    }

    private void voice(String text, String data) {
        runOnUiThread(() -> emit("voice", text, "data", data));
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

    /** DISRUPTIVE: Nearby darf vom langsamen Bluetooth auf direktes WLAN umschalten, auch wenn dafuer das Heim-WLAN aussetzt. */
    private static AdvertisingOptions advertising() {
        return new AdvertisingOptions.Builder().setStrategy(Strategy.P2P_STAR)
                .setConnectionType(ConnectionType.DISRUPTIVE).build();
    }

    private class Bridge {
        /** Raum nicht mehr anbieten; bestehende Verbindungen bleiben. */
        @JavascriptInterface
        public void quiet() {
            runOnUiThread(() -> nearby.stopAdvertising());
        }

        @JavascriptInterface
        public void reopen(String name) {
            runOnUiThread(() -> {
                nearby.stopAdvertising();
                nearby.startAdvertising(name, SERVICE_ID, lifecycle, advertising())
                        .addOnFailureListener(e -> emit("reopenFailed", null, null, null));
            });
        }

        @JavascriptInterface
        public void action(boolean on) {
            runOnUiThread(() -> MainActivity.this.action(on));
        }

        @JavascriptInterface
        public void host(String name) {
            runOnUiThread(() -> withPermissions(() -> {
                nearby.stopAdvertising();
                nearby.startAdvertising(name, SERVICE_ID, lifecycle,
                                advertising())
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
                nearby.requestConnection(name, id, lifecycle,
                                new ConnectionOptions.Builder().setConnectionType(ConnectionType.DISRUPTIVE).build())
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
        public String invite() {
            String c = invite;
            invite = "";
            return c;
        }

        /** Einladung ueber WhatsApp, SMS usw. verschicken; der Nutzer waehlt selbst, an wen. */
        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                    .setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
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
        public void say(String text) {
            runOnUiThread(() -> speak(text));
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                throw new IllegalStateException(e);
            }
        }

        /** Fragt GitHub nach der neuesten Version; Antwort kommt als Ereignis "update". */
        @JavascriptInterface
        public void checkUpdate() {
            runOnUiThread(() -> updater.check());
        }

        @JavascriptInterface
        public void update() {
            runOnUiThread(() -> updater.start());
        }

        @JavascriptInterface
        public boolean canUpdate() {
            return updater.allowed();
        }

        /** Notausgang, falls das Update in der App nicht klappt. */
        @JavascriptInterface
        public void openPage() {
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
