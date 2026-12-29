package net.seacraft2.meld;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The last copy of the user's data that the app left for the widgets. What belongs to "today" is
 * worked out here, so the widgets are right the next morning even if Meld was not opened.
 */
final class WidgetData {

    private static final String STORE = "meld_widgets";
    private static final String KEY = "data";

    static final class Row {

        final String title;
        final String detail;
        final int color;

        Row(String title, String detail, int color) {
            this.title = title;
            this.detail = detail;
            this.color = color;
        }
    }

    /** With the language of Meld, which can be different from the one of the phone. */
    final Context context;
    final Locale locale;
    final boolean locked;
    final String theme;
    private final JSONObject json;

    private WidgetData(Context base, JSONObject json) {
        this.json = json;
        String language = json.optString("locale");
        if (language.isEmpty()) {
            context = base;
        } else {
            Configuration configuration = new Configuration(base.getResources().getConfiguration());
            configuration.setLocale(Locale.forLanguageTag(language));
            context = base.createConfigurationContext(configuration);
        }
        locale = context.getResources().getConfiguration().getLocales().get(0);
        locked = json.optBoolean("locked");
        theme = json.optString("theme", "dark");
    }

    static void save(Context context, String data) {
        context.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(KEY, data).apply();
    }

    static WidgetData load(Context context) {
        String saved = context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(KEY, "{}");
        try {
            return new WidgetData(context, new JSONObject(saved));
        } catch (JSONException error) {
            return new WidgetData(context, new JSONObject());
        }
    }

    private List<JSONObject> list(String name) {
        List<JSONObject> items = new ArrayList<>();
        JSONArray array = json.optJSONArray(name);
        for (int i = 0; array != null && i < array.length(); i++) {
            JSONObject item = array.optJSONObject(i);
            if (item != null) items.add(item);
        }
        return items;
    }

    private static int color(JSONObject item) {
        try {
            return Color.parseColor(item.optString("color"));
        } catch (IllegalArgumentException error) {
            return Color.GRAY;
        }
    }

    static long startOfDay(int daysFromToday) {
        Calendar day = Calendar.getInstance();
        day.set(Calendar.HOUR_OF_DAY, 0);
        day.set(Calendar.MINUTE, 0);
        day.set(Calendar.SECOND, 0);
        day.set(Calendar.MILLISECOND, 0);
        day.add(Calendar.DAY_OF_MONTH, daysFromToday);
        return day.getTimeInMillis();
    }

    private String time(long when) {
        return DateFormat.getTimeInstance(DateFormat.SHORT, locale).format(new Date(when));
    }

    String format(String skeleton, long when) {
        String pattern = android.text.format.DateFormat.getBestDateTimePattern(locale, skeleton);
        return new SimpleDateFormat(pattern, locale).format(new Date(when));
    }

    /** Pending tasks, the most urgent first: the app already sorted them. */
    List<Row> tasks() {
        List<Row> rows = new ArrayList<>();
        for (JSONObject task : list("tasks")) {
            long due = task.optLong("due");
            String detail = "";
            if (due != 0 && due < startOfDay(0)) detail = context.getString(R.string.widget_overdue);
            else if (due != 0 && due < startOfDay(1))
                detail = task.optBoolean("hasTime") ? time(due) : context.getString(R.string.widget_today);
            else if (due != 0) detail = format("dMMM", due);
            rows.add(new Row(task.optString("title"), detail, color(task)));
        }
        return rows;
    }

    int tasksForToday() {
        int count = 0;
        for (JSONObject task : list("tasks")) {
            long due = task.optLong("due");
            if (due != 0 && due < startOfDay(1)) count++;
        }
        return count;
    }

    /** Events that have not finished yet. */
    List<Row> events() {
        List<Row> rows = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (JSONObject event : list("events")) {
            long start = event.optLong("start");
            boolean allDay = event.optBoolean("allDay");
            if (event.optLong("end") < now && !(allDay && start >= startOfDay(0))) continue;
            boolean today = start < startOfDay(1);
            String day = today ? context.getString(R.string.widget_today) : format("EEEdMMM", start);
            String detail;
            if (allDay) detail = today ? context.getString(R.string.widget_all_day) : day;
            else detail = today ? time(start) : day + " · " + time(start);
            rows.add(new Row(event.optString("title"), detail, color(event)));
        }
        return rows;
    }

    /** Days of the month of `month` that have events. */
    Set<Integer> eventDays(Calendar month) {
        Set<Integer> days = new HashSet<>();
        Calendar day = Calendar.getInstance();
        for (JSONObject event : list("events")) {
            day.setTimeInMillis(event.optLong("start"));
            if (
                day.get(Calendar.MONTH) == month.get(Calendar.MONTH) &&
                day.get(Calendar.YEAR) == month.get(Calendar.YEAR)
            ) days.add(day.get(Calendar.DAY_OF_MONTH));
        }
        return days;
    }

    int eventsToday() {
        int count = 0;
        for (JSONObject event : list("events")) {
            long start = event.optLong("start");
            if (start >= startOfDay(0) && start < startOfDay(1)) count++;
        }
        return count;
    }

    /** Habits with a tick in the detail when they are done today; pending ones first. */
    List<Row> habits() {
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        List<Row> pending = new ArrayList<>();
        List<Row> done = new ArrayList<>();
        for (JSONObject habit : list("habits")) {
            String title = (habit.optString("icon") + "  " + habit.optString("title")).trim();
            boolean isDone = today.equals(habit.optString("lastDay"));
            (isDone ? done : pending).add(new Row(title, isDone ? "✓" : "", color(habit)));
        }
        pending.addAll(done);
        return pending;
    }
}
