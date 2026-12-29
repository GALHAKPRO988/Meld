package net.seacraft2.meld;

import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;

/** Reads the calendars of the phone for src/lib/phone-calendar.ts. It never writes to them. */
@CapacitorPlugin(
    name = "MeldCalendar",
    permissions = @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR })
)
public class CalendarPlugin extends Plugin {

    @PluginMethod
    public void calendars(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) sendCalendars(call);
        else requestPermissionForAlias("calendar", call, "onPermission");
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) sendCalendars(call);
        else call.reject("Permission denied", "DENIED");
    }

    private void sendCalendars(PluginCall call) {
        String[] columns = {
            Calendars._ID,
            Calendars.CALENDAR_DISPLAY_NAME,
            Calendars.ACCOUNT_NAME,
            Calendars.CALENDAR_COLOR,
            Calendars.VISIBLE
        };
        JSArray calendars = new JSArray();
        try (Cursor cursor = query(Calendars.CONTENT_URI, columns, null, null)) {
            while (cursor.moveToNext()) {
                JSObject calendar = new JSObject();
                calendar.put("id", cursor.getString(0));
                calendar.put("name", cursor.getString(1));
                calendar.put("account", cursor.getString(2));
                calendar.put("color", color(cursor.getInt(3)));
                calendar.put("visible", cursor.getInt(4) == 1);
                calendars.put(calendar);
            }
        } catch (RuntimeException error) {
            call.reject("Could not read the calendars", error);
            return;
        }
        JSObject result = new JSObject();
        result.put("calendars", calendars);
        call.resolve(result);
    }

    /** Events of the calendars in "ids", and each date of the repeating ones between "from" and "to". */
    @PluginMethod
    public void events(PluginCall call) {
        Long from = call.getLong("from");
        Long to = call.getLong("to");
        JSArray ids = call.getArray("ids");
        if (from == null || to == null || ids == null || ids.length() == 0) {
            call.reject("Missing data");
            return;
        }
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Permission denied", "DENIED");
            return;
        }
        JSObject result = new JSObject();
        try {
            List<String> values = new ArrayList<>();
            StringBuilder marks = new StringBuilder();
            for (int i = 0; i < ids.length(); i++) {
                values.add(ids.getString(i));
                marks.append(i == 0 ? "?" : ",?");
            }
            String[] args = values.toArray(new String[0]);
            String inCalendars = Events.CALENDAR_ID + " IN (" + marks + ")";
            result.put("events", readEvents(inCalendars + " AND " + Events.DELETED + " = 0", args));
            result.put("dates", readDates(inCalendars, args, from, to));
        } catch (JSONException | RuntimeException error) {
            call.reject("Could not read the events", error);
            return;
        }
        call.resolve(result);
    }

    private JSArray readEvents(String selection, String[] args) {
        String[] columns = {
            Events._ID,
            Events._SYNC_ID,
            Events.TITLE,
            Events.DESCRIPTION,
            Events.EVENT_LOCATION,
            Events.DTSTART,
            Events.DTEND,
            Events.DURATION,
            Events.ALL_DAY,
            Events.RRULE,
            Events.RDATE,
            Events.EXDATE,
            Events.ORIGINAL_ID,
            Events.DISPLAY_COLOR,
            Events.STATUS
        };
        JSArray events = new JSArray();
        try (Cursor cursor = query(Events.CONTENT_URI, columns, selection, args)) {
            while (cursor.moveToNext()) {
                if (cursor.isNull(5)) continue;
                JSObject event = new JSObject();
                event.put("id", cursor.getString(0));
                event.put("syncId", cursor.getString(1));
                event.put("title", cursor.getString(2));
                event.put("description", cursor.getString(3));
                event.put("location", cursor.getString(4));
                event.put("start", cursor.getLong(5));
                if (!cursor.isNull(6)) event.put("end", cursor.getLong(6));
                event.put("duration", cursor.getString(7));
                event.put("allDay", cursor.getInt(8) == 1);
                event.put("rrule", cursor.getString(9));
                event.put("rdate", cursor.getString(10));
                event.put("exdate", cursor.getString(11));
                event.put("originalId", cursor.getString(12));
                event.put("color", color(cursor.getInt(13)));
                event.put(
                    "canceled",
                    !cursor.isNull(14) && cursor.getInt(14) == Events.STATUS_CANCELED
                );
                events.put(event);
            }
        }
        return events;
    }

    private JSArray readDates(String selection, String[] args, long from, long to) {
        Uri.Builder uri = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(uri, from);
        ContentUris.appendId(uri, to);
        String[] columns = { Instances.EVENT_ID, Instances.BEGIN, Instances.END };
        String repeating = " AND (" + Events.RRULE + " != '' OR " + Events.RDATE + " != '')";
        JSArray dates = new JSArray();
        try (Cursor cursor = query(uri.build(), columns, selection + repeating, args)) {
            while (cursor.moveToNext()) {
                JSObject date = new JSObject();
                date.put("id", cursor.getString(0));
                date.put("start", cursor.getLong(1));
                date.put("end", cursor.getLong(2));
                dates.put(date);
            }
        }
        return dates;
    }

    private Cursor query(Uri uri, String[] columns, String selection, String[] args) {
        Cursor cursor = getContext().getContentResolver().query(uri, columns, selection, args, null);
        if (cursor == null) throw new IllegalStateException("The phone has no calendar");
        return cursor;
    }

    private static String color(int color) {
        return String.format(Locale.ROOT, "#%06x", 0xFFFFFF & color);
    }
}
