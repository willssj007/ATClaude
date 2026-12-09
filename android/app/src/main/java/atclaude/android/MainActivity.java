package atclaude.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import atclaude.bridge.Bridge;
import atclaude.bridge.ForgeRuntime;
import atclaude.bridge.ImageService;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * L'application Android : une WebView qui affiche l'interface (assets/ui) et le moteur Forge
 * qui tourne dans le même processus. Les deux échangent des messages JSON par le pont.
 *
 * L'interface est servie sous https://appassets.androidplatform.net/ (adresse réservée aux
 * contenus locaux) pour que les modules JavaScript se chargent comme sur un vrai site.
 */
public class MainActivity extends Activity {

    private static final String TAG = "ArcaneTable";
    private static final String HOST = "appassets.androidplatform.net";
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("png", "image/png");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("webp", "image/webp");
        TYPES.put("json", "application/json");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("mp3", "audio/mpeg");
    }

    /** Le pont et Forge vivent aussi longtemps que le processus, même si l'activité est recréée. */
    private static Bridge bridge;
    private static MainActivity current;
    private static boolean started;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final List<String> outbox = new ArrayList<>();
    private boolean pageReady;
    private boolean flushPosted;
    private WebView web;
    /** Choix d'une photo (profil) : réponse attendue par la page. */
    private static final int PICK_IMAGE = 41;
    private ValueCallback<Uri[]> filePick;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(final Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // AT TEST (identifiant « ….test ») : sa propre synchronisation, qui ne touche jamais aux vraies données.
        if (getPackageName().endsWith(".test")) {
            System.setProperty("atclaude.channel", "test");
        }
        current = this;
        // Mises à jour : l'APK téléchargé va dans le cache de l'appli, d'où UpdateProvider le donne à l'installateur.
        System.setProperty("atclaude.updatesDir", UpdateProvider.dir(this).getPath());
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(0xFF0D0F1A);
        final WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setTextZoom(100);
        // Pas de taille de texte minimale : le texte des cartes dessinées (petites cartes, vignettes) rétrécit avec elles.
        settings.setMinimumFontSize(1);
        settings.setMinimumLogicalFontSize(1);
        WebView.setWebContentsDebuggingEnabled(true);
        web.addJavascriptInterface(new JsApi(), "AndroidBridge");
        web.setWebViewClient(new LocalClient());
        web.setWebChromeClient(new WebChromeClient() {
            // <input type="file"> de la page : la galerie (ou le sélecteur de photos du système).
            @Override
            public boolean onShowFileChooser(final WebView view, final ValueCallback<Uri[]> callback, final FileChooserParams params) {
                if (filePick != null) {
                    filePick.onReceiveValue(null);
                }
                filePick = callback;
                final Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("image/*");
                try {
                    startActivityForResult(Intent.createChooser(pick, "Choisir une photo"), PICK_IMAGE);
                    return true;
                } catch (final ActivityNotFoundException e) {
                    filePick = null;
                    return false;
                }
            }
        });
        // Barres système masquées, la page va jusqu'aux bords de l'écran, encoche de la caméra comprise :
        // elle reçoit la position de l'encoche et n'écarte que ce qui tomberait dessous.
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0D0F1A);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                cutoutJson = describeCutout(insets.getDisplayCutout());
                web.evaluateJavascript("window.__atCutout && window.__atCutout(" + cutoutJson + ")", null);
            }
            return insets;
        });
        setContentView(root);
        hideSystemBars();

        if (bridge == null) {
            installThumbnailer();
            bridge = new Bridge(MainActivity::deliver);
            // « Redémarrer maintenant » (nouvelles cartes de Forge préparées) : un vrai relancement de l'appli.
            Bridge.setRestarter(() -> {
                final MainActivity activity = current;
                if (activity != null) {
                    activity.ui.post(() -> Phoenix.rebirth(activity));
                }
            });
            try {
                Bridge.setAppVersion(getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
            } catch (final android.content.pm.PackageManager.NameNotFoundException e) {
                // version inconnue : l'interface affiche seulement celle de Forge
            }
        }
        web.loadUrl("https://" + HOST + "/index.html");
        if (!started) {
            started = true;
            startForge();
        }
    }

    /**
     * Petites images du plateau : l'image est décodée directement à la moitié (ou au quart) de sa taille par
     * BitmapFactory (rapide, peu de mémoire), puis gardée en JPEG dans le cache.
     */
    private static void installThumbnailer() {
        ImageService.thumbnailer = (source, target, width) -> {
            final BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(source.getPath(), bounds);
            if (bounds.outWidth <= 0 || bounds.outWidth < width * 2) {
                return false;
            }
            int sample = 2;
            while (bounds.outWidth / (sample * 2) >= width) {
                sample *= 2;
            }
            final BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            final Bitmap bitmap = BitmapFactory.decodeFile(source.getPath(), opts);
            if (bitmap == null) {
                return false;
            }
            try (FileOutputStream out = new FileOutputStream(target)) {
                return bitmap.compress(Bitmap.CompressFormat.JPEG, 84, out);
            } finally {
                bitmap.recycle();
            }
        };
    }

    /** Installe les ressources puis démarre Forge, en arrière-plan : cela prend de quelques secondes à une minute. */
    private void startForge() {
        final File filesDir = getFilesDir();
        final File external = getExternalFilesDir(null);
        final Thread loader = new Thread(() -> {
            try {
                final File assets = ResInstaller.ensure(this, percent -> bridge.notifyLoading("Installation des cartes…", percent));
                final File cache = external != null ? new File(external, "cache") : new File(filesDir, "cache");
                ForgeRuntime.init(bridge, new ForgeRuntime.Paths(
                        assets.getAbsolutePath(), new File(filesDir, "data").getAbsolutePath(), cache.getAbsolutePath()), false);
            } catch (final Throwable e) {
                Log.e(TAG, "Échec du démarrage de Forge", e);
                bridge.notifyFatal("Échec du démarrage de Forge : " + e);
            }
        }, "arcane-loader");
        loader.start();
    }

    // ------------------------------------------------------------------ messages vers l'interface

    /** Appelé par le pont depuis n'importe quel fil : les messages sont regroupés et envoyés à la WebView. */
    private static void deliver(final String json) {
        final MainActivity activity = current;
        if (activity == null) {
            return;
        }
        synchronized (activity.outbox) {
            activity.outbox.add(json);
            if (activity.flushPosted) {
                return;
            }
            activity.flushPosted = true;
        }
        activity.ui.postDelayed(activity::flush, 16);
    }

    private void flush() {
        final List<String> batch;
        synchronized (outbox) {
            flushPosted = false;
            if (!pageReady || outbox.isEmpty()) {
                return;
            }
            batch = atclaude.bridge.Bridge.dropStaleStates(new ArrayList<>(outbox));
            outbox.clear();
        }
        final StringBuilder js = new StringBuilder("window.__atReceiveMany && window.__atReceiveMany([");
        for (int i = 0; i < batch.size(); i++) {
            if (i > 0) {
                js.append(',');
            }
            js.append(JSONObject.quote(batch.get(i)));
        }
        js.append("])");
        web.evaluateJavascript(js.toString(), null);
    }

    /** Messages de l'interface : appelés par la WebView sur un fil à elle. */
    /** Encoche de la caméra en pixels CSS : marges de sécurité et rectangles occupés. */
    private static volatile String cutoutJson = "{}";

    @android.annotation.TargetApi(Build.VERSION_CODES.P)
    private String describeCutout(final DisplayCutout cutout) {
        final JSONObject o = new JSONObject();
        try {
            if (cutout != null) {
                final float d = getResources().getDisplayMetrics().density;
                o.put("left", cutout.getSafeInsetLeft() / d);
                o.put("top", cutout.getSafeInsetTop() / d);
                o.put("right", cutout.getSafeInsetRight() / d);
                o.put("bottom", cutout.getSafeInsetBottom() / d);
                final org.json.JSONArray rects = new org.json.JSONArray();
                for (final android.graphics.Rect r : cutout.getBoundingRects()) {
                    final JSONObject j = new JSONObject();
                    j.put("l", r.left / d);
                    j.put("t", r.top / d);
                    j.put("r", r.right / d);
                    j.put("b", r.bottom / d);
                    rects.put(j);
                }
                o.put("rects", rects);
            }
        } catch (final org.json.JSONException e) {
            return "{}";
        }
        return o.toString();
    }

    @Override
    protected void onActivityResult(final int requestCode, final int resultCode, final Intent data) {
        if (requestCode == PICK_IMAGE) {
            if (filePick != null) {
                filePick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                filePick = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private static final class JsApi {
        @JavascriptInterface
        public void send(final String json) {
            bridge.receive(json);
        }

        @JavascriptInterface
        public String cutout() {
            return cutoutJson;
        }

        /** « any » : écrans des decks, qu'on peut tenir en portrait ; sinon paysage, comme au lancement. */
        @JavascriptInterface
        public void setOrientation(final String mode) {
            final MainActivity activity = current;
            if (activity != null) {
                activity.ui.post(() -> activity.setRequestedOrientation("any".equals(mode)
                        ? ActivityInfo.SCREEN_ORIENTATION_SENSOR : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE));
            }
        }

        /**
         * Installe l'APK d'une mise à jour téléchargée : « installing » (l'installateur d'Android s'ouvre), « permission »
         * (Android demande d'abord d'autoriser l'installation depuis cette appli : ses réglages s'ouvrent, et
         * l'installation reprend au retour), ou « missing » (fichier introuvable).
         */
        @JavascriptInterface
        public String installUpdate(final String path) {
            final MainActivity activity = current;
            final java.io.File file = new java.io.File(path == null ? "" : path);
            if (activity == null || !file.isFile() || !file.getName().endsWith(".apk")
                    || !file.getParentFile().equals(UpdateProvider.dir(activity))) {
                return "missing";
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.getPackageManager().canRequestPackageInstalls()) {
                activity.pendingUpdate = file;
                activity.ui.post(() -> {
                    try {
                        activity.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName())));
                    } catch (final ActivityNotFoundException e) {
                        activity.startInstall(file);
                    }
                });
                return "permission";
            }
            activity.ui.post(() -> activity.startInstall(file));
            return "installing";
        }

        /** « Partager » d'Android pour un fichier préparé par le pont (cartes perso, image d'une carte). */
        @JavascriptInterface
        public String shareFile(final String path, final String title) {
            final MainActivity activity = current;
            final java.io.File file = new java.io.File(path == null ? "" : path);
            final String mime = UpdateProvider.mime(file.getName());
            if (activity == null || mime == null || !file.isFile() || !file.getParentFile().equals(UpdateProvider.dir(activity))) {
                return "missing";
            }
            activity.ui.post(() -> {
                final Uri uri = Uri.parse("content://" + activity.getPackageName() + ".updates/" + Uri.encode(file.getName()));
                final Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(android.content.ClipData.newRawUri(file.getName(), uri));
                try {
                    activity.startActivity(Intent.createChooser(send, title == null || title.isEmpty() ? file.getName() : title));
                } catch (final ActivityNotFoundException e) {
                    // aucune appli pour partager
                }
            });
            return "shared";
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            final MainActivity activity = current;
            if (activity != null) {
                activity.ui.post(() -> activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))));
            }
        }
    }

    // ------------------------------------------------------------------ contenus locaux

    private final class LocalClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(final WebView view, final WebResourceRequest request) {
            final Uri url = request.getUrl();
            if (!HOST.equals(url.getHost())) {
                return null;
            }
            final String path = url.getPath() == null || url.getPath().equals("/") ? "/index.html" : url.getPath();
            if (path.equals("/cardimg")) {
                return cardImage(url.getQueryParameter("key"), url.getQueryParameter("lang"), "1".equals(url.getQueryParameter("exact")),
                        "s".equals(url.getQueryParameter("size")));
            }
            try {
                final InputStream in = getAssets().open("ui" + path);
                final String ext = path.contains(".") ? path.substring(path.lastIndexOf('.') + 1) : "";
                final String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
                final WebResourceResponse response = new WebResourceResponse(type, "utf-8", in);
                final Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                response.setResponseHeaders(headers);
                return response;
            } catch (final IOException e) {
                return notFound();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(final WebView view, final WebResourceRequest request) {
            final Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) {
                return false;
            }
            // Liens externes (Scryfall, Moxfield...) : ouverts dans le navigateur.
            startActivity(new Intent(Intent.ACTION_VIEW, url));
            return true;
        }

        @Override
        public void onPageFinished(final WebView view, final String url) {
            synchronized (outbox) {
                pageReady = true;
            }
            flush();
        }
    }

    private static WebResourceResponse cardImage(final String key, final String lang, final boolean exact, final boolean small) {
        ImageService.Served img = ImageService.image(key, lang, ImageService.IMAGE_WAIT_MS, exact);
        if (small) {
            // Carte du plateau : la petite image (voir installThumbnailer).
            img = ImageService.small(key, img);
        }
        if (img == null) {
            return notFound();
        }
        try {
            final File file = img.file();
            final WebResourceResponse response = new WebResourceResponse(ImageService.contentType(file), null, new FileInputStream(file));
            final Map<String, String> headers = new HashMap<>();
            // L'anglais servi en attendant la version française ne doit pas rester dans le cache.
            headers.put("Cache-Control", img.cacheable() ? "max-age=604800" : "no-store");
            response.setResponseHeaders(headers);
            return response;
        } catch (final IOException e) {
            return notFound();
        }
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    // ------------------------------------------------------------------ cycle de vie

    @Override
    public void onBackPressed() {
        // L'interface ferme d'abord ses fenêtres ; sinon l'application passe en arrière-plan
        // (la partie continue au lieu d'être perdue).
        web.evaluateJavascript("window.__atBack ? window.__atBack() : false", value -> {
            if (!"true".equals(value)) {
                moveTaskToBack(true);
            }
        });
    }

    @Override
    public void onWindowFocusChanged(final boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            final WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    /** Depuis quand l'appli est en arrière-plan (0 : au premier plan). */
    private long hiddenSince;

    /**
     * Revenir dans l'appli ne la relance pas : de nouvelles cartes de Forge préparées attendraient indéfiniment. Après
     * une longue absence, hors partie, l'appli se relance d'elle-même pour qu'elles servent.
     */
    private static final long RESTART_AFTER_MS = 10L * 60 * 1000;

    @Override
    protected void onStop() {
        super.onStop();
        hiddenSince = android.os.SystemClock.elapsedRealtime();
    }

    @Override
    protected void onStart() {
        super.onStart();
        final long since = hiddenSince;
        hiddenSince = 0;
        if (since > 0 && android.os.SystemClock.elapsedRealtime() - since >= RESTART_AFTER_MS
                && bridge != null && bridge.shouldRestartForData()) {
            Log.i(TAG, "Nouvelles cartes de Forge prêtes : relance de l'appli");
            Phoenix.rebirth(this);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // L'appli revient au premier plan sans être relancée : l'interface revérifie les mises à jour.
        web.evaluateJavascript("window.dispatchEvent(new Event('at-resume'))", null);
        // Retour des réglages « installer des applis inconnues » : l'installation reprend si elle est permise.
        final java.io.File file = pendingUpdate;
        if (file != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls())) {
            pendingUpdate = null;
            startInstall(file);
        }
    }

    /** Mise à jour en attente de la permission d'installer (réglages ouverts). */
    private java.io.File pendingUpdate;

    /** Ouvre l'installateur d'Android sur l'APK de la mise à jour (il demande confirmation ; les données sont gardées). */
    private void startInstall(final java.io.File file) {
        final Uri uri = Uri.parse("content://" + getPackageName() + ".updates/" + Uri.encode(file.getName()));
        final Intent install = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, UpdateProvider.MIME)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(install);
        } catch (final ActivityNotFoundException e) {
            Log.w(TAG, "installateur introuvable", e);
        }
    }

    @Override
    protected void onDestroy() {
        if (current == this) {
            current = null;
        }
        web.destroy();
        super.onDestroy();
    }
}
