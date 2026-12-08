package com.strikebusters.cricket;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#020617"));
        getWindow().setNavigationBarColor(Color.parseColor("#0f172a"));

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(Color.parseColor("#020617"));
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());

                int bottomPad = bars.bottom;
                if (imeVisible) {
                    if (Build.VERSION.SDK_INT < 35) {
                        // Android <= 14 already resizes the window via adjustResize; avoid double-padding.
                        bottomPad = 0;
                    } else {
                        int screenHeight;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            screenHeight = getWindowManager().getCurrentWindowMetrics().getBounds().height();
                        } else {
                            DisplayMetrics dm = new DisplayMetrics();
                            getWindowManager().getDefaultDisplay().getRealMetrics(dm);
                            screenHeight = dm.heightPixels;
                        }
                        boolean alreadyResized = ime.bottom > 0 && view.getHeight() > 0
                                && (screenHeight - view.getHeight()) > (ime.bottom / 2);
                        bottomPad = alreadyResized ? 0 : Math.max(bars.bottom, ime.bottom);
                    }
                }

                view.setPadding(bars.left, bars.top, bars.right, bottomPad);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
