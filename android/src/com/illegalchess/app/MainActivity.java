package com.illegalchess.app;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.util.Log;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Hosts the Illegal Chess web app (bundled in assets/www) in a full-screen WebView. */
public class MainActivity extends Activity {
    private static final String TAG = "IllegalChess";
    private WebView web;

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
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return openExternal(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openExternal(Uri.parse(url));
            }
        });

        setContentView(web);
        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl("file:///android_asset/www/index.html");
        }
    }

    /** Material You bridge: wallpaper colours, night mode and system bar tinting for the web UI. */
    private class Bridge {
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

    /** Keep the app inside the WebView; send real web links to the browser. */
    private boolean openExternal(Uri uri) {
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

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
