import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function scheduleBillReminder(params: {
  billName: string;
  amountFormatted: string;
  dueDateIso: string;
  reminderDaysBefore: number;
}): Promise<{ scheduled: boolean; reason?: string }> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    let finalStatus = perms.status;
    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== "granted") {
      return {
        scheduled: false,
        reason: "Notification permission was denied.",
      };
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("bill-reminders", {
        name: "Bill Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const [y, m, d] = params.dueDateIso.split("-").map(Number);
    const triggerDate = new Date(
      y,
      (m || 1) - 1,
      (d || 1) - Math.max(0, params.reminderDaysBefore),
      9,
      0,
      0
    );

    const now = new Date();
    const effectiveTrigger =
      triggerDate.getTime() > now.getTime()
        ? triggerDate
        : new Date(now.getTime() + 10_000);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Upcoming bill: ${params.billName}`,
        body: `Amount ${params.amountFormatted} due on ${params.dueDateIso}.`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: effectiveTrigger,
      },
    });

    return { scheduled: true };
  } catch {
    return {
      scheduled: false,
      reason: "Reminders are unavailable in this runtime environment.",
    };
  }
}
