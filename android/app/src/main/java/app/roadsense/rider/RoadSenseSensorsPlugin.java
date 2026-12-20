package app.roadsense.rider;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.location.Location;
import android.net.Uri;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Locale;
import org.json.JSONException;

/**
 * JavaScript side: lib/sensors/native-source.ts.
 * Methods: start, stop, status, speak, openBatterySettings.
 * Events: "motion" {t[], mag[], gyro[]}, "location" {t, lat, lon, accuracyM, speedKmh, heading}, "stopped".
 */
@CapacitorPlugin(
    name = "RoadSenseSensors",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
    }
)
public class RoadSenseSensorsPlugin extends Plugin implements RideSensorService.Sink {

    private TextToSpeech tts;
    private boolean ttsReady = false;

    @Override
    public void load() {
        RideSensorService.sink = this;
        tts = new TextToSpeech(getContext(), status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (ttsReady) {
                int r = tts.setLanguage(new Locale("en", "IN"));
                if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.ENGLISH);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (RideSensorService.sink == this) RideSensorService.sink = null;
        if (tts != null) tts.shutdown();
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAliases(new String[] { "location", "notifications" }, call, "afterPermissions");
            return;
        }
        startRide(call);
    }

    @PermissionCallback
    private void afterPermissions(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Location permission was not given", "LOCATION_DENIED");
            return;
        }
        startRide(call);
    }

    private void startRide(PluginCall call) {
        RideSensorService.sink = this;
        try {
            ContextCompat.startForegroundService(getContext(), new Intent(getContext(), RideSensorService.class));
        } catch (RuntimeException e) {
            call.reject("Could not start ride detection: " + e.getMessage(), "START_FAILED");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("running", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), RideSensorService.class));
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("running", RideSensorService.running);
        call.resolve(ret);
    }

    /** Spoken hazard warning (the web view has no speech of its own on Android). lang: e.g. "ta-IN", "hi-IN", "en-IN". */
    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String lang = call.getString("lang", "en-IN");
        JSObject ret = new JSObject();
        if (!ttsReady || text == null || text.isEmpty()) {
            ret.put("spoken", false);
            call.resolve(ret);
            return;
        }
        int r = tts.setLanguage(Locale.forLanguageTag(lang));
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            // No voice for that language on this phone: say nothing rather than read it with a wrong voice.
            ret.put("spoken", false);
            ret.put("reason", "language");
            call.resolve(ret);
            return;
        }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "roadsense");
        ret.put("spoken", true);
        call.resolve(ret);
    }

    /** Whether this phone has a voice for the language (Tamil and Hindi voices are optional downloads). */
    @PluginMethod
    public void languageAvailable(PluginCall call) {
        String lang = call.getString("lang", "en-IN");
        JSObject ret = new JSObject();
        boolean ok = ttsReady && tts.isLanguageAvailable(Locale.forLanguageTag(lang)) >= TextToSpeech.LANG_AVAILABLE;
        ret.put("available", ok);
        ret.put("ready", ttsReady);
        call.resolve(ret);
    }

    /** Opens the battery setting so the phone does not stop RoadSense during a ride. */
    /** Keep the screen on (phone on a handlebar mount, or navigating) or let it sleep (phone in a pocket). */
    @PluginMethod
    public void keepScreenOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (ActivityNotFoundException e) {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }

    // ---- RideSensorService.Sink (called on the sensor thread) ----

    @Override
    public void onMotion(double[] t, double[] mag, double[] gyro, int count) {
        JSArray ts = new JSArray();
        JSArray ms = new JSArray();
        JSArray gs = new JSArray();
        try {
            for (int i = 0; i < count; i++) {
                ts.put(Math.round(t[i] * 10) / 10.0);
                ms.put(Math.round(mag[i] * 1000) / 1000.0);
                gs.put(Math.round(gyro[i] * 1000) / 1000.0);
            }
        } catch (JSONException e) {
            return;
        }
        JSObject data = new JSObject();
        data.put("t", ts);
        data.put("mag", ms);
        data.put("gyro", gs);
        notifyListeners("motion", data);
    }

    @Override
    public void onLocation(Location l) {
        JSObject data = new JSObject();
        data.put("t", l.getTime());
        data.put("lat", l.getLatitude());
        data.put("lon", l.getLongitude());
        data.put("accuracyM", l.hasAccuracy() ? l.getAccuracy() : 99.0);
        data.put("speedKmh", l.hasSpeed() ? l.getSpeed() * 3.6 : -1.0);
        if (l.hasBearing()) data.put("heading", l.getBearing());
        notifyListeners("location", data);
    }

    @Override
    public void onStopped() {
        notifyListeners("stopped", new JSObject());
    }
}
