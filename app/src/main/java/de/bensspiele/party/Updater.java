package de.bensspiele.party;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Holt neue Versionen von GitHub und installiert sie direkt aus der App.
 * Android prueft dabei selbst, dass das Update mit demselben Schluessel signiert ist wie die installierte App.
 */
class Updater {
    interface Listener {
        /** state: neu | aktuell | offline | erlauben | laden | einbauen | fehler */
        void onUpdate(String state, JSONObject info);
    }

    private static final String REPO = "https://raw.githubusercontent.com/Ulas-lab/handy-party/";
    private static final long MAX_SIZE = 200L * 1024 * 1024;

    /** Empfaenger der Installationsmeldungen; nur im UI-Thread benutzt. */
    private static Updater current;

    private final Activity activity;
    private final Listener listener;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private boolean waiting;
    private boolean busy;

    Updater(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        current = this;
    }

    void close() {
        if (current == this) current = null;
        work.shutdownNow();
    }

    /** Fragt nur nach, ob es etwas Neues gibt. */
    void check() {
        if (busy) return;
        work.execute(() -> {
            try {
                JSONObject v = latest();
                tell(isNewer(v) ? "neu" : "aktuell", v);
            } catch (IOException | JSONException e) {
                tell("offline", null);
            }
        });
    }

    /** Laedt und installiert; holt vorher einmalig die Erlaubnis, Apps zu installieren. */
    void start() {
        if (busy) return;
        if (!allowed()) {
            waiting = true;
            tell("erlauben", null);
            try {
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())));
            } catch (ActivityNotFoundException e) {
                waiting = false;
                fail("Dieses Handy erlaubt keine Updates aus der App.");
            }
            return;
        }
        busy = true;
        work.execute(this::run);
    }

    boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || activity.getPackageManager().canRequestPackageInstalls();
    }

    /** Zurueck aus den Einstellungen: mit Erlaubnis gleich weitermachen. */
    void resumed() {
        if (!waiting) return;
        waiting = false;
        if (allowed()) start();
        else fail("Ohne die Erlaubnis kann sich die App nicht selbst erneuern.");
    }

    private void run() {
        File apk = new File(activity.getCacheDir(), "update.apk");
        try {
            JSONObject v = latest();
            if (!isNewer(v)) {
                done("aktuell", v);
                return;
            }
            String sha = download(v.getString("url"), apk, v);
            if (!sha.equalsIgnoreCase(v.getString("sha256"))) throw new IOException("Pruefsumme");
            PackageInfo p = activity.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
            if (p == null || !activity.getPackageName().equals(p.packageName) || code(p) != v.getLong("code")) {
                throw new IOException("Paket");
            }
            tell("einbauen", v);
            install(apk);
        } catch (IOException | JSONException e) {
            done("fehler", text("Das Laden hat nicht geklappt. Hast du Internet?"));
        } catch (RuntimeException e) {
            done("fehler", text("Das Update lässt sich auf diesem Handy nicht einbauen."));
        } finally {
            if (apk.exists() && !apk.delete()) apk.deleteOnExit();
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        if (!url.startsWith(REPO)) throw new IOException("Fremde Adresse");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) {
            c.disconnect();
            throw new IOException("HTTP");
        }
        return c;
    }

    private static JSONObject latest() throws IOException, JSONException {
        HttpURLConnection c = open(REPO + "main/version.json");
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0 && out.size() < 65536; ) out.write(b, 0, n);
            return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            c.disconnect();
        }
    }

    private String download(String url, File to, JSONObject v) throws IOException, JSONException {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(to)) {
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            long size = v.getLong("size");
            long got = 0;
            int shown = -1;
            byte[] b = new byte[32768];
            for (int n; (n = in.read(b)) > 0; ) {
                out.write(b, 0, n);
                hash.update(b, 0, n);
                got += n;
                if (got > MAX_SIZE) throw new IOException("Zu gross");
                int pct = (int) Math.min(100, got * 100 / Math.max(1, size));
                if (pct != shown) {
                    shown = pct;
                    tell("laden", new JSONObject().put("name", v.optString("name")).put("pct", pct));
                }
            }
            StringBuilder s = new StringBuilder();
            for (byte x : hash.digest()) s.append(String.format("%02x", x & 0xff));
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        } finally {
            c.disconnect();
        }
    }

    private void install(File apk) throws IOException {
        PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(activity.getPackageName());
        params.setSize(apk.length());
        // Ab Android 12 darf sich eine App ohne Rueckfrage selbst erneuern; sonst fragt Android einmal nach.
        if (Build.VERSION.SDK_INT >= 31) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        int id = installer.createSession(params);
        try (PackageInstaller.Session s = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("app", 0, apk.length())) {
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                s.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(activity, id, new Intent(activity, Receiver.class), flags)
                    .getIntentSender());
        } catch (IOException | RuntimeException e) {
            try {
                installer.abandonSession(id);
            } catch (SecurityException gone) {
                // Sitzung ist schon beendet.
            }
            throw e;
        }
    }

    private boolean isNewer(JSONObject v) throws JSONException {
        try {
            return v.getLong("code") > code(activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0));
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    private static JSONObject text(String t) {
        try {
            return new JSONObject().put("text", t);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private void tell(String state, JSONObject info) {
        activity.runOnUiThread(() -> listener.onUpdate(state, info));
    }

    private void done(String state, JSONObject info) {
        activity.runOnUiThread(() -> {
            busy = false;
            listener.onUpdate(state, info);
        });
    }

    private void fail(String why) {
        done("fehler", text(why));
    }

    @SuppressWarnings("deprecation")
    private void onStatus(Intent i) {
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) activity.startActivity(ask);
            else fail("Das Update lässt sich auf diesem Handy nicht einbauen.");
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            fail("Update abgebrochen.");
        } else if (status == PackageInstaller.STATUS_FAILURE_STORAGE) {
            fail("Zu wenig Speicherplatz auf dem Handy.");
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            fail("Android hat das Update abgelehnt (" + status + ").");
        }
    }

    /** Meldungen des Android-Installers; nicht von aussen erreichbar. */
    public static class Receiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (current != null) current.onStatus(intent);
        }
    }
}
