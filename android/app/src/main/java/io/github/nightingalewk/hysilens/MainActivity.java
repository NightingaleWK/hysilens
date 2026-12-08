package io.github.nightingalewk.hysilens;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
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
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends ComponentActivity {
    private static final String TAG = "HysilensWebView";
    private static final String HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String ASSETS_PATH = "/assets/";
    private static final String INDEX_PATH = ASSETS_PATH + "index.html";
    private static final String APP_ORIGIN = "https://" + HOST;
    private static final String APP_URL = APP_ORIGIN + INDEX_PATH;
    private static final Uri AUTHOR_URL = Uri.parse("https://nightingalewk.cn/");
    private static final Uri PROJECT_URL = Uri.parse("https://github.com/NightingaleWK/hysilens");
    private static final String HANDLE_BACK =
            "typeof window.hysilensBack === 'function' && window.hysilensBack() === true";
    private static final String STATE_FILE_CHOOSER_OPEN = "studyFileChooserOpen";
    private static final String[] DOCUMENT_MIME_TYPES = {
            "text/html", "application/xhtml+xml", "text/plain", "application/octet-stream"
    };

    private FrameLayout root;
    private WebView webView;
    private WebMessagePort appearancePort;
    private View failureView;
    private boolean darkAppearance;
    private boolean backPending;
    private boolean fileChooserOpen;
    private ValueCallback<Uri[]> fileChooserCallback;
    private final ActivityResultLauncher<Intent> fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), this::onFileChooserResult);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        fileChooserOpen = savedInstanceState != null
                && savedInstanceState.getBoolean(STATE_FILE_CHOOSER_OPEN);
        root = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 29) {
            root.setForceDarkAllowed(false);
        }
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
        applyAppearance(isNight(getResources().getConfiguration()));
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
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setBackgroundColor(getColor(darkAppearance ? R.color.surface_dark : R.color.surface));
            WebSettings settings = webView.getSettings();
            // The application runs scripts from its own APK and blocks unhandled requests.
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            updateTextZoom(getResources().getConfiguration());
            webView.setWebViewClient(new LocalWebViewClient(loader));
            webView.setWebChromeClient(new StudyWebChromeClient());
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

    private static boolean acceptsHtml(String[] acceptTypes) {
        for (String type : acceptTypes) {
            if (type != null) {
                switch (type.trim().toLowerCase(Locale.ROOT)) {
                    case ".html":
                    case ".htm":
                    case "text/html":
                    case "application/xhtml+xml":
                        return true;
                    default:
                        break;
                }
            }
        }
        return false;
    }

    private final class StudyWebChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(
                WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            String currentUrl = view.getUrl();
            Uri page = currentUrl == null ? Uri.EMPTY : Uri.parse(currentUrl);
            if (fileChooserOpen || view != webView || failureView != null || isFinishing()
                    || !isPackagedResource(page) || !INDEX_PATH.equals(page.getPath())
                    || params.getMode() != FileChooserParams.MODE_OPEN || params.isCaptureEnabled()
                    || !acceptsHtml(params.getAcceptTypes())) {
                callback.onReceiveValue(null);
                return true;
            }

            // Providers may report an HTML file as plain text or generic binary.
            // The study page verifies the selected file name and parses only its data.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, DOCUMENT_MIME_TYPES)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            fileChooserCallback = callback;
            fileChooserOpen = true;
            try {
                fileChooserLauncher.launch(intent);
            } catch (ActivityNotFoundException | SecurityException error) {
                fileChooserOpen = false;
                completeFileChooser(null);
                Log.w(TAG, "Unable to launch the system document picker", error);
                Toast.makeText(MainActivity.this, R.string.file_picker_unavailable,
                        Toast.LENGTH_LONG).show();
            }
            return true;
        }
    }

    private void onFileChooserResult(ActivityResult result) {
        fileChooserOpen = false;
        Uri document = result.getResultCode() == RESULT_OK
                ? selectedDocument(result.getData()) : null;
        completeFileChooser(document);
    }

    private static Uri selectedDocument(Intent data) {
        if (data == null) {
            return null;
        }
        Uri document = data.getData();
        ClipData clip = data.getClipData();
        if (clip != null) {
            if (clip.getItemCount() != 1) {
                return null;
            }
            if (document == null) {
                document = clip.getItemAt(0).getUri();
            }
        }
        return document != null && "content".equals(document.getScheme()) ? document : null;
    }

    private void completeFileChooser(Uri document) {
        ValueCallback<Uri[]> callback = fileChooserCallback;
        fileChooserCallback = null;
        if (callback != null) {
            callback.onReceiveValue(document == null ? null : new Uri[]{document});
        }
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
            if (view == webView && failureView == null && APP_URL.equals(view.getUrl())
                    && request.isForMainFrame() && request.hasGesture()
                    && "GET".equals(request.getMethod())
                    && (AUTHOR_URL.equals(url) || PROJECT_URL.equals(url))) {
                openExternalLink(url);
                return true;
            }
            return !request.isForMainFrame()
                    || !isPackagedResource(url)
                    || !INDEX_PATH.equals(url.getPath());
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            if (view == webView) {
                closeAppearanceChannel();
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (view == webView && failureView == null && APP_URL.equals(url)) {
                connectAppearance(view);
            }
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

    private void openExternalLink(Uri url) {
        Intent intent = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException error) {
            Log.w(TAG, "Unable to open the external link", error);
            Toast.makeText(this, R.string.open_website_failed, Toast.LENGTH_SHORT).show();
        }
    }

    private static boolean isNight(Configuration configuration) {
        return (configuration.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @SuppressWarnings("deprecation")
    private void applyAppearance(boolean dark) {
        darkAppearance = dark;
        int surfaceColor = getColor(dark ? R.color.surface_dark : R.color.surface);
        root.setBackgroundColor(surfaceColor);
        if (webView != null) {
            webView.setBackgroundColor(surfaceColor);
        }
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(surfaceColor);
            getWindow().setNavigationBarColor(surfaceColor);
        }
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), root);
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
    }

    private void connectAppearance(WebView view) {
        closeAppearanceChannel();
        WebMessagePort[] ports = view.createWebMessageChannel();
        appearancePort = ports[0];
        appearancePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort port, WebMessage message) {
                if (view != webView || port != appearancePort || failureView != null) {
                    return;
                }
                String mode = message.getData();
                if ("dark".equals(mode) || "light".equals(mode)) {
                    applyAppearance("dark".equals(mode));
                }
            }
        });
        view.postWebMessage(new WebMessage("hysilens-appearance", new WebMessagePort[]{ports[1]}),
                Uri.parse(APP_ORIGIN));
        sendSystemAppearance(getResources().getConfiguration());
    }

    private void sendSystemAppearance(Configuration configuration) {
        if (appearancePort == null) {
            applyAppearance(isNight(configuration));
        } else {
            appearancePort.postMessage(new WebMessage(isNight(configuration) ? "dark" : "light"));
        }
    }

    private void closeAppearanceChannel() {
        if (appearancePort != null) {
            appearancePort.close();
            appearancePort = null;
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
        if (darkAppearance) {
            title.setTextColor(getColor(R.color.foreground_dark));
        }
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
        sendSystemAppearance(configuration);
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

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        outState.putBoolean(STATE_FILE_CHOOSER_OPEN, fileChooserOpen);
        super.onSaveInstanceState(outState);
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
        closeAppearanceChannel();
        if (webView != null) {
            WebView discarded = webView;
            webView = null;
            completeFileChooser(null);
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
