package com.illegalchess.app;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.speech.tts.TextToSpeech;
import android.view.HapticFeedbackConstants;
import java.util.Locale;

/** Hosts the Illegal Chess web app (bundled in assets/www) in a full-screen WebView. */
public class MainActivity extends Activity {
    private static final String TAG = "IllegalChess";
    /** The bundled web app is served from this virtual https origin (needed for Web Workers + WASM: Stockfish). */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingIcon = null;
    private static final String[] ICONS = { "green", "blue", "violet", "pink", "orange", "black" };
    private static final String[] ALIASES = { "IconGreen", "IconBlue", "IconViolet", "IconPink", "IconOrange", "IconBlack" };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.bg));
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) { return true; }
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // localStorage for settings
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, "console: " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "page loaded: " + url);
                int[] loc = new int[2];
                view.getLocationOnScreen(loc);
                Log.i(TAG, "IC-WEBVIEW " + loc[0] + " " + loc[1] + " " + getResources().getDisplayMetrics().density);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serveAsset(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return serveAsset(Uri.parse(url));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return openExternal(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openExternal(Uri.parse(url));
            }
        });

        // Native splash (logo on the theme colour) until the page has painted its first frame:
        // the WebView's cold start no longer shows as a blank screen.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getResources().getColor(R.color.bg));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        FrameLayout sp = new FrameLayout(this);
        splash = sp;
        sp.setBackgroundColor(getResources().getColor(R.color.bg));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_launcher_foreground);
        int size = (int) (200 * getResources().getDisplayMetrics().density);
        sp.addView(logo, new FrameLayout.LayoutParams(size, size, Gravity.CENTER));
        root.addView(sp, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() { hideSplash(); }
        }, 6000); // failsafe
        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(START_URL);
        }
    }

    /** Native splash overlay, removed once the page has painted. */
    private View splash;

    private void hideSplash() {
        final View v = splash;
        if (v == null) return;
        splash = null;
        v.animate().alpha(0f).setDuration(150).withEndAction(new Runnable() {
            @Override public void run() { ((FrameLayout) v.getParent()).removeView(v); }
        }).start();
    }

    private class Bridge {
        /** Called by the page once its first frame (the home screen) has been painted. */
        @JavascriptInterface
        public void ready() {
            runOnUiThread(new Runnable() {
                @Override public void run() { hideSplash(); }
            });
        }

        @JavascriptInterface
        public String getSeed() {
            if (Build.VERSION.SDK_INT >= 31) {
                try {
                    int c = getResources().getColor(android.R.color.system_accent1_500, getTheme());
                    return String.format("#%06x", c & 0xFFFFFF);
                } catch (Exception ignored) { }
            }
            return "";
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(android.content.ClipData.newPlainText("illChess", text));
                    } catch (Exception e) { Log.w("IC", "copy failed", e); }
                }
            });
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, "Invite a friend"));
                    } catch (Exception e) { Log.w("IC", "share failed", e); }
                }
            });
        }

        /** Bots speak their trash talk; every bot has its own pitch and speed. */
        @JavascriptInterface
        public void speak(final String text, final float pitch, final float rate) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        if (tts == null) {
                            tts = new TextToSpeech(MainActivity.this, new TextToSpeech.OnInitListener() {
                                @Override public void onInit(int status) {
                                    ttsReady = status == TextToSpeech.SUCCESS;
                                    if (ttsReady) { try { tts.setLanguage(Locale.US); } catch (Exception ignored) { } say(text, pitch, rate); }
                                }
                            });
                        } else if (ttsReady) say(text, pitch, rate);
                    } catch (Exception e) { Log.w(TAG, "tts failed", e); }
                }
            });
        }

        @JavascriptInterface
        public void hush() {
            runOnUiThread(new Runnable() {
                @Override public void run() { try { if (tts != null && ttsReady) tts.stop(); } catch (Exception ignored) { } }
            });
        }

        /** A short buzz: tick (taps), move, capture, confirm, heavy (game over, trophies). */
        @JavascriptInterface
        public void haptic(final String kind) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    int c;
                    if ("heavy".equals(kind)) c = HapticFeedbackConstants.LONG_PRESS;
                    else if ("capture".equals(kind)) c = HapticFeedbackConstants.VIRTUAL_KEY;
                    else if ("confirm".equals(kind)) c = Build.VERSION.SDK_INT >= 23 ? HapticFeedbackConstants.CONTEXT_CLICK : HapticFeedbackConstants.VIRTUAL_KEY;
                    else if ("move".equals(kind)) c = HapticFeedbackConstants.KEYBOARD_TAP;
                    else c = HapticFeedbackConstants.CLOCK_TICK;
                    try { web.performHapticFeedback(c, HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING); } catch (Exception ignored) { }
                }
            });
        }

        /** Home-screen icon colour. Applied when the app goes to the background, so the launcher does not close the app. */
        @JavascriptInterface
        public void setIcon(String id) {
            for (String c : ICONS) if (c.equals(id)) { pendingIcon = id; break; }
            getSharedPreferences("ic", MODE_PRIVATE).edit().putString("pendingIcon", pendingIcon).apply();
        }

        @JavascriptInterface
        public String getVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "2.3"; }
        }

        @JavascriptInterface
        public boolean isNightMode() {
            int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            return mode == Configuration.UI_MODE_NIGHT_YES;
        }

        @JavascriptInterface
        public void setSystemBars(final String hex, final boolean light) {
            runOnUiThread(new Runnable() {
                @Override public void run() { applyBars(hex, light); }
            });
        }
    }

    @SuppressWarnings("deprecation")
    private void applyBars(String hex, boolean light) {
        int color;
        try { color = Color.parseColor(hex); } catch (Exception e) { return; }
        Window w = getWindow();
        w.setStatusBarColor(color);
        w.setNavigationBarColor(color);
        web.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= 23) {
            int flags = w.getDecorView().getSystemUiVisibility();
            int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) lightFlags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            flags = light ? (flags | lightFlags) : (flags & ~lightFlags);
            w.getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Night mode or wallpaper palette changed: let the web UI regenerate its scheme.
        if (web != null) web.evaluateJavascript("window.IllegalTheme && window.IllegalTheme.refresh()", null);
    }

    /** Serve files from assets/www for https://appassets.androidplatform.net/... */
    private WebResourceResponse serveAsset(Uri uri) {
        if (uri == null || !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
        if (path.contains("..")) return null;
        try {
            InputStream in = getAssets().open("www" + path);
            String mime = mimeFor(path);
            boolean text = mime.startsWith("text/") || mime.endsWith("javascript") || mime.endsWith("json") || mime.endsWith("svg+xml");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "UTF-8" : null, in);
            java.util.Map<String, String> h = new java.util.HashMap<>();
            h.put("Cache-Control", "no-cache");
            h.put("Access-Control-Allow-Origin", "*");
            r.setResponseHeaders(h);
            return r;
        } catch (IOException e) {
            Log.w(TAG, "missing asset: " + path);
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        return "application/octet-stream";
    }

    /** Keep the app inside the WebView; send real web links to the browser. */
    private boolean openExternal(Uri uri) {
        if (HOST.equals(uri.getHost())) return false;
        String scheme = uri.getScheme();
        if ("http".equals(scheme) || "https".equals(scheme)) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) { }
            return true;
        }
        return false;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        // Let the page close dialogs / cancel selection first; exit if nothing to close.
        web.evaluateJavascript(
            "(window.IllegalChess && window.IllegalChess.back) ? window.IllegalChess.back() : false",
            value -> {
                if (!"true".equals(value)) {
                    moveTaskToBack(true);
                }
            });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    private void say(String text, float pitch, float rate) {
        try {
            tts.setPitch(Math.max(0.3f, Math.min(2.5f, pitch)));
            tts.setSpeechRate(Math.max(0.5f, Math.min(2f, rate)));
            if (Build.VERSION.SDK_INT >= 21) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ic");
        } catch (Exception e) { Log.w(TAG, "say failed", e); }
    }

    private void applyIcon() {
        String id = pendingIcon;
        if (id == null) id = getSharedPreferences("ic", MODE_PRIVATE).getString("pendingIcon", null);
        if (id == null) return;
        pendingIcon = null;
        getSharedPreferences("ic", MODE_PRIVATE).edit().remove("pendingIcon").apply();
        PackageManager pm = getPackageManager();
        try {
            // Enable the new alias first so there is always a launcher entry.
            for (int i = 0; i < ICONS.length; i++) if (ICONS[i].equals(id))
                pm.setComponentEnabledSetting(new ComponentName(this, getPackageName() + "." + ALIASES[i]), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (int i = 0; i < ICONS.length; i++) if (!ICONS[i].equals(id))
                pm.setComponentEnabledSetting(new ComponentName(this, getPackageName() + "." + ALIASES[i]), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
            Log.i(TAG, "IC-ICON " + id);
        } catch (Exception e) { Log.w(TAG, "icon switch failed", e); }
    }

    @Override
    protected void onStop() {
        applyIcon();
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { try { tts.shutdown(); } catch (Exception ignored) { } }
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
