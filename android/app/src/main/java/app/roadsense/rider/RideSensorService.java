package app.roadsense.rider;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;

/**
 * Keeps reading the motion sensor and GPS during a ride, also with the screen off or the phone in a pocket.
 * Runs as a foreground service (the "RoadSense is detecting" notification) with a partial wake lock.
 * Readings go to RoadSenseSensorsPlugin in batches of about 250 ms; the hazard detector itself runs in the
 * app's JavaScript (lib/detector/engine.ts), so the website and the Android app detect exactly the same way.
 */
public class RideSensorService extends Service implements SensorEventListener, LocationListener {

    /** Receives the readings (the plugin). Null while the app's screen is gone; readings are then dropped. */
    public interface Sink {
        void onMotion(double[] t, double[] mag, double[] gyro, int count);

        void onLocation(Location location);

        void onStopped();
    }

    public static final String ACTION_STOP = "app.roadsense.rider.STOP_RIDE";
    static final String CHANNEL_ID = "roadsense_ride";
    private static final int NOTIFICATION_ID = 4711;
    /** 20 ms = 50 readings a second, like the tested simulator and most phones' "game" rate. */
    private static final int SAMPLE_PERIOD_US = 20000;
    private static final long FLUSH_MS = 250;
    private static final long WAKE_LOCK_MAX_MS = 6L * 60 * 60 * 1000;
    private static final int BUFFER = 1024;

    static volatile Sink sink;
    static volatile boolean running;

    private SensorManager sensors;
    private LocationManager locations;
    private PowerManager.WakeLock wakeLock;
    private HandlerThread thread;
    private Handler handler;

    // Touched only on the sensor thread.
    private final double[] bufT = new double[BUFFER];
    private final double[] bufMag = new double[BUFFER];
    private final double[] bufGyro = new double[BUFFER];
    private int count = 0;
    private double gyroNow = 0;
    private double bootToEpochMs = 0;

    private final Runnable flush = new Runnable() {
        @Override
        public void run() {
            if (count > 0) {
                Sink s = sink;
                if (s != null) {
                    double[] t = new double[count];
                    double[] m = new double[count];
                    double[] g = new double[count];
                    System.arraycopy(bufT, 0, t, 0, count);
                    System.arraycopy(bufMag, 0, m, 0, count);
                    System.arraycopy(bufGyro, 0, g, 0, count);
                    s.onMotion(t, m, g, count);
                }
                count = 0;
            }
            if (running && handler != null) handler.postDelayed(this, FLUSH_MS);
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        createChannel(this);
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        begin();
        return START_NOT_STICKY;
    }

    private void begin() {
        if (running) return;
        running = true;
        thread = new HandlerThread("roadsense-sensors");
        thread.start();
        handler = new Handler(thread.getLooper());
        // Sensor timestamps count nanoseconds since boot; this turns them into ms since 1970.
        bootToEpochMs = System.currentTimeMillis() - SystemClock.elapsedRealtimeNanos() / 1e6;

        sensors = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensors != null) {
            Sensor acc = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            Sensor gyro = sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
            if (acc != null) sensors.registerListener(this, acc, SAMPLE_PERIOD_US, handler);
            if (gyro != null) sensors.registerListener(this, gyro, SAMPLE_PERIOD_US, handler);
        }

        locations = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (locations != null) {
            try {
                locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, thread.getLooper());
            } catch (SecurityException | IllegalArgumentException e) {
                // No location permission or no GPS: motion still works, positions come from the web view if allowed.
            }
        }

        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (power != null) {
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RoadSense:ride");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(WAKE_LOCK_MAX_MS);
        }
        handler.postDelayed(flush, FLUSH_MS);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        float[] v = event.values;
        if (event.sensor.getType() == Sensor.TYPE_GYROSCOPE) {
            gyroNow = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
            return;
        }
        if (count >= BUFFER) return;
        double mag = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) - 9.81;
        bufT[count] = bootToEpochMs + event.timestamp / 1e6;
        bufMag[count] = mag;
        bufGyro[count] = gyroNow;
        count++;
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    public void onLocationChanged(Location location) {
        Sink s = sink;
        if (s != null) s.onLocation(location);
    }

    // Needed on Android 9 and older, where these are not default methods.
    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}

    @Override
    public void onDestroy() {
        running = false;
        if (sensors != null) sensors.unregisterListener(this);
        if (locations != null) {
            try {
                locations.removeUpdates(this);
            } catch (SecurityException e) {
                // ignore
            }
        }
        if (handler != null) handler.removeCallbacksAndMessages(null);
        if (thread != null) thread.quitSafely();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        Sink s = sink;
        if (s != null) s.onStopped();
        super.onDestroy();
    }

    static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Ride detection", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Shown while RoadSense is detecting road hazards during a ride.");
        channel.setShowBadge(false);
        nm.createNotificationChannel(channel);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openApp = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Intent stop = new Intent(this, RideSensorService.class).setAction(ACTION_STOP);
        PendingIntent stopRide = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_roadsense)
            .setContentTitle("RoadSense is detecting")
            .setContentText("Feeling the road for potholes and speed breakers. Ride safe.")
            .setContentIntent(openApp)
            .addAction(0, "Stop ride", stopRide)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }
}
