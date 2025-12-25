import { internalMutation, internalAction } from "./_generated/server";

// Send learning reminders
export const sendLearningReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const threeDaysFromNow = now + 3 * 24 * 60 * 60 * 1000;

    // Get learning items with upcoming deadlines
    const items = await ctx.db
      .query("learningItems")
      .filter((q: any) =>
        q.and(
          q.gte(q.field("targetDate"), now),
          q.lte(q.field("targetDate"), threeDaysFromNow),
          q.lt(q.field("progressPercent"), 100),
          q.neq(q.field("reminderSent"), true)
        )
      )
      .collect();

    for (const item of items) {
      const user = await ctx.db.get(item.userId);
      if (!user || !user.emailNotifications) continue;

      const daysLeft = Math.ceil((item.targetDate! - now) / (24 * 60 * 60 * 1000));

      // Queue email
      await ctx.db.insert("emailQueue", {
        to: user.email,
        subject: `Reminder: "${item.title}" is due in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`,
        body: `
          Hi ${user.name},

          This is a reminder that your learning item "${item.title}" is due in ${daysLeft} day${daysLeft > 1 ? 's' : ''}.

          Current progress: ${item.progressPercent}%

          Log in to continue learning: https://app.ikihsan.me/learning/${item._id}

          Best regards,
          Your Learning Workspace
        `,
        status: "pending",
        attempts: 0,
        scheduledFor: now,
        createdAt: now,
      });

      // Mark reminder as sent
      await ctx.db.patch(item._id, { reminderSent: true });
    }

    return { processed: items.length };
  },
});

// Send signing deadline reminders
export const sendSigningReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const threeDaysFromNow = now + 3 * 24 * 60 * 60 * 1000;

    // Get calendar events for e-sign with upcoming deadlines
    const events = await ctx.db
      .query("calendarEvents")
      .filter((q: any) =>
        q.and(
          q.eq(q.field("eventType"), "esign"),
          q.gte(q.field("startDate"), now),
          q.lte(q.field("startDate"), threeDaysFromNow),
          q.neq(q.field("reminderSentAt"), undefined)
        )
      )
      .collect();

    for (const event of events) {
      if (!event.documentId) continue;

      const document = await ctx.db.get(event.documentId);
      if (!document || document.status === "finalized") continue;

      const user = await ctx.db.get(event.userId);
      if (!user || !user.emailNotifications) continue;

      const daysLeft = Math.ceil((event.startDate - now) / (24 * 60 * 60 * 1000));

      await ctx.db.insert("emailQueue", {
        to: user.email,
        subject: `Reminder: Document "${document.title}" needs signature in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`,
        body: `
          Hi ${user.name},

          This is a reminder that the document "${document.title}" needs your signature in ${daysLeft} day${daysLeft > 1 ? 's' : ''}.

          Sign it now: https://app.ikihsan.me/documents/${document._id}/sign

          Best regards,
          Your Document Workspace
        `,
        status: "pending",
        attempts: 0,
        scheduledFor: now,
        createdAt: now,
      });

      await ctx.db.patch(event._id, { reminderSentAt: now });
    }

    return { processed: events.length };
  },
});

// Process email queue
export const processEmailQueue = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // Get pending emails
    const pendingEmails = await ctx.db
      .query("emailQueue")
      .withIndex("by_status", (q: any) => q.eq("status", "pending"))
      .filter((q: any) => q.lte(q.field("scheduledFor"), now))
      .take(50);

    // In production, you would call SendGrid API here
    // For now, mark as sent
    for (const email of pendingEmails) {
      await ctx.db.patch(email._id, {
        status: "sent",
        sentAt: now,
      });
    }

    return { processed: pendingEmails.length };
  },
});

// Cleanup expired guest sessions
export const cleanupGuestSessions = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // Get expired sessions
    const expiredSessions = await ctx.db
      .query("sessions")
      .filter((q: any) =>
        q.and(
          q.eq(q.field("isGuest"), true),
          q.lt(q.field("expiresAt"), now)
        )
      )
      .collect();

    for (const session of expiredSessions) {
      // Delete guest user data
      const user = await ctx.db.get(session.userId);
      if (user && user.role === "guest") {
        // Delete guest's documents
        const docs = await ctx.db
          .query("documents")
          .withIndex("by_ownerId", (q: any) => q.eq("ownerId", user._id))
          .collect();

        for (const doc of docs) {
          await ctx.db.delete(doc._id);
        }

        // Delete guest user
        await ctx.db.delete(user._id);
      }

      // Delete session
      await ctx.db.delete(session._id);
    }

    return { cleaned: expiredSessions.length };
  },
});
