package io.github.nightingalewk.hysilens;

import android.annotation.SuppressLint;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.util.Collections;

public final class MainActivity extends ComponentActivity {
    private static final String TAG = "HysilensWebView";
    private static final String HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String ASSETS_PATH = "/assets/";
    private static final String INDEX_PATH = ASSETS_PATH + "index.html";
    private static final String APP_URL = "https://" + HOST + INDEX_PATH;
    private static final String HANDLE_BACK =
            "typeof window.hysilensBack === 'function' && window.hysilensBack() === true";

    private FrameLayout root;
    private WebView webView;
    private View failureView;
    private boolean backPending;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.surface));
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets protectedEdges = windowInsets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                view.setPadding(protectedEdges.left, protectedEdges.top,
                        protectedEdges.right, protectedEdges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        WindowCompat.getInsetsController(getWindow(), root).setAppearanceLightNavigationBars(true);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBack();
            }
        });
        openStudyPage();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openStudyPage() {
        disposeWebView();
        root.removeAllViews();
        failureView = null;
        try {
            WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                    .addPathHandler(ASSETS_PATH, new WebViewAssetLoader.AssetsPathHandler(this))
                    .build();
            webView = new WebView(this);
            WebSettings settings = webView.getSettings();
            // The application runs scripts from its own APK and blocks unhandled requests.
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            updateTextZoom(getResources().getConfiguration());
            webView.setWebViewClient(new LocalWebViewClient(loader));
            root.addView(webView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            webView.loadUrl(APP_URL);
        } catch (RuntimeException error) {
            disposeWebView();
            Log.e(TAG, "Unable to initialize the study WebView", error);
            int message = R.string.load_failure;
            try {
                if (WebView.getCurrentWebViewPackage() == null) {
                    message = R.string.webview_unavailable;
                }
            } catch (RuntimeException providerError) {
                Log.w(TAG, "Unable to check the current WebView provider", providerError);
            }
            showLoadFailure(message);
        }
    }

    private static boolean isPackagedResource(Uri url) {
        String path = url.getPath();
        return "https".equals(url.getScheme())
                && HOST.equals(url.getEncodedAuthority())
                && path != null && path.startsWith(ASSETS_PATH);
    }

    private static WebResourceResponse emptyResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private final class LocalWebViewClient extends WebViewClient {
        private final WebViewAssetLoader loader;

        private LocalWebViewClient(WebViewAssetLoader loader) {
            this.loader = loader;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!isPackagedResource(url) || !"GET".equals(request.getMethod())) {
                return emptyResponse(403, "Forbidden");
            }
            WebResourceResponse response = loader.shouldInterceptRequest(url);
            return response == null ? emptyResponse(404, "Not Found") : response;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            return !request.isForMainFrame()
                    || !isPackagedResource(url)
                    || !INDEX_PATH.equals(url.getPath());
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (view == webView && request.isForMainFrame()) {
                Log.w(TAG, "Study page load failed with WebView code " + error.getErrorCode()
                        + " " + error.getDescription());
                showLoadFailure(R.string.load_failure);
            }
        }

        @Override
        public void onReceivedHttpError(
                WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (view == webView && request.isForMainFrame()) {
                Log.w(TAG, "Study page load failed with HTTP status "
                        + errorResponse.getStatusCode());
                showLoadFailure(R.string.load_failure);
            }
        }
    }

    private void showLoadFailure(int message) {
        if (failureView != null || isFinishing()) {
            return;
        }
        if (webView != null) {
            webView.setVisibility(View.GONE);
        }
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        int inset = Math.round(24 * getResources().getDisplayMetrics().density);
        panel.setPadding(inset, inset, inset, inset);

        TextView title = new TextView(this);
        title.setText(message);
        title.setTextSize(19);
        title.setGravity(Gravity.CENTER);
        panel.addView(title);

        Button retry = new Button(this);
        retry.setText(R.string.retry_load);
        retry.setOnClickListener(view -> openStudyPage());
        panel.addView(retry);

        failureView = panel;
        root.addView(panel, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        updateTextZoom(configuration);
    }

    private void updateTextZoom(Configuration configuration) {
        if (webView != null) {
            webView.getSettings().setTextZoom(Math.round(configuration.fontScale * 100));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    private void handleBack() {
        if (backPending || isFinishing()) {
            return;
        }
        WebView currentView = webView;
        if (currentView == null || failureView != null) {
            finish();
            return;
        }
        backPending = true;
        currentView.evaluateJavascript(HANDLE_BACK, handled -> {
            backPending = false;
            if (currentView == webView && !isFinishing() && !"true".equals(handled)) {
                finish();
            }
        });
    }

    private void disposeWebView() {
        if (webView != null) {
            WebView discarded = webView;
            webView = null;
            root.removeView(discarded);
            discarded.destroy();
        }
        backPending = false;
    }

    @Override
    protected void onDestroy() {
        disposeWebView();
        super.onDestroy();
    }
}
