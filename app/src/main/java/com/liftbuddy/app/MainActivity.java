package com.liftbuddy.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;

/** Hosts the Swole Mates web app (assets/www) in a full-screen WebView. */
public class MainActivity extends Activity {

    private static final String APP_URL = "file:///android_asset/www/";

    /** The only servers the app may contact: the AI providers in assets/www/ai.js. Keep both lists in step. */
    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList(
            "generativelanguage.googleapis.com", "api.anthropic.com", "api.openai.com", "api.mistral.ai",
            "api.groq.com", "api.deepseek.com", "api.x.ai", "openrouter.ai"));

    private WebView web;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#111111"));

        web = new WebView(this);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage = where all workouts are saved
        s.setAllowFileAccess(false);           // the app's own assets still load; other files on the phone don't
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            /** Never leave the app's own pages: any page shown here could use the bridge below. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(APP_URL);
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "NativeHttp");
        setContentView(web);

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(APP_URL + "index.html");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        WebView old = web;
        web = null;
        if (old != null) {
            if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
            old.destroy();   // stops its timers and frees its memory
        }
        super.onDestroy();
    }

    /** Runs script in the page, unless the screen has been closed in the meantime. */
    private void runJs(final String js) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.__onBack && window.__onBack()) ? 'y' : 'n'", value -> {
            if (value == null || !value.contains("y")) {
                MainActivity.super.onBackPressed();
            }
        });
    }

    /** Lets the web app call the AI providers without browser CORS limits, and vibrate after rest. */
    private class Bridge {

        @JavascriptInterface
        public void request(final String id, final String method, final String url, final String headersJson, final String body) {
            new Thread(() -> {
                int code = 0;
                String text = "";
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    if (!"https".equals(u.getProtocol()) || !HOSTS.contains(u.getHost())) throw new SecurityException("Host not allowed");
                    c = (HttpURLConnection) u.openConnection();
                    c.setInstanceFollowRedirects(false);   // a redirect would carry the API key to another server
                    boolean hasBody = !"GET".equals(method);
                    c.setRequestMethod(hasBody ? "POST" : "GET");
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(65000);
                    c.setDoOutput(hasBody);
                    JSONObject h = new JSONObject(headersJson);
                    Iterator<String> keys = h.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        c.setRequestProperty(k, h.getString(k));
                    }
                    if (hasBody) {
                        try (OutputStream os = c.getOutputStream()) {
                            os.write(body.getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    stage(id, "sent");       // reached Google, now waiting for the model
                    code = c.getResponseCode();
                    stage(id, "answer");
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) {
                        ByteArrayOutputStream buf = new ByteArrayOutputStream();
                        byte[] b = new byte[8192];
                        int n;
                        while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                        in.close();
                        text = buf.toString("UTF-8");
                    }
                } catch (Exception e) {
                    // code stays as received (0 = never reached Google)
                    if (code == 0) text = "";
                } finally {
                    if (c != null) c.disconnect();
                }
                final String js = "window.__nativeHttp(" + JSONObject.quote(id) + "," + code + "," + JSONObject.quote(text) + ")";
                runJs(js);
            }).start();
        }

        private void stage(String id, String st) {
            final String js = "window.__nativeHttpStage && window.__nativeHttpStage(" + JSONObject.quote(id) + "," + JSONObject.quote(st) + ")";
            runJs(js);
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        }
    }
}
