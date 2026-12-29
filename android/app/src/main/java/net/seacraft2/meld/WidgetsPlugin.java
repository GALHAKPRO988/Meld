package net.seacraft2.meld;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge with src/lib/widgets.ts: receives what the widgets show and reports what was tapped. */
@CapacitorPlugin(name = "MeldWidgets")
public class WidgetsPlugin extends Plugin {

    static final String EXTRA_TARGET = "meld_target";

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("Missing data");
            return;
        }
        WidgetData.save(getContext(), data);
        MeldWidgets.refreshAll(getContext());
        call.resolve();
    }

    /** Also runs when a widget starts the app; the event waits until the interface listens. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String target = intent.getStringExtra(EXTRA_TARGET);
        boolean fromRecents = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (target == null || fromRecents) return;
        intent.removeExtra(EXTRA_TARGET);
        JSObject event = new JSObject();
        event.put("target", target);
        notifyListeners("open", event, true);
    }
}
