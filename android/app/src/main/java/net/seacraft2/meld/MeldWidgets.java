package net.seacraft2.meld;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.List;
import java.util.Set;

/**
 * The home screen widgets. Each one can be resized and has a layout for small sizes and another for
 * large ones. They only read what WidgetData has: no network and no other apps.
 */
public final class MeldWidgets {

    private static final int HEADER_DP = 56;
    private static final int ROW_DP = 32;

    private MeldWidgets() {}

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        // Some devices do not have widgets at all.
        if (manager == null) return;
        Widget[] widgets = { new Tasks(), new Agenda(), new Month(), new Habits(), new Quick() };
        for (Widget widget : widgets) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, widget.getClass()));
            if (ids.length > 0) widget.onUpdate(context, manager, ids);
        }
    }

    static final class Colors {

        final int background;
        final int text;
        final int muted;
        final int accent;

        private Colors(int background, int text, int muted, int accent) {
            this.background = background;
            this.text = text;
            this.muted = muted;
            this.accent = accent;
        }

        static Colors of(String theme) {
            switch (theme) {
                case "light":
                    return new Colors(R.drawable.widget_bg_light, 0xFF242624, 0xFF6B706C, 0xFFD9623A);
                case "graphite":
                    return new Colors(R.drawable.widget_bg_graphite, 0xFFE9ECF0, 0xFF9BA3AE, 0xFFB4C2D6);
                case "aqua":
                    return new Colors(R.drawable.widget_bg_aqua, 0xFFE9F7F8, 0xFF8FB3B9, 0xFF55D3DA);
                case "phoenix":
                    return new Colors(R.drawable.widget_bg_phoenix, 0xFFFBF1E9, 0xFFC49A8A, 0xFFFF8330);
                default:
                    return new Colors(R.drawable.widget_bg_dark, 0xFFF2F2F2, 0xFF9A9F9B, 0xFFEE8A5E);
            }
        }
    }

    abstract static class Widget extends AppWidgetProvider {

        abstract RemoteViews render(WidgetData data, Colors colors, int width, int height);

        @Override
        public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            WidgetData data = WidgetData.load(context);
            for (int id : ids) draw(data, manager, id);
        }

        @Override
        public void onAppWidgetOptionsChanged(
            Context context,
            AppWidgetManager manager,
            int id,
            Bundle options
        ) {
            draw(WidgetData.load(context), manager, id);
        }

        private void draw(WidgetData data, AppWidgetManager manager, int id) {
            Bundle options = manager.getAppWidgetOptions(id);
            // In portrait a widget is as narrow and as tall as it gets; in landscape, the opposite.
            RemoteViews portrait = renderSize(
                data,
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250),
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110)
            );
            RemoteViews landscape = renderSize(
                data,
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 250),
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
            );
            manager.updateAppWidget(id, new RemoteViews(landscape, portrait));
        }

        private RemoteViews renderSize(WidgetData data, int width, int height) {
            Colors colors = Colors.of(data.theme);
            RemoteViews views = data.locked && !(this instanceof Quick)
                ? small(data, colors, "/", "", "Meld", data.context.getString(R.string.widget_locked))
                : render(data, colors, width, height);
            views.setInt(R.id.widget_root, "setBackgroundResource", colors.background);
            return views;
        }
    }

    private static PendingIntent open(Context context, String target) {
        Intent intent = new Intent(context, MainActivity.class)
            // The action makes each target a different intent; otherwise Android would share one.
            .setAction("net.seacraft2.meld.OPEN:" + target)
            .putExtra(WidgetsPlugin.EXTRA_TARGET, target)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static boolean isSmall(int width, int height) {
        return height < HEADER_DP + ROW_DP || (width < 180 && height < 200);
    }

    private static RemoteViews small(
        WidgetData data,
        Colors colors,
        String target,
        String title,
        String value,
        String detail
    ) {
        RemoteViews views = new RemoteViews(data.context.getPackageName(), R.layout.widget_small);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextColor(R.id.widget_title, colors.accent);
        views.setViewVisibility(R.id.widget_title, title.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.small_value, value);
        views.setTextColor(R.id.small_value, colors.text);
        views.setTextViewText(R.id.small_detail, detail);
        views.setTextColor(R.id.small_detail, colors.muted);
        views.setOnClickPendingIntent(R.id.widget_root, open(data.context, target));
        return views;
    }

    private static RemoteViews card(
        WidgetData data,
        Colors colors,
        String target,
        String addTarget,
        String title
    ) {
        RemoteViews views = new RemoteViews(data.context.getPackageName(), R.layout.widget_card);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextColor(R.id.widget_title, colors.text);
        views.setInt(R.id.widget_add, "setColorFilter", colors.accent);
        views.setContentDescription(R.id.widget_add, data.context.getString(R.string.widget_add));
        views.setOnClickPendingIntent(R.id.widget_add, open(data.context, addTarget));
        views.setOnClickPendingIntent(R.id.widget_root, open(data.context, target));
        views.removeAllViews(R.id.widget_rows);
        return views;
    }

    private static RemoteViews listCard(
        WidgetData data,
        Colors colors,
        String target,
        String addTarget,
        String title,
        List<WidgetData.Row> rows,
        int empty,
        int height
    ) {
        RemoteViews views = card(data, colors, target, addTarget, title);
        int fitting = Math.max(1, (height - HEADER_DP) / ROW_DP);
        for (WidgetData.Row row : rows.subList(0, Math.min(fitting, rows.size()))) {
            RemoteViews line = new RemoteViews(data.context.getPackageName(), R.layout.widget_row);
            line.setInt(R.id.row_dot, "setColorFilter", row.color);
            line.setTextViewText(R.id.row_title, row.title);
            line.setTextColor(R.id.row_title, colors.text);
            line.setTextViewText(R.id.row_detail, row.detail);
            line.setTextColor(R.id.row_detail, colors.muted);
            views.addView(R.id.widget_rows, line);
        }
        if (rows.isEmpty()) {
            views.setViewVisibility(R.id.widget_rows, View.GONE);
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            views.setTextViewText(R.id.widget_empty, data.context.getString(empty));
            views.setTextColor(R.id.widget_empty, colors.muted);
            views.setOnClickPendingIntent(R.id.widget_empty, open(data.context, addTarget));
        }
        return views;
    }

    public static final class Tasks extends Widget {

        @Override
        RemoteViews render(WidgetData data, Colors colors, int width, int height) {
            Context context = data.context;
            String title = context.getString(R.string.widget_tasks);
            List<WidgetData.Row> rows = data.tasks();
            int today = data.tasksForToday();
            if (isSmall(width, height)) return small(
                data,
                colors,
                "/tareas",
                title,
                String.valueOf(today),
                context.getString(R.string.widget_for_today) +
                (rows.isEmpty() ? "" : " · " + rows.get(0).title)
            );
            return listCard(
                data,
                colors,
                "/tareas",
                "new-task",
                today == 0 ? title : title + " · " + today + " " + context.getString(R.string.widget_for_today),
                rows,
                R.string.widget_no_tasks,
                height
            );
        }
    }

    public static final class Agenda extends Widget {

        @Override
        RemoteViews render(WidgetData data, Colors colors, int width, int height) {
            Context context = data.context;
            String title = context.getString(R.string.widget_agenda);
            List<WidgetData.Row> rows = data.events();
            if (isSmall(width, height)) return rows.isEmpty()
                ? small(data, colors, "/calendario", title, "—", context.getString(R.string.widget_no_events))
                : small(data, colors, "/calendario", title, rows.get(0).title, rows.get(0).detail);
            return listCard(
                data,
                colors,
                "/calendario",
                "/calendario",
                title,
                rows,
                R.string.widget_no_events,
                height
            );
        }
    }

    public static final class Habits extends Widget {

        @Override
        RemoteViews render(WidgetData data, Colors colors, int width, int height) {
            Context context = data.context;
            String title = context.getString(R.string.widget_habits);
            List<WidgetData.Row> rows = data.habits();
            int done = 0;
            for (WidgetData.Row row : rows) if (!row.detail.isEmpty()) done++;
            String progress = done + "/" + rows.size();
            if (isSmall(width, height)) return small(
                data,
                colors,
                "/habitos",
                title,
                rows.isEmpty() ? "🌱" : progress,
                rows.isEmpty()
                    ? context.getString(R.string.widget_no_habits)
                    : done == rows.size() ? context.getString(R.string.widget_today) + " ✓" : rows.get(0).title
            );
            return listCard(
                data,
                colors,
                "/habitos",
                "/habitos",
                rows.isEmpty() ? title : title + " · " + progress,
                rows,
                R.string.widget_no_habits,
                height
            );
        }
    }

    public static final class Month extends Widget {

        private static final int[] DAYS = {
            R.id.day_0,
            R.id.day_1,
            R.id.day_2,
            R.id.day_3,
            R.id.day_4,
            R.id.day_5,
            R.id.day_6,
        };

        @Override
        RemoteViews render(WidgetData data, Colors colors, int width, int height) {
            long now = System.currentTimeMillis();
            Calendar today = Calendar.getInstance();
            if (width < 180 || height < 200) return small(
                data,
                colors,
                "/calendario",
                data.format("EEEE", now),
                data.format("dMMM", now),
                data.eventsToday() + " " + data.context.getString(R.string.widget_events_today)
            );
            String title = data.format("MMMMyyyy", now);
            RemoteViews views = card(
                data,
                colors,
                "/calendario",
                "/calendario",
                title.substring(0, 1).toUpperCase(data.locale) + title.substring(1)
            );
            Calendar day = Calendar.getInstance();
            day.set(Calendar.DAY_OF_MONTH, 1);
            Set<Integer> withEvents = data.eventDays(day);
            // Weeks start on Monday, like in the calendar of the app.
            int before = (day.get(Calendar.DAY_OF_WEEK) + 5) % 7;
            int length = day.getActualMaximum(Calendar.DAY_OF_MONTH);

            RemoteViews names = week(data);
            Calendar weekday = Calendar.getInstance();
            weekday.set(Calendar.DAY_OF_WEEK, Calendar.MONDAY);
            for (int id : DAYS) {
                names.setTextViewText(id, data.format("EEEEE", weekday.getTimeInMillis()));
                names.setTextColor(id, colors.muted);
                weekday.add(Calendar.DAY_OF_MONTH, 1);
            }
            views.addView(R.id.widget_rows, names);

            for (int first = 1 - before; first <= length; first += 7) {
                RemoteViews week = week(data);
                for (int i = 0; i < 7; i++) {
                    int number = first + i;
                    boolean inMonth = number >= 1 && number <= length;
                    boolean isToday = number == today.get(Calendar.DAY_OF_MONTH);
                    String mark = withEvents.contains(number) ? "•" : "";
                    String text = isToday ? "[" + number + "]" : number + mark;
                    week.setTextViewText(DAYS[i], inMonth ? text : "");
                    week.setTextColor(
                        DAYS[i],
                        isToday || !mark.isEmpty() ? colors.accent : colors.text
                    );
                }
                views.addView(R.id.widget_rows, week);
            }
            return views;
        }

        private static RemoteViews week(WidgetData data) {
            return new RemoteViews(data.context.getPackageName(), R.layout.widget_week);
        }
    }

    public static final class Quick extends Widget {

        private static final int[][] ACTIONS = {
            { R.id.quick_task, R.id.quick_task_icon, R.id.quick_task_label, R.string.widget_quick_task },
            { R.id.quick_page, R.id.quick_page_icon, R.id.quick_page_label, R.string.widget_quick_page },
            { R.id.quick_board, R.id.quick_board_icon, R.id.quick_board_label, R.string.widget_quick_board },
            { R.id.quick_chat, R.id.quick_chat_icon, R.id.quick_chat_label, R.string.widget_quick_chat },
        };
        private static final String[] TARGETS = { "new-task", "new-page", "new-board", "/chat" };

        @Override
        RemoteViews render(WidgetData data, Colors colors, int width, int height) {
            boolean oneRow = height < 120 || width >= height * 2;
            RemoteViews views = new RemoteViews(
                data.context.getPackageName(),
                oneRow ? R.layout.widget_quick_row : R.layout.widget_quick_grid
            );
            // Four buttons in two columns of the phone: there is only room for the icons.
            boolean labels = !oneRow || width >= 220;
            for (int i = 0; i < ACTIONS.length; i++) {
                int[] action = ACTIONS[i];
                String label = data.context.getString(action[3]);
                views.setInt(action[1], "setColorFilter", colors.accent);
                views.setTextViewText(action[2], label);
                views.setTextColor(action[2], colors.text);
                views.setViewVisibility(action[2], labels ? View.VISIBLE : View.GONE);
                views.setContentDescription(action[0], label);
                views.setOnClickPendingIntent(action[0], open(data.context, TARGETS[i]));
            }
            return views;
        }
    }
}
