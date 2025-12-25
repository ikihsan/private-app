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

// Get learning items
export const getLearningItems = query({
  args: {
    token: v.string(),
    type: v.optional(v.union(v.literal("document"), v.literal("video"), v.literal("playlist"))),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    let query = ctx.db
      .query("learningItems")
      .withIndex("by_userId", (q: any) => q.eq("userId", user._id));

    if (args.type) {
      query = query.filter((q: any) => q.eq(q.field("type"), args.type));
    }

    const items = await query.order("desc").collect();

    // Fetch file info for document items
    const enrichedItems = await Promise.all(
      items.map(async (item: any) => {
        if (item.fileId) {
          const file = await ctx.db.get(item.fileId) as any;
          const fileUrl = file && "storageId" in file ? await ctx.storage.getUrl(file.storageId) : null;
          return { ...item, file: file ? { ...file, url: fileUrl } : null };
        }
        return item;
      })
    );

    return enrichedItems;
  },
});

// Get single learning item
export const getLearningItem = query({
  args: {
    token: v.string(),
    itemId: v.id("learningItems"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const item = await ctx.db.get(args.itemId);
    if (!item || item.userId !== user._id) {
      return null;
    }

    if (item.fileId) {
      const file = await ctx.db.get(item.fileId);
      const fileUrl = file ? await ctx.storage.getUrl(file.storageId) : null;
      return { ...item, file: file ? { ...file, url: fileUrl } : null };
    }

    return item;
  },
});

// Create document learning item
export const createDocumentLearning = mutation({
  args: {
    token: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    fileId: v.id("files"),
    totalPages: v.number(),
    targetDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot create learning items");
    }

    // Increment file reference
    const file = await ctx.db.get(args.fileId);
    if (file) {
      await ctx.db.patch(args.fileId, { refCount: file.refCount + 1 });
    }

    const itemId = await ctx.db.insert("learningItems", {
      userId: user._id,
      title: args.title,
      description: args.description,
      type: "document",
      fileId: args.fileId,
      totalPages: args.totalPages,
      lastPage: 1,
      progressPercent: 0,
      targetDate: args.targetDate,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Create calendar event if target date set
    if (args.targetDate) {
      const eventId = await ctx.db.insert("calendarEvents", {
        userId: user._id,
        title: `📚 ${args.title}`,
        description: args.description,
        eventType: "learning",
        startDate: args.targetDate,
        allDay: true,
        color: "#3b82f6",
        learningItemId: itemId,
        reminderEnabled: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      await ctx.db.patch(itemId, { calendarEventId: eventId });
    }

    return itemId;
  },
});

// Create video learning item
export const createVideoLearning = mutation({
  args: {
    token: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    youtubeUrl: v.string(),
    youtubeVideoId: v.string(),
    videoDuration: v.optional(v.number()),
    targetDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot create learning items");
    }

    const itemId = await ctx.db.insert("learningItems", {
      userId: user._id,
      title: args.title,
      description: args.description,
      type: "video",
      youtubeUrl: args.youtubeUrl,
      youtubeVideoId: args.youtubeVideoId,
      videoDuration: args.videoDuration,
      lastTimestamp: 0,
      progressPercent: 0,
      targetDate: args.targetDate,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    if (args.targetDate) {
      const eventId = await ctx.db.insert("calendarEvents", {
        userId: user._id,
        title: `🎬 ${args.title}`,
        description: args.description,
        eventType: "learning",
        startDate: args.targetDate,
        allDay: true,
        color: "#ef4444",
        learningItemId: itemId,
        reminderEnabled: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      await ctx.db.patch(itemId, { calendarEventId: eventId });
    }

    return itemId;
  },
});

// Create playlist learning item
export const createPlaylistLearning = mutation({
  args: {
    token: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    youtubeUrl: v.string(),
    playlistId: v.string(),
    targetDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot create learning items");
    }

    const itemId = await ctx.db.insert("learningItems", {
      userId: user._id,
      title: args.title,
      description: args.description,
      type: "playlist",
      youtubeUrl: args.youtubeUrl,
      playlistId: args.playlistId,
      playlistProgress: [],
      progressPercent: 0,
      targetDate: args.targetDate,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    if (args.targetDate) {
      const eventId = await ctx.db.insert("calendarEvents", {
        userId: user._id,
        title: `📺 ${args.title}`,
        description: args.description,
        eventType: "learning",
        startDate: args.targetDate,
        allDay: true,
        color: "#8b5cf6",
        learningItemId: itemId,
        reminderEnabled: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      await ctx.db.patch(itemId, { calendarEventId: eventId });
    }

    return itemId;
  },
});

// Update document progress
export const updateDocumentProgress = mutation({
  args: {
    token: v.string(),
    itemId: v.id("learningItems"),
    lastPage: v.number(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const item = await ctx.db.get(args.itemId);
    if (!item || item.userId !== user._id || item.type !== "document") {
      throw new Error("Learning item not found");
    }

    const progressPercent = Math.round((args.lastPage / (item.totalPages || 1)) * 100);

    await ctx.db.patch(args.itemId, {
      lastPage: args.lastPage,
      progressPercent: Math.min(progressPercent, 100),
      updatedAt: Date.now(),
    });

    return { success: true, progressPercent };
  },
});

// Update video progress
export const updateVideoProgress = mutation({
  args: {
    token: v.string(),
    itemId: v.id("learningItems"),
    lastTimestamp: v.number(),
    videoDuration: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const item = await ctx.db.get(args.itemId);
    if (!item || item.userId !== user._id || item.type !== "video") {
      throw new Error("Learning item not found");
    }

    const duration = args.videoDuration || item.videoDuration || args.lastTimestamp;
    const progressPercent = Math.round((args.lastTimestamp / duration) * 100);

    await ctx.db.patch(args.itemId, {
      lastTimestamp: args.lastTimestamp,
      videoDuration: args.videoDuration || item.videoDuration,
      progressPercent: Math.min(progressPercent, 100),
      updatedAt: Date.now(),
    });

    return { success: true, progressPercent };
  },
});

// Update playlist video progress
export const updatePlaylistProgress = mutation({
  args: {
    token: v.string(),
    itemId: v.id("learningItems"),
    videoId: v.string(),
    lastTimestamp: v.number(),
    duration: v.number(),
    completed: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const item = await ctx.db.get(args.itemId);
    if (!item || item.userId !== user._id || item.type !== "playlist") {
      throw new Error("Learning item not found");
    }

    const playlistProgress = [...(item.playlistProgress || [])];
    const existingIndex = playlistProgress.findIndex((p) => p.videoId === args.videoId);

    if (existingIndex >= 0) {
      playlistProgress[existingIndex] = {
        videoId: args.videoId,
        lastTimestamp: args.lastTimestamp,
        duration: args.duration,
        completed: args.completed,
      };
    } else {
      playlistProgress.push({
        videoId: args.videoId,
        lastTimestamp: args.lastTimestamp,
        duration: args.duration,
        completed: args.completed,
      });
    }

    // Calculate overall progress
    const completedCount = playlistProgress.filter((p) => p.completed).length;
    const totalVideos = playlistProgress.length;
    const progressPercent = totalVideos > 0 ? Math.round((completedCount / totalVideos) * 100) : 0;

    await ctx.db.patch(args.itemId, {
      playlistProgress,
      progressPercent,
      updatedAt: Date.now(),
    });

    return { success: true, progressPercent };
  },
});

// Delete learning item
export const deleteLearningItem = mutation({
  args: {
    token: v.string(),
    itemId: v.id("learningItems"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const item = await ctx.db.get(args.itemId);
    if (!item || item.userId !== user._id) {
      throw new Error("Learning item not found");
    }

    // Decrement file reference
    if (item.fileId) {
      const file = await ctx.db.get(item.fileId);
      if (file && file.refCount > 1) {
        await ctx.db.patch(item.fileId, { refCount: file.refCount - 1 });
      }
    }

    // Delete calendar event
    if (item.calendarEventId) {
      await ctx.db.delete(item.calendarEventId);
    }

    await ctx.db.delete(args.itemId);

    return { success: true };
  },
});

// Get upcoming learning items (for reminders)
export const getUpcomingLearning = query({
  args: {
    token: v.string(),
    daysAhead: v.number(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const now = Date.now();
    const futureDate = now + (args.daysAhead * 24 * 60 * 60 * 1000);

    const items = await ctx.db
      .query("learningItems")
      .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
      .filter((q: any) =>
        q.and(
          q.gte(q.field("targetDate"), now),
          q.lte(q.field("targetDate"), futureDate),
          q.lt(q.field("progressPercent"), 100)
        )
      )
      .collect();

    return items;
  },
});
