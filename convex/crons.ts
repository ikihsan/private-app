import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Run daily at 8:00 AM UTC
crons.daily(
  "send-learning-reminders",
  { hourUTC: 8, minuteUTC: 0 },
  internal.cronHandlers.sendLearningReminders
);

// Run daily at 9:00 AM UTC
crons.daily(
  "send-signing-reminders",
  { hourUTC: 9, minuteUTC: 0 },
  internal.cronHandlers.sendSigningReminders
);

// Run hourly to process email queue
crons.hourly(
  "process-email-queue",
  { minuteUTC: 0 },
  internal.cronHandlers.processEmailQueue
);

// Clean up expired guest sessions daily
crons.daily(
  "cleanup-guest-sessions",
  { hourUTC: 3, minuteUTC: 0 },
  internal.cronHandlers.cleanupGuestSessions
);

export default crons;
