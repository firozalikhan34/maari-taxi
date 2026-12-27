package com.maarigadi.driver;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.app.Notification;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.print.PrintManager;
import android.content.Context;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.util.Base64;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.URLConnection;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final int FILE_PICKER_REQUEST = 10;
    private static final int LOCATION_REQUEST = 11;
    private static final int NOTIFICATION_REQUEST = 12;
    private static final String ALERT_CHANNEL = "driver_rides";
    private ValueCallback<Uri[]> fileCallback;
    private GeolocationPermissions.Callback locationCallback;
    private String locationOrigin;
    private String appHost = "appassets.androidplatform.net";
    private WebView webView;
    private FrameLayout splashLayer;
    private boolean splashDismissed;
    private long splashStartedAt;
    private static final long SPLASH_ANIMATION_MS = 2750L;
    private static final long MAX_SPLASH_MS = 2820L;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(ALERT_CHANNEL, "Ride offers", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("New rides and direct offers");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        getWindow().setStatusBarColor(Color.rgb(2, 6, 23));
        getWindow().setNavigationBarColor(Color.rgb(7, 13, 30));
        getWindow().getDecorView().setSystemUiVisibility(0);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        FrameLayout root = new FrameLayout(this);
        splashLayer = new FrameLayout(this);
        int logoResource = getResources().getIdentifier("maari_gadi_logo", "drawable", getPackageName());
        splashStartedAt = SystemClock.uptimeMillis();
        splashLayer.addView(new SplashAnimationView(this, logoResource),
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(splashLayer, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        mainHandler.postDelayed(this::dismissSplash, MAX_SPLASH_MS);
        // Let Android draw the splash before WebView's first-time initialization.
        mainHandler.postDelayed(() -> initializeWebView(root), 120L);
    }

    private void initializeWebView(FrameLayout root) {
        try (InputStream stream = getAssets().open("web/android-origin.json")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[1024];
            int count;
            while ((count = stream.read(buffer)) != -1) output.write(buffer, 0, count);
            String configured = new JSONObject(output.toString("UTF-8")).optString("host", "");
            if (configured.matches("[a-zA-Z0-9.-]+")) appHost = configured;
        } catch (Exception ignored) { }

        webView = new WebView(this);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.setBackgroundColor(Color.rgb(11, 20, 37));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMixedContentMode((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0
                ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.addJavascriptInterface(new DriverBridge(), "AndroidDriver");
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (url.startsWith("https://" + appHost + "/index.html")) {
                    long remaining = Math.max(0L, SPLASH_ANIMATION_MS - (SystemClock.uptimeMillis() - splashStartedAt));
                    mainHandler.postDelayed(MainActivity.this::dismissSplash, remaining);
                }
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"https".equals(uri.getScheme()) || !appHost.equals(uri.getHost())) return null;
                String assetPath = uri.getPath();
                if (assetPath == null || assetPath.equals("/")) assetPath = "/index.html";
                if (!assetPath.equals("/index.html") && !assetPath.startsWith("/assets/") && !assetPath.startsWith("/src/assets/")) return null;
                if (assetPath.contains("..") || assetPath.contains("\\")) return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, null);
                String name = "web" + assetPath;
                try {
                    InputStream stream = getAssets().open(name);
                    String mime = URLConnection.guessContentTypeFromName(name);
                    if (name.endsWith(".js")) mime = "text/javascript";
                    if (name.endsWith(".svg")) mime = "image/svg+xml";
                    if (name.endsWith(".css")) mime = "text/css";
                    if (mime == null) mime = "application/octet-stream";
                    return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null, stream);
                } catch (IOException ignored) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (appHost.equals(uri.getHost())) return false;
                String scheme = uri.getScheme();
                if ("intent".equals(scheme) || "upi".equals(scheme) || "tel".equals(scheme)
                        || "mailto".equals(scheme) || "sms".equals(scheme)) {
                    openExternal(uri);
                    return true;
                }
                if (request.isForMainFrame() && request.hasGesture()
                        && ("https".equals(scheme) || "http".equals(scheme))) {
                    openExternal(uri);
                    return true;
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent chooser = params.createIntent();
                    startActivityForResult(chooser, FILE_PICKER_REQUEST);
                } catch (Exception error) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
                }
                return true;
            }

            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!origin.equals("https://" + appHost)) { callback.invoke(origin, false, false); return; }
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                    return;
                }
                locationOrigin = origin;
                locationCallback = callback;
                requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, LOCATION_REQUEST);
            }

            @Override public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                WebView popup = new WebView(MainActivity.this);
                popup.setWebViewClient(new WebViewClient() {
                    @Override public boolean shouldOverrideUrlLoading(WebView ignored, WebResourceRequest request) {
                        openExternal(request.getUrl());
                        popup.destroy();
                        return true;
                    }
                });
                ((WebView.WebViewTransport) resultMsg.obj).setWebView(popup);
                resultMsg.sendToTarget();
                return true;
            }
        });
        webView.setAlpha(0f);
        root.addView(webView, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.loadUrl("https://" + appHost + "/index.html");
    }

    private void dismissSplash() {
        if (splashDismissed || splashLayer == null || webView == null || isFinishing()) return;
        splashDismissed = true;
        FrameLayout splash = splashLayer;
        webView.animate().alpha(1f).setDuration(160L).start();
        splash.animate().alpha(0f).setDuration(160L).withEndAction(() -> {
            ViewGroup parent = (ViewGroup) splash.getParent();
            if (parent != null) parent.removeView(splash);
            splashLayer = null;
            getWindow().setNavigationBarColor(Color.rgb(16, 28, 48));
            getWindow().getDecorView().setSystemUiVisibility(0);
        }).start();
    }

    private final class SplashAnimationView extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path mapRoads = new Path();
        private final Path mapHighways = new Path();
        private final Path route = new Path();
        private final Path routeVisible = new Path();
        private final Path pin = new Path();
        private final PathMeasure routeMeasure = new PathMeasure();
        private final float[] carPosition = new float[2];
        private final float[] carTangent = new float[2];
        private final RectF logoCard = new RectF();
        private final Typeface brandTypeface = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        private final Typeface logoTypeface = Typeface.create("serif", Typeface.BOLD);
        private final DashPathEffect routeDots;
        private final Drawable logo;
        private final float density = getResources().getDisplayMetrics().density;
        private float destinationX;
        private float destinationY;

        SplashAnimationView(Context context, int logoResource) {
            super(context);
            logo = logoResource == 0 ? null : getDrawable(logoResource);
            routeDots = new DashPathEffect(new float[] { dp(3), dp(8) }, 0);
            pin.moveTo(0, dp(8));
            pin.cubicTo(-dp(18), -dp(10), -dp(15), -dp(30), 0, -dp(30));
            pin.cubicTo(dp(15), -dp(30), dp(18), -dp(10), 0, dp(8));
            pin.close();
            setContentDescription("Maari Gadi animated route splash screen");
        }

        private float dp(float value) { return value * density; }
        private float clamp(float value) { return Math.max(0f, Math.min(1f, value)); }
        private float ease(float value) {
            float x = clamp(value);
            return x * x * (3f - 2f * x);
        }

        @Override protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
            super.onSizeChanged(width, height, oldWidth, oldHeight);
            destinationX = width * 0.84f;
            destinationY = height * 0.39f;
            mapRoads.reset();
            for (int i = -1; i < 8; i++) {
                float x = width * i / 6f;
                mapRoads.moveTo(x, 0);
                mapRoads.cubicTo(x + width * 0.09f, height * 0.35f,
                        x - width * 0.07f, height * 0.65f, x + width * 0.04f, height);
            }
            for (int i = 0; i < 13; i++) {
                float y = height * i / 12f;
                mapRoads.moveTo(0, y);
                mapRoads.cubicTo(width * 0.30f, y - dp(15), width * 0.63f, y + dp(21),
                        width, y - dp(8));
            }
            mapHighways.reset();
            mapHighways.moveTo(width * 0.08f, height * 0.23f);
            mapHighways.lineTo(width * 0.83f, height * 0.16f);
            mapHighways.moveTo(width * 0.10f, height * 0.51f);
            mapHighways.lineTo(width * 0.90f, height * 0.47f);
            float cardWidth = Math.min(width * 0.55f, dp(210));
            float cardHeight = cardWidth * 1.02f;
            logoCard.set(-cardWidth / 2, -cardHeight / 2, cardWidth / 2, cardHeight / 2);
            route.reset();
            route.moveTo(width * 0.13f, height * 0.41f);
            route.cubicTo(width * 0.30f, height * 0.27f, width * 0.47f, height * 0.48f,
                    width * 0.59f, height * 0.35f);
            route.cubicTo(width * 0.69f, height * 0.27f, width * 0.77f, height * 0.43f,
                    destinationX, destinationY);
            routeMeasure.setPath(route, false);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            int width = getWidth();
            int height = getHeight();
            if (width == 0 || height == 0) return;
            long elapsed = Math.min(SPLASH_ANIMATION_MS, SystemClock.uptimeMillis() - splashStartedAt);
            canvas.drawColor(Color.rgb(7, 13, 30));
            drawCityMap(canvas, width, height);
            drawHeading(canvas, width, height);
            drawRoute(canvas, elapsed);
            drawDestination(canvas, elapsed);
            drawLogo(canvas, width, height, elapsed);
            if (elapsed < SPLASH_ANIMATION_MS && !splashDismissed) postInvalidateOnAnimation();
        }

        private void drawCityMap(Canvas canvas, int width, int height) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(dp(1.1f));
            paint.setColor(Color.rgb(25, 40, 64));
            canvas.drawPath(mapRoads, paint);
            paint.setStrokeWidth(dp(2));
            paint.setColor(Color.rgb(35, 53, 77));
            canvas.drawPath(mapHighways, paint);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(Color.rgb(30, 48, 73));
            for (int row = 0; row < 5; row++) {
                for (int column = 0; column < 4; column++) {
                    float x = width * (0.12f + column * 0.24f);
                    float y = height * (0.17f + row * 0.17f);
                    canvas.drawCircle(x, y, dp(1.6f), paint);
                }
            }
        }

        private void drawHeading(Canvas canvas, int width, int height) {
            paint.setStyle(Paint.Style.FILL);
            paint.setTypeface(brandTypeface);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setTextSize(dp(13));
            paint.setColor(Color.rgb(245, 171, 38));
            canvas.drawText("MAARI GADI", width * 0.5f, height * 0.12f, paint);
            paint.setStrokeWidth(dp(1));
            paint.setColor(Color.rgb(93, 69, 28));
            canvas.drawLine(width * 0.34f, height * 0.14f, width * 0.66f, height * 0.14f, paint);
        }

        private void drawRoute(Canvas canvas, long elapsed) {
            float progress = ease((elapsed - 100f) / 1250f);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setPathEffect(routeDots);
            paint.setStrokeWidth(dp(2));
            paint.setColor(Color.rgb(65, 72, 75));
            canvas.drawPath(route, paint);
            paint.setPathEffect(null);
            if (progress <= 0f) return;
            routeVisible.reset();
            routeMeasure.getSegment(0, routeMeasure.getLength() * progress, routeVisible, true);
            paint.setStrokeWidth(dp(18));
            paint.setColor(Color.argb(20, 255, 178, 38));
            canvas.drawPath(routeVisible, paint);
            paint.setStrokeWidth(dp(9));
            paint.setColor(Color.argb(65, 255, 184, 42));
            canvas.drawPath(routeVisible, paint);
            paint.setStrokeWidth(dp(3.2f));
            paint.setColor(Color.rgb(255, 192, 60));
            canvas.drawPath(routeVisible, paint);
            if (progress < 0.995f) {
                routeMeasure.getPosTan(routeMeasure.getLength() * progress, carPosition, carTangent);
                drawCar(canvas, carPosition[0], carPosition[1],
                        (float) Math.toDegrees(Math.atan2(carTangent[1], carTangent[0])));
            }
        }

        private void drawCar(Canvas canvas, float x, float y, float degrees) {
            canvas.save();
            canvas.translate(x, y);
            canvas.rotate(degrees);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(Color.argb(55, 255, 180, 33));
            canvas.drawCircle(0, 0, dp(20), paint);
            paint.setColor(Color.rgb(255, 190, 47));
            canvas.drawRoundRect(-dp(15), -dp(8), dp(15), dp(8), dp(6), dp(6), paint);
            paint.setColor(Color.rgb(8, 19, 37));
            canvas.drawRoundRect(-dp(5), -dp(6), dp(7), dp(6), dp(3), dp(3), paint);
            paint.setColor(Color.rgb(255, 228, 143));
            canvas.drawCircle(dp(14), -dp(4), dp(1.5f), paint);
            canvas.drawCircle(dp(14), dp(4), dp(1.5f), paint);
            canvas.restore();
        }

        private void drawDestination(Canvas canvas, long elapsed) {
            float progress = clamp((elapsed - 1180f) / 580f);
            if (progress <= 0f) return;
            float bounce = (float) Math.abs(Math.sin(progress * Math.PI * 2.5f))
                    * (1f - progress) * dp(27);
            float x = destinationX;
            float y = destinationY - bounce;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(Color.argb((int) (65 * progress), 255, 183, 35));
            canvas.drawCircle(x, destinationY - dp(10), dp(25 + 8 * progress), paint);
            canvas.save();
            canvas.translate(x, y);
            paint.setColor(Color.argb((int) (255 * progress), 255, 185, 45));
            canvas.drawPath(pin, paint);
            paint.setColor(Color.rgb(8, 18, 35));
            canvas.drawCircle(0, -dp(15), dp(5), paint);
            canvas.restore();
        }

        private void drawLogo(Canvas canvas, int width, int height, long elapsed) {
            float reveal = ease((elapsed - 1550f) / 650f);
            if (reveal <= 0f) return;
            float centerX = width * 0.5f;
            float centerY = height * 0.665f;
            canvas.save();
            canvas.translate(centerX, centerY + (1f - reveal) * dp(26));
            canvas.scale(0.88f + 0.12f * reveal, 0.88f + 0.12f * reveal);
            if (logo != null) {
                logo.setBounds(Math.round(logoCard.left), Math.round(logoCard.top),
                        Math.round(logoCard.right), Math.round(logoCard.bottom));
                logo.setAlpha((int) (255 * reveal));
                // The supplied transparent artwork has a black wordmark. Draw the car
                // and Gujarati mark unchanged, then use a light wordmark on this dark splash.
                canvas.save();
                canvas.clipRect(logoCard.left, logoCard.top, logoCard.right,
                        logoCard.top + logoCard.height() * 0.61f);
                logo.draw(canvas);
                canvas.restore();
                canvas.save();
                canvas.clipRect(logoCard.left, logoCard.top + logoCard.height() * 0.71f,
                        logoCard.right, logoCard.bottom);
                logo.draw(canvas);
                canvas.restore();
                paint.setTypeface(logoTypeface);
                paint.setTextAlign(Paint.Align.CENTER);
                paint.setTextSize(logoCard.width() * 0.12f);
                paint.setColor(Color.argb((int) (255 * reveal), 255, 232, 179));
                canvas.drawText("MAARIGADI", 0,
                        logoCard.top + logoCard.height() * 0.705f, paint);
            }
            canvas.restore();

            float taglineReveal = ease((elapsed - 2070f) / 470f);
            paint.setTypeface(brandTypeface);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setTextSize(dp(19));
            paint.setColor(Color.argb((int) (255 * taglineReveal), 255, 194, 73));
            canvas.drawText("Captain Partner", centerX,
                    centerY + logoCard.height() / 2 + dp(32) + (1f - taglineReveal) * dp(12), paint);
        }
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent;
            if ("intent".equals(uri.getScheme())) {
                intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                if (intent.resolveActivity(getPackageManager()) == null) {
                    String fallback = intent.getStringExtra("browser_fallback_url");
                    if (fallback == null) throw new Exception("No app can open this link");
                    intent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallback));
                }
            } else {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            }
            startActivity(intent);
        } catch (Exception error) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show();
        }
    }

    private final class DriverBridge {
        @JavascriptInterface public void openDocument(String dataUrl, String mime) {
            String name;
            if ("application/pdf".equals(mime)) name = "driver-document.pdf";
            else if ("image/png".equals(mime)) name = "driver-document.png";
            else if ("image/jpeg".equals(mime)) name = "driver-document.jpg";
            else return;
            String prefix = "data:" + mime + ";base64,";
            if (dataUrl == null || !dataUrl.startsWith(prefix) || dataUrl.length() > 3_000_000) return;
            try {
                byte[] bytes = Base64.decode(dataUrl.substring(prefix.length()), Base64.DEFAULT);
                if (bytes.length > 2 * 1024 * 1024) return;
                File file = new File(getCacheDir(), name);
                try (FileOutputStream output = new FileOutputStream(file)) { output.write(bytes); }
                Uri uri = new Uri.Builder().scheme("content").authority("com.maarigadi.driver.documents").appendPath(name).build();
                mainHandler.post(() -> {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri, mime);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(intent, "View document"));
                    } catch (Exception error) {
                        Toast.makeText(MainActivity.this, "No app can open this document", Toast.LENGTH_SHORT).show();
                    }
                });
            } catch (Exception ignored) { }
        }

        @JavascriptInterface public boolean notificationsEnabled() {
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return manager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 ||
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
        }

        @JavascriptInterface public void requestNotifications() {
            mainHandler.post(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFICATION_REQUEST);
                } else {
                    notificationPermissionChanged();
                }
            });
        }

        @JavascriptInterface public void notifyRide(String title, String body) {
            mainHandler.post(() -> {
                if (!notificationsEnabled()) return;
                Intent intent = new Intent(MainActivity.this, MainActivity.class);
                intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                android.app.PendingIntent pending = android.app.PendingIntent.getActivity(MainActivity.this, 0, intent,
                        android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
                Notification notification = new Notification.Builder(MainActivity.this, ALERT_CHANNEL)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title)
                        .setContentText(body)
                        .setContentIntent(pending)
                        .setAutoCancel(true)
                        .build();
                ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify((int) (System.currentTimeMillis() & 0x7fffffff), notification);
            });
        }
    }

    private void notificationPermissionChanged() {
        if (webView != null) webView.evaluateJavascript("window.dispatchEvent(new Event('driver-notification-permission'))", null);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_PICKER_REQUEST || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        fileCallback = null;
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == LOCATION_REQUEST && locationCallback != null) {
            boolean granted = false;
            for (int result : grantResults) granted |= result == PackageManager.PERMISSION_GRANTED;
            locationCallback.invoke(locationOrigin, granted, false);
            locationCallback = null;
            locationOrigin = null;
        }
        if (requestCode == NOTIFICATION_REQUEST) notificationPermissionChanged();
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
