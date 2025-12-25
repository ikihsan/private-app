import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

// Helper to validate admin session
async function getAdminUser(ctx: any, token: string) {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q: any) => q.eq("token", token))
    .first();

  if (!session || session.expiresAt < Date.now()) {
    throw new Error("Unauthorized");
  }

  const user = await ctx.db.get(session.userId);
  if (!user || user.role !== "admin") {
    throw new Error("Admin access required");
  }

  return { user, session };
}

// Get all users
export const getUsers = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await getAdminUser(ctx, args.token);

    const users = await ctx.db.query("users").order("desc").collect();

    return users.map((user: any) => ({
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      inviteId: user.inviteId,
    }));
  },
});

// Update user role
export const updateUserRole = mutation({
  args: {
    token: v.string(),
    userId: v.id("users"),
    role: v.union(v.literal("admin"), v.literal("user")),
  },
  handler: async (ctx, args) => {
    const { user } = await getAdminUser(ctx, args.token);

    if (args.userId === user._id) {
      throw new Error("Cannot change your own role");
    }

    await ctx.db.patch(args.userId, { role: args.role });

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "user_role_changed",
      entityType: "user",
      entityId: args.userId,
      metadata: { newRole: args.role },
      createdAt: Date.now(),
    });

    return { success: true };
  },
});

// Delete user
export const deleteUser = mutation({
  args: {
    token: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAdminUser(ctx, args.token);

    if (args.userId === user._id) {
      throw new Error("Cannot delete yourself");
    }

    const targetUser = await ctx.db.get(args.userId);
    if (!targetUser) {
      throw new Error("User not found");
    }

    // Delete user sessions
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_userId", (q: any) => q.eq("userId", args.userId))
      .collect();

    for (const session of sessions) {
      await ctx.db.delete(session._id);
    }

    // Soft delete user's content (mark as deleted, don't remove)
    const posts = await ctx.db
      .query("communityPosts")
      .withIndex("by_authorId", (q: any) => q.eq("authorId", args.userId))
      .collect();

    for (const post of posts) {
      await ctx.db.patch(post._id, { isDeleted: true });
    }

    // Delete user
    await ctx.db.delete(args.userId);

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "user_deleted",
      entityType: "user",
      entityId: args.userId,
      metadata: { deletedEmail: targetUser.email },
      createdAt: Date.now(),
    });

    return { success: true };
  },
});

// Get invite analytics
export const getInviteAnalytics = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await getAdminUser(ctx, args.token);

    const invites = await ctx.db.query("invites").collect();

    const totalInvites = invites.length;
    const activeInvites = invites.filter((i: any) => i.isActive && i.expiryDate > Date.now() && i.usesLeft > 0).length;
    const expiredInvites = invites.filter((i: any) => i.expiryDate < Date.now()).length;
    const exhaustedInvites = invites.filter((i: any) => i.usesLeft === 0).length;
    const revokedInvites = invites.filter((i: any) => !i.isActive).length;

    const totalUsesAllocated = invites.reduce((sum: number, i: any) => sum + i.maxUses, 0);
    const totalUsesConsumed = invites.reduce((sum: number, i: any) => sum + (i.maxUses - i.usesLeft), 0);

    // Get users by invite
    const usersByInvite: Record<string, number> = {};
    const users = await ctx.db.query("users").collect();
    for (const user of users) {
      if (user.inviteId) {
        const inviteIdStr = user.inviteId.toString();
        usersByInvite[inviteIdStr] = (usersByInvite[inviteIdStr] || 0) + 1;
      }
    }

    return {
      totalInvites,
      activeInvites,
      expiredInvites,
      exhaustedInvites,
      revokedInvites,
      totalUsesAllocated,
      totalUsesConsumed,
      conversionRate: totalUsesAllocated > 0 ? (totalUsesConsumed / totalUsesAllocated * 100).toFixed(1) : 0,
      invites: invites.map((i: any) => ({
        ...i,
        usedCount: i.maxUses - i.usesLeft,
        registeredUsers: usersByInvite[i._id.toString()] || 0,
      })),
    };
  },
});

// Get audit logs
export const getAuditLogs = query({
  args: {
    token: v.string(),
    limit: v.optional(v.number()),
    action: v.optional(v.string()),
    entityType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await getAdminUser(ctx, args.token);

    const limit = args.limit || 100;

    let query = ctx.db.query("auditLogs").withIndex("by_createdAt").order("desc");

    if (args.action) {
      query = query.filter((q: any) => q.eq(q.field("action"), args.action));
    }

    if (args.entityType) {
      query = query.filter((q: any) => q.eq(q.field("entityType"), args.entityType));
    }

    const logs = await query.take(limit);

    // Enrich with user info
    const enrichedLogs = await Promise.all(
      logs.map(async (log: any) => {
        const user = await ctx.db.get(log.userId) as any;
        return {
          ...log,
          user: user && "name" in user ? { name: user.name, email: user.email } : null,
        };
      })
    );

    return enrichedLogs;
  },
});

// Get dashboard stats
export const getDashboardStats = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await getAdminUser(ctx, args.token);

    const users = await ctx.db.query("users").collect();
    const documents = await ctx.db.query("documents").collect();
    const learningItems = await ctx.db.query("learningItems").collect();
    const posts = await ctx.db.query("communityPosts").collect();
    const files = await ctx.db.query("files").collect();

    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    return {
      totalUsers: users.filter((u: any) => u.role !== "guest").length,
      totalGuests: users.filter((u: any) => u.role === "guest").length,
      activeUsersLast30Days: users.filter((u: any) => u.lastLoginAt && u.lastLoginAt > thirtyDaysAgo).length,
      totalDocuments: documents.length,
      signedDocuments: documents.filter((d: any) => d.status === "signed" || d.status === "finalized").length,
      totalLearningItems: learningItems.length,
      completedLearning: learningItems.filter((l: any) => l.progressPercent === 100).length,
      totalPosts: posts.filter((p: any) => !p.isDeleted).length,
      totalFiles: files.length,
      totalStorageBytes: files.reduce((sum: number, f: any) => sum + f.size, 0),
    };
  },
});

// Force delete content
export const forceDeleteContent = mutation({
  args: {
    token: v.string(),
    entityType: v.union(v.literal("post"), v.literal("document"), v.literal("file")),
    entityId: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAdminUser(ctx, args.token);

    if (args.entityType === "post") {
      const post = await ctx.db.get(args.entityId as any);
      if (post) {
        await ctx.db.patch(post._id, { isDeleted: true });
      }
    } else if (args.entityType === "document") {
      const doc = await ctx.db.get(args.entityId as any);
      if (doc) {
        await ctx.db.delete(doc._id);
      }
    } else if (args.entityType === "file") {
      const file = await ctx.db.get(args.entityId as any) as any;
      if (file && "refCount" in file) {
        if (file.refCount > 1) {
          throw new Error(`File has ${file.refCount - 1} references. Force delete with acknowledgment.`);
        }
        await ctx.storage.delete(file.storageId);
        await ctx.db.delete(file._id);
      }
    }

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "admin_force_delete",
      entityType: args.entityType,
      entityId: args.entityId,
      createdAt: Date.now(),
    });

    return { success: true };
  },
});
