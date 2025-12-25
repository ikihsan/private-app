import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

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

// Get todos
export const getTodos = query({
  args: {
    token: v.string(),
    includeCompleted: v.optional(v.boolean()),
    parentId: v.optional(v.id("todos")),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    let query;

    if (args.parentId) {
      query = ctx.db
        .query("todos")
        .withIndex("by_parentId", (q: any) => q.eq("parentId", args.parentId));
    } else {
      query = ctx.db
        .query("todos")
        .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
        .filter((q: any) => q.eq(q.field("parentId"), undefined));
    }

    if (!args.includeCompleted) {
      query = query.filter((q: any) => q.eq(q.field("completed"), false));
    }

    const todos = await query.collect();

    // Fetch subtasks for each todo
    const todosWithSubtasks = await Promise.all(
      todos.map(async (todo: any) => {
        const subtasks = await ctx.db
          .query("todos")
          .withIndex("by_parentId", (q: any) => q.eq("parentId", todo._id))
          .collect();
        return { ...todo, subtasks };
      })
    );

    // Sort by order
    return todosWithSubtasks.sort((a: any, b: any) => a.order - b.order);
  },
});

// Get single todo
export const getTodo = query({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      return null;
    }

    const subtasks = await ctx.db
      .query("todos")
      .withIndex("by_parentId", (q: any) => q.eq("parentId", todo._id))
      .collect();

    return { ...todo, subtasks: subtasks.sort((a: any, b: any) => a.order - b.order) };
  },
});

// Create todo
export const createTodo = mutation({
  args: {
    token: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    dueDate: v.optional(v.number()),
    priority: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"))),
    parentId: v.optional(v.id("todos")),
    addToCalendar: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot create todos");
    }

    // Get highest order for this level
    let maxOrder = 0;
    if (args.parentId) {
      const siblings = await ctx.db
        .query("todos")
        .withIndex("by_parentId", (q: any) => q.eq("parentId", args.parentId))
        .collect();
      maxOrder = Math.max(0, ...siblings.map((t: any) => t.order));
    } else {
      const topLevel = await ctx.db
        .query("todos")
        .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
        .filter((q: any) => q.eq(q.field("parentId"), undefined))
        .collect();
      maxOrder = Math.max(0, ...topLevel.map((t: any) => t.order));
    }

    const todoId = await ctx.db.insert("todos", {
      userId: user._id,
      title: args.title,
      description: args.description,
      completed: false,
      dueDate: args.dueDate,
      priority: args.priority || "medium",
      parentId: args.parentId,
      order: maxOrder + 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Create calendar event if requested
    if (args.addToCalendar && args.dueDate) {
      const eventId = await ctx.db.insert("calendarEvents", {
        userId: user._id,
        title: `✅ ${args.title}`,
        description: args.description,
        eventType: "todo",
        startDate: args.dueDate,
        allDay: true,
        color: args.priority === "high" ? "#ef4444" : args.priority === "low" ? "#22c55e" : "#f59e0b",
        todoId,
        reminderEnabled: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      await ctx.db.patch(todoId, { calendarEventId: eventId });
    }

    return todoId;
  },
});

// Update todo
export const updateTodo = mutation({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    dueDate: v.optional(v.number()),
    priority: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"))),
    completed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      throw new Error("Todo not found");
    }

    const updates: Record<string, any> = { updatedAt: Date.now() };
    if (args.title !== undefined) updates.title = args.title;
    if (args.description !== undefined) updates.description = args.description;
    if (args.dueDate !== undefined) updates.dueDate = args.dueDate;
    if (args.priority !== undefined) updates.priority = args.priority;
    if (args.completed !== undefined) updates.completed = args.completed;

    await ctx.db.patch(args.todoId, updates);

    // Update calendar event if exists
    if (todo.calendarEventId) {
      const eventUpdates: Record<string, any> = { updatedAt: Date.now() };
      if (args.title !== undefined) eventUpdates.title = `✅ ${args.title}`;
      if (args.dueDate !== undefined) eventUpdates.startDate = args.dueDate;
      if (args.priority !== undefined) {
        eventUpdates.color = args.priority === "high" ? "#ef4444" : args.priority === "low" ? "#22c55e" : "#f59e0b";
      }
      await ctx.db.patch(todo.calendarEventId, eventUpdates);
    }

    return { success: true };
  },
});

// Toggle todo completion
export const toggleTodo = mutation({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      throw new Error("Todo not found");
    }

    const newCompleted = !todo.completed;

    await ctx.db.patch(args.todoId, {
      completed: newCompleted,
      updatedAt: Date.now(),
    });

    // Also toggle all subtasks
    const subtasks = await ctx.db
      .query("todos")
      .withIndex("by_parentId", (q: any) => q.eq("parentId", args.todoId))
      .collect();

    for (const subtask of subtasks) {
      await ctx.db.patch(subtask._id, {
        completed: newCompleted,
        updatedAt: Date.now(),
      });
    }

    return { success: true, completed: newCompleted };
  },
});

// Reorder todos
export const reorderTodos = mutation({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
    newOrder: v.number(),
    newParentId: v.optional(v.id("todos")),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      throw new Error("Todo not found");
    }

    const oldParentId = todo.parentId;
    const newParentId = args.newParentId;

    // Get siblings at new location
    let siblings;
    if (newParentId) {
      siblings = await ctx.db
        .query("todos")
        .withIndex("by_parentId", (q: any) => q.eq("parentId", newParentId))
        .collect();
    } else {
      siblings = await ctx.db
        .query("todos")
        .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
        .filter((q: any) => q.eq(q.field("parentId"), undefined))
        .collect();
    }

    // Filter out the moving todo
    siblings = siblings.filter((s: any) => s._id !== args.todoId);

    // Reorder siblings
    const sortedSiblings = siblings.sort((a: any, b: any) => a.order - b.order);

    for (let i = 0; i < sortedSiblings.length; i++) {
      const newPos = i < args.newOrder ? i : i + 1;
      if (sortedSiblings[i].order !== newPos) {
        await ctx.db.patch(sortedSiblings[i]._id, { order: newPos });
      }
    }

    // Update the moved todo
    await ctx.db.patch(args.todoId, {
      order: args.newOrder,
      parentId: newParentId,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Delete todo
export const deleteTodo = mutation({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      throw new Error("Todo not found");
    }

    // Delete subtasks
    const subtasks = await ctx.db
      .query("todos")
      .withIndex("by_parentId", (q: any) => q.eq("parentId", args.todoId))
      .collect();

    for (const subtask of subtasks) {
      if (subtask.calendarEventId) {
        await ctx.db.delete(subtask.calendarEventId);
      }
      await ctx.db.delete(subtask._id);
    }

    // Delete calendar event
    if (todo.calendarEventId) {
      await ctx.db.delete(todo.calendarEventId);
    }

    await ctx.db.delete(args.todoId);

    return { success: true };
  },
});

// Convert todo to calendar event
export const convertToCalendarEvent = mutation({
  args: {
    token: v.string(),
    todoId: v.id("todos"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todo = await ctx.db.get(args.todoId);
    if (!todo || todo.userId !== user._id) {
      throw new Error("Todo not found");
    }

    if (todo.calendarEventId) {
      return { eventId: todo.calendarEventId };
    }

    const eventId = await ctx.db.insert("calendarEvents", {
      userId: user._id,
      title: `✅ ${todo.title}`,
      description: todo.description,
      eventType: "todo",
      startDate: todo.dueDate || Date.now(),
      allDay: true,
      color: todo.priority === "high" ? "#ef4444" : todo.priority === "low" ? "#22c55e" : "#f59e0b",
      todoId: args.todoId,
      reminderEnabled: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.db.patch(args.todoId, { calendarEventId: eventId });

    return { eventId };
  },
});

// Get todos by date
export const getTodosByDate = query({
  args: {
    token: v.string(),
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const todos = await ctx.db
      .query("todos")
      .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
      .filter((q: any) =>
        q.and(
          q.gte(q.field("dueDate"), args.startDate),
          q.lte(q.field("dueDate"), args.endDate)
        )
      )
      .collect();

    return todos.sort((a: any, b: any) => a.order - b.order);
  },
});
