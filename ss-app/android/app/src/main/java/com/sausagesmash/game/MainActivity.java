package com.sausagesmash.game;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // アプリの中だけで使う部品をゲームの画面につなぐ（iPhone 版の CapacitorView.swift と同じ名前）
        registerPlugin(SSEnvPlugin.class);
        registerPlugin(SSKeyPlugin.class);
        registerPlugin(SSAuthPlugin.class);
        registerPlugin(SSIAPPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        hideBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    // 全画面（上の時計の帯と下のボタンの帯を隠す。端からなぞると一時的に出る）
    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
