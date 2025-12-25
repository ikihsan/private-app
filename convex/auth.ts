import { v } from "convex/values";
import { mutation, query, action } from "./_generated/server";
import { Id } from "./_generated/dataModel";

// Simple hash function for demo (in production, use bcrypt via action)
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36) + str.length.toString(36);
}

function generateToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 64; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Validate session and get user
export const validateSession = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session) return null;
    if (session.expiresAt < Date.now()) return null;

    const user = await ctx.db.get(session.userId);
    if (!user) return null;

    return {
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatarUrl,
        signatureData: user.signatureData,
        signatureType: user.signatureType,
        handwrittenName: user.handwrittenName,
        theme: user.theme,
        accentColor: user.accentColor,
        emailNotifications: user.emailNotifications,
      },
      session: {
        isGuest: session.isGuest,
        expiresAt: session.expiresAt,
      },
    };
  },
});

// Continue as guest
export const continueAsGuest = mutation({
  args: {},
  handler: async (ctx) => {
    const guestEmail = `guest_${Date.now()}@guest.local`;
    
    // Create guest user
    const userId = await ctx.db.insert("users", {
      email: guestEmail,
      passwordHash: "",
      name: "Guest User",
      role: "guest",
      theme: "system",
      emailNotifications: false,
      createdAt: Date.now(),
    });

    // Create session
    const token = generateToken();
    const expiresAt = Date.now() + (24 * 60 * 60 * 1000); // 24 hours

    await ctx.db.insert("sessions", {
      userId,
      token,
      expiresAt,
      isGuest: true,
      createdAt: Date.now(),
    });

    return { token, userId };
  },
});

// Login with email/password
export const login = mutation({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email.toLowerCase()))
      .first();

    if (!user) {
      throw new Error("Invalid email or password");
    }

    if (user.role === "guest") {
      throw new Error("Invalid email or password");
    }

    const passwordHash = simpleHash(args.password);
    if (user.passwordHash !== passwordHash) {
      throw new Error("Invalid email or password");
    }

    // Update last login
    await ctx.db.patch(user._id, { lastLoginAt: Date.now() });

    // Create session
    const token = generateToken();
    const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000); // 7 days

    await ctx.db.insert("sessions", {
      userId: user._id,
      token,
      expiresAt,
      isGuest: false,
      createdAt: Date.now(),
    });

    return { token, userId: user._id };
  },
});

// Validate invite token
export const validateInvite = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!invite) return { valid: false, error: "Invalid invite link" };
    if (!invite.isActive) return { valid: false, error: "This invite has been deactivated" };
    if (invite.usesLeft <= 0) return { valid: false, error: "This invite has reached its usage limit" };
    if (invite.expiryDate < Date.now()) return { valid: false, error: "This invite has expired" };

    return {
      valid: true,
      label: invite.label,
      expiresAt: invite.expiryDate,
    };
  },
});

// Register with invite
export const registerWithInvite = mutation({
  args: {
    inviteToken: v.string(),
    email: v.string(),
    password: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    // Validate invite
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("token", args.inviteToken))
      .first();

    if (!invite || !invite.isActive || invite.usesLeft <= 0 || invite.expiryDate < Date.now()) {
      throw new Error("Invalid or expired invite");
    }

    // Check if email exists
    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email.toLowerCase()))
      .first();

    if (existingUser) {
      throw new Error("Email already registered");
    }

    // Create user
    const userId = await ctx.db.insert("users", {
      email: args.email.toLowerCase(),
      passwordHash: simpleHash(args.password),
      name: args.name,
      role: "user",
      theme: "system",
      emailNotifications: true,
      reminderDaysBefore: 3,
      createdAt: Date.now(),
      inviteId: invite._id,
    });

    // Decrement invite uses
    await ctx.db.patch(invite._id, {
      usesLeft: invite.usesLeft - 1,
    });

    // Create session
    const token = generateToken();
    const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000);

    await ctx.db.insert("sessions", {
      userId,
      token,
      expiresAt,
      isGuest: false,
      createdAt: Date.now(),
    });

    // Log audit
    await ctx.db.insert("auditLogs", {
      userId,
      action: "user_registered",
      entityType: "user",
      entityId: userId,
      metadata: { inviteId: invite._id, inviteLabel: invite.label },
      createdAt: Date.now(),
    });

    return { token, userId };
  },
});

// Logout
export const logout = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (session) {
      await ctx.db.delete(session._id);
    }

    return { success: true };
  },
});

// Update user profile
export const updateProfile = mutation({
  args: {
    token: v.string(),
    name: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    theme: v.optional(v.union(v.literal("light"), v.literal("dark"), v.literal("system"))),
    accentColor: v.optional(v.string()),
    emailNotifications: v.optional(v.boolean()),
    reminderDaysBefore: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Unauthorized");
    }

    const updates: Record<string, any> = {};
    if (args.name !== undefined) updates.name = args.name;
    if (args.avatarUrl !== undefined) updates.avatarUrl = args.avatarUrl;
    if (args.theme !== undefined) updates.theme = args.theme;
    if (args.accentColor !== undefined) updates.accentColor = args.accentColor;
    if (args.emailNotifications !== undefined) updates.emailNotifications = args.emailNotifications;
    if (args.reminderDaysBefore !== undefined) updates.reminderDaysBefore = args.reminderDaysBefore;

    await ctx.db.patch(session.userId, updates);

    return { success: true };
  },
});

// Update signature
export const updateSignature = mutation({
  args: {
    token: v.string(),
    signatureData: v.string(),
    signatureType: v.union(v.literal("drawn"), v.literal("uploaded"), v.literal("text")),
    handwrittenName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Unauthorized");
    }

    if (session.isGuest) {
      throw new Error("Guests cannot save custom signatures");
    }

    await ctx.db.patch(session.userId, {
      signatureData: args.signatureData,
      signatureType: args.signatureType,
      handwrittenName: args.handwrittenName,
    });

    return { success: true };
  },
});

// Admin: Create invite link
export const createInvite = mutation({
  args: {
    token: v.string(),
    maxUses: v.number(),
    expiryDays: v.number(),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Unauthorized");
    }

    const user = await ctx.db.get(session.userId);
    if (!user || user.role !== "admin") {
      throw new Error("Admin access required");
    }

    const inviteToken = generateToken();
    const expiryDate = Date.now() + (args.expiryDays * 24 * 60 * 60 * 1000);

    const inviteId = await ctx.db.insert("invites", {
      token: inviteToken,
      label: args.label,
      maxUses: args.maxUses,
      usesLeft: args.maxUses,
      expiryDate,
      createdBy: session.userId,
      createdAt: Date.now(),
      isActive: true,
    });

    await ctx.db.insert("auditLogs", {
      userId: session.userId,
      action: "invite_created",
      entityType: "invite",
      entityId: inviteId,
      metadata: { maxUses: args.maxUses, expiryDays: args.expiryDays, label: args.label },
      createdAt: Date.now(),
    });

    return { inviteId, token: inviteToken };
  },
});

// Admin: List invites
export const listInvites = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expiresAt < Date.now()) {
      return [];
    }

    const user = await ctx.db.get(session.userId);
    if (!user || user.role !== "admin") {
      return [];
    }

    const invites = await ctx.db
      .query("invites")
      .withIndex("by_createdBy", (q) => q.eq("createdBy", session.userId))
      .order("desc")
      .collect();

    return invites;
  },
});

// Admin: Revoke invite
export const revokeInvite = mutation({
  args: {
    token: v.string(),
    inviteId: v.id("invites"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Unauthorized");
    }

    const user = await ctx.db.get(session.userId);
    if (!user || user.role !== "admin") {
      throw new Error("Admin access required");
    }

    await ctx.db.patch(args.inviteId, { isActive: false });

    return { success: true };
  },
});

// Create initial admin (only works if no admins exist)
export const createInitialAdmin = mutation({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.string(),
    setupKey: v.string(),
  },
  handler: async (ctx, args) => {
    // Check setup key (in production, use environment variable)
    if (args.setupKey !== "INITIAL_SETUP_KEY_2024") {
      throw new Error("Invalid setup key");
    }

    // Check if admin exists
    const existingAdmin = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .first();

    if (existingAdmin) {
      throw new Error("Admin already exists");
    }

    // Create admin
    const userId = await ctx.db.insert("users", {
      email: args.email.toLowerCase(),
      passwordHash: simpleHash(args.password),
      name: args.name,
      role: "admin",
      theme: "system",
      emailNotifications: true,
      reminderDaysBefore: 3,
      createdAt: Date.now(),
    });

    // Create session
    const token = generateToken();
    const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000);

    await ctx.db.insert("sessions", {
      userId,
      token,
      expiresAt,
      isGuest: false,
      createdAt: Date.now(),
    });

    return { token, userId };
  },
});
