import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";

// Helper to validate session
async function getAuthenticatedUser(ctx: any, token: string) {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q: any) => q.eq("token", token))
    .first();

  if (!session || session.expiresAt < Date.now()) {
    throw new Error("Unauthorized");
  }

  const user = await ctx.db.get(session.userId);
  if (!user) {
    throw new Error("User not found");
  }

  return { user, session };
}

// Get calendar events for a date range
export const getEvents = query({
  args: {
    token: v.string(),
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const events = await ctx.db
      .query("calendarEvents")
      .withIndex("by_userId_startDate", (q: any) => 
        q.eq("userId", user._id).gte("startDate", args.startDate)
      )
      .filter((q: any) => q.lte(q.field("startDate"), args.endDate))
      .collect();

    // Fetch related data
    const enrichedEvents = await Promise.all(
      events.map(async (event: any) => {
        let relatedData: any = {};

        if (event.learningItemId) {
          const learningItem = await ctx.db.get(event.learningItemId) as any;
          if (learningItem && "title" in learningItem) {
            relatedData.learningItem = {
              title: learningItem.title,
              progressPercent: learningItem.progressPercent,
              type: learningItem.type,
            };
          }
        }

        if (event.documentId) {
          const document = await ctx.db.get(event.documentId) as any;
          if (document && "title" in document) {
            relatedData.document = {
              title: document.title,
              status: document.status,
            };
          }
        }

        if (event.todoId) {
          const todo = await ctx.db.get(event.todoId) as any;
          if (todo && "title" in todo) {
            relatedData.todo = {
              title: todo.title,
              completed: todo.completed,
              priority: todo.priority,
            };
          }
        }

        return { ...event, ...relatedData };
      })
    );

    return enrichedEvents;
  },
});

// Create calendar event
export const createEvent = mutation({
  args: {
    token: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    eventType: v.union(
      v.literal("learning"),
      v.literal("esign"),
      v.literal("todo"),
      v.literal("reminder")
    ),
    startDate: v.number(),
    endDate: v.optional(v.number()),
    allDay: v.boolean(),
    color: v.optional(v.string()),
    learningItemId: v.optional(v.id("learningItems")),
    documentId: v.optional(v.id("documents")),
    todoId: v.optional(v.id("todos")),
    reminderEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const eventId = await ctx.db.insert("calendarEvents", {
      userId: user._id,
      title: args.title,
      description: args.description,
      eventType: args.eventType,
      startDate: args.startDate,
      endDate: args.endDate,
      allDay: args.allDay,
      color: args.color,
      learningItemId: args.learningItemId,
      documentId: args.documentId,
      todoId: args.todoId,
      reminderEnabled: args.reminderEnabled,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Update related items with calendar event reference
    if (args.todoId) {
      await ctx.db.patch(args.todoId, { calendarEventId: eventId });
    }
    if (args.learningItemId) {
      await ctx.db.patch(args.learningItemId, { calendarEventId: eventId });
    }

    return eventId;
  },
});

// Update calendar event
export const updateEvent = mutation({
  args: {
    token: v.string(),
    eventId: v.id("calendarEvents"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    allDay: v.optional(v.boolean()),
    color: v.optional(v.string()),
    reminderEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const event = await ctx.db.get(args.eventId);
    if (!event || event.userId !== user._id) {
      throw new Error("Event not found");
    }

    const updates: Record<string, any> = { updatedAt: Date.now() };
    if (args.title !== undefined) updates.title = args.title;
    if (args.description !== undefined) updates.description = args.description;
    if (args.startDate !== undefined) updates.startDate = args.startDate;
    if (args.endDate !== undefined) updates.endDate = args.endDate;
    if (args.allDay !== undefined) updates.allDay = args.allDay;
    if (args.color !== undefined) updates.color = args.color;
    if (args.reminderEnabled !== undefined) updates.reminderEnabled = args.reminderEnabled;

    await ctx.db.patch(args.eventId, updates);

    return { success: true };
  },
});

// Delete calendar event
export const deleteEvent = mutation({
  args: {
    token: v.string(),
    eventId: v.id("calendarEvents"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const event = await ctx.db.get(args.eventId);
    if (!event || event.userId !== user._id) {
      throw new Error("Event not found");
    }

    // Remove calendar reference from related items
    if (event.todoId) {
      await ctx.db.patch(event.todoId, { calendarEventId: undefined });
    }
    if (event.learningItemId) {
      await ctx.db.patch(event.learningItemId, { calendarEventId: undefined });
    }

    await ctx.db.delete(args.eventId);

    return { success: true };
  },
});

// Convert event type
export const convertEvent = mutation({
  args: {
    token: v.string(),
    eventId: v.id("calendarEvents"),
    newType: v.union(
      v.literal("learning"),
      v.literal("esign"),
      v.literal("todo"),
      v.literal("reminder")
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const event = await ctx.db.get(args.eventId);
    if (!event || event.userId !== user._id) {
      throw new Error("Event not found");
    }

    // If converting to todo, create a todo item
    if (args.newType === "todo" && !event.todoId) {
      const todoId = await ctx.db.insert("todos", {
        userId: user._id,
        title: event.title,
        description: event.description,
        completed: false,
        dueDate: event.startDate,
        priority: "medium",
        order: 0,
        calendarEventId: args.eventId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      await ctx.db.patch(args.eventId, {
        eventType: args.newType,
        todoId,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.patch(args.eventId, {
        eventType: args.newType,
        updatedAt: Date.now(),
      });
    }

    return { success: true };
  },
});

// Get single event with full details
export const getEvent = query({
  args: {
    token: v.string(),
    eventId: v.id("calendarEvents"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const event = await ctx.db.get(args.eventId);
    if (!event || event.userId !== user._id) {
      return null;
    }

    let relatedData: any = {};

    if (event.learningItemId) {
      const learningItem = await ctx.db.get(event.learningItemId);
      if (learningItem) {
        let file = null;
        if (learningItem.fileId) {
          file = await ctx.db.get(learningItem.fileId);
        }
        relatedData.learningItem = { ...learningItem, file };
      }
    }

    if (event.documentId) {
      const document = await ctx.db.get(event.documentId);
      if (document) {
        const file = await ctx.db.get(document.fileId);
        relatedData.document = { ...document, file };
      }
    }

    if (event.todoId) {
      const todo = await ctx.db.get(event.todoId);
      if (todo) {
        // Get subtasks
        const subtasks = await ctx.db
          .query("todos")
          .withIndex("by_parentId", (q: any) => q.eq("parentId", todo._id))
          .collect();
        relatedData.todo = { ...todo, subtasks };
      }
    }

    return { ...event, ...relatedData };
  },
});
