import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Users table
  users: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("user"), v.literal("guest")),
    avatarUrl: v.optional(v.string()),
    signatureData: v.optional(v.string()), // SVG or base64 image
    signatureType: v.optional(v.union(v.literal("drawn"), v.literal("uploaded"), v.literal("text"))),
    handwrittenName: v.optional(v.string()),
    theme: v.optional(v.union(v.literal("light"), v.literal("dark"), v.literal("system"))),
    accentColor: v.optional(v.string()),
    emailNotifications: v.optional(v.boolean()),
    reminderDaysBefore: v.optional(v.number()),
    createdAt: v.number(),
    lastLoginAt: v.optional(v.number()),
    inviteId: v.optional(v.id("invites")),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  // Sessions for auth
  sessions: defineTable({
    userId: v.id("users"),
    token: v.string(),
    expiresAt: v.number(),
    isGuest: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"]),

  // Invite links
  invites: defineTable({
    token: v.string(),
    label: v.optional(v.string()),
    maxUses: v.number(),
    usesLeft: v.number(),
    expiryDate: v.number(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    isActive: v.boolean(),
  })
    .index("by_token", ["token"])
    .index("by_createdBy", ["createdBy"])
    .index("by_active", ["isActive"]),

  // Files storage metadata
  files: defineTable({
    storageId: v.id("_storage"),
    filename: v.string(),
    mimeType: v.string(),
    size: v.number(),
    uploadedBy: v.id("users"),
    uploadedAt: v.number(),
    refCount: v.number(), // Reference counting for dedup
    hash: v.optional(v.string()), // For file deduplication
    isPublic: v.optional(v.boolean()),
  })
    .index("by_uploadedBy", ["uploadedBy"])
    .index("by_hash", ["hash"]),

  // Documents (for e-sign)
  documents: defineTable({
    fileId: v.id("files"),
    title: v.string(),
    ownerId: v.id("users"),
    status: v.union(
      v.literal("draft"),
      v.literal("pending_signature"),
      v.literal("signed"),
      v.literal("finalized")
    ),
    originalHash: v.optional(v.string()),
    signedHash: v.optional(v.string()),
    signedFileId: v.optional(v.id("files")),
    signedAt: v.optional(v.number()),
    signedBy: v.optional(v.id("users")),
    signaturePlacements: v.optional(v.array(v.object({
      page: v.number(),
      x: v.number(),
      y: v.number(),
      width: v.number(),
      height: v.number(),
      type: v.union(v.literal("signature"), v.literal("date"), v.literal("name")),
      value: v.optional(v.string()),
    }))),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_status", ["status"]),

  // Learning items
  learningItems: defineTable({
    userId: v.id("users"),
    title: v.string(),
    description: v.optional(v.string()),
    type: v.union(v.literal("document"), v.literal("video"), v.literal("playlist")),
    // For documents
    fileId: v.optional(v.id("files")),
    totalPages: v.optional(v.number()),
    lastPage: v.optional(v.number()),
    // For videos/playlists
    youtubeUrl: v.optional(v.string()),
    youtubeVideoId: v.optional(v.string()),
    playlistId: v.optional(v.string()),
    lastTimestamp: v.optional(v.number()), // seconds
    videoDuration: v.optional(v.number()),
    // Playlist progress
    playlistProgress: v.optional(v.array(v.object({
      videoId: v.string(),
      lastTimestamp: v.number(),
      duration: v.number(),
      completed: v.boolean(),
    }))),
    // Common fields
    progressPercent: v.number(),
    targetDate: v.optional(v.number()),
    calendarEventId: v.optional(v.id("calendarEvents")),
    reminderSent: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_targetDate", ["targetDate"])
    .index("by_type", ["type"]),

  // Community posts
  communityPosts: defineTable({
    authorId: v.id("users"),
    content: v.string(),
    attachments: v.optional(v.array(v.object({
      type: v.union(v.literal("file"), v.literal("image"), v.literal("youtube")),
      fileId: v.optional(v.id("files")),
      youtubeUrl: v.optional(v.string()),
      youtubeVideoId: v.optional(v.string()),
    }))),
    likesCount: v.number(),
    commentsCount: v.number(),
    isDeleted: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_authorId", ["authorId"])
    .index("by_createdAt", ["createdAt"]),

  // Community post likes
  postLikes: defineTable({
    postId: v.id("communityPosts"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_postId", ["postId"])
    .index("by_userId", ["userId"])
    .index("by_postId_userId", ["postId", "userId"]),

  // Community comments
  postComments: defineTable({
    postId: v.id("communityPosts"),
    authorId: v.id("users"),
    content: v.string(),
    isDeleted: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_postId", ["postId"])
    .index("by_authorId", ["authorId"]),

  // Calendar events
  calendarEvents: defineTable({
    userId: v.id("users"),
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
    // References to domain objects
    learningItemId: v.optional(v.id("learningItems")),
    documentId: v.optional(v.id("documents")),
    todoId: v.optional(v.id("todos")),
    // Reminder settings
    reminderEnabled: v.optional(v.boolean()),
    reminderSentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_startDate", ["startDate"])
    .index("by_eventType", ["eventType"])
    .index("by_userId_startDate", ["userId", "startDate"]),

  // To-dos
  todos: defineTable({
    userId: v.id("users"),
    title: v.string(),
    description: v.optional(v.string()),
    completed: v.boolean(),
    dueDate: v.optional(v.number()),
    priority: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"))),
    parentId: v.optional(v.id("todos")), // For nested tasks
    order: v.number(), // For drag & drop ordering
    calendarEventId: v.optional(v.id("calendarEvents")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_parentId", ["parentId"])
    .index("by_dueDate", ["dueDate"])
    .index("by_userId_completed", ["userId", "completed"]),

  // Audit logs
  auditLogs: defineTable({
    userId: v.id("users"),
    action: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    metadata: v.optional(v.any()),
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_action", ["action"])
    .index("by_entityType", ["entityType"])
    .index("by_createdAt", ["createdAt"]),

  // Email queue for SendGrid
  emailQueue: defineTable({
    to: v.string(),
    subject: v.string(),
    body: v.string(),
    templateId: v.optional(v.string()),
    templateData: v.optional(v.any()),
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    scheduledFor: v.number(),
    sentAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_scheduledFor", ["scheduledFor"]),
});
