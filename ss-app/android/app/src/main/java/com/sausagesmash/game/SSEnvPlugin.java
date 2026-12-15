package com.sausagesmash.game;

import android.content.pm.ApplicationInfo;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// どこから入れたアプリかをゲームに教える。ゲーム（game.html）から SSEnv として呼ぶ。
// Google Play から入れた、試験用でないアプリだけ tf=false（本物の広告）。それ以外（ファイルから入れた・開発用）は tf=true（テスト用の広告）。
// 注意：Google Play のテスト（内部テスト・クローズドテスト）で入れたアプリも Play から入るので tf=false になる。
@CapacitorPlugin(name = "SSEnv")
public class SSEnvPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject();
        boolean debug = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        String from = null;
        try {
            String pkg = getContext().getPackageName();
            if (Build.VERSION.SDK_INT >= 30) from = getContext().getPackageManager().getInstallSourceInfo(pkg).getInstallingPackageName();
            else from = getContext().getPackageManager().getInstallerPackageName(pkg);
        } catch (Exception e) {}
        r.put("tf", debug || !"com.android.vending".equals(from));
        r.put("os", "android");
        call.resolve(r);
    }
}
