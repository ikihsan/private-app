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

// Generate upload URL
export const generateUploadUrl = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await getAuthenticatedUser(ctx, args.token);
    return await ctx.storage.generateUploadUrl();
  },
});

// Save file metadata after upload
export const saveFile = mutation({
  args: {
    token: v.string(),
    storageId: v.id("_storage"),
    filename: v.string(),
    mimeType: v.string(),
    size: v.number(),
    hash: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    // Check for duplicate by hash
    if (args.hash) {
      const existingFile = await ctx.db
        .query("files")
        .withIndex("by_hash", (q: any) => q.eq("hash", args.hash))
        .first();

      if (existingFile) {
        // Increment reference count
        await ctx.db.patch(existingFile._id, {
          refCount: existingFile.refCount + 1,
        });
        return existingFile._id;
      }
    }

    const fileId = await ctx.db.insert("files", {
      storageId: args.storageId,
      filename: args.filename,
      mimeType: args.mimeType,
      size: args.size,
      uploadedBy: user._id,
      uploadedAt: Date.now(),
      refCount: 1,
      hash: args.hash,
    });

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "file_uploaded",
      entityType: "file",
      entityId: fileId,
      metadata: { filename: args.filename, size: args.size },
      createdAt: Date.now(),
    });

    return fileId;
  },
});

// Get file URL
export const getFileUrl = query({
  args: {
    token: v.string(),
    fileId: v.id("files"),
  },
  handler: async (ctx, args) => {
    await getAuthenticatedUser(ctx, args.token);

    const file = await ctx.db.get(args.fileId);
    if (!file) return null;

    const url = await ctx.storage.getUrl(file.storageId);
    return { url, ...file };
  },
});

// Get user's files
export const getUserFiles = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const files = await ctx.db
      .query("files")
      .withIndex("by_uploadedBy", (q: any) => q.eq("uploadedBy", user._id))
      .order("desc")
      .collect();

    return files;
  },
});

// Delete file
export const deleteFile = mutation({
  args: {
    token: v.string(),
    fileId: v.id("files"),
    force: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const file = await ctx.db.get(args.fileId);
    if (!file) {
      throw new Error("File not found");
    }

    // Check ownership or admin
    if (file.uploadedBy !== user._id && user.role !== "admin") {
      throw new Error("Access denied");
    }

    // Check references
    if (file.refCount > 1 && !args.force) {
      throw new Error(`File has ${file.refCount - 1} other references. Use force to delete.`);
    }

    // Delete from storage
    await ctx.storage.delete(file.storageId);

    // Delete metadata
    await ctx.db.delete(args.fileId);

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "file_deleted",
      entityType: "file",
      entityId: args.fileId,
      metadata: { filename: file.filename },
      createdAt: Date.now(),
    });

    return { success: true };
  },
});

// Increment file reference
export const incrementFileRef = mutation({
  args: {
    token: v.string(),
    fileId: v.id("files"),
  },
  handler: async (ctx, args) => {
    await getAuthenticatedUser(ctx, args.token);

    const file = await ctx.db.get(args.fileId);
    if (!file) {
      throw new Error("File not found");
    }

    await ctx.db.patch(args.fileId, {
      refCount: file.refCount + 1,
    });

    return { success: true };
  },
});

// Decrement file reference
export const decrementFileRef = mutation({
  args: {
    token: v.string(),
    fileId: v.id("files"),
  },
  handler: async (ctx, args) => {
    await getAuthenticatedUser(ctx, args.token);

    const file = await ctx.db.get(args.fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.refCount <= 1) {
      // Delete file when no references
      await ctx.storage.delete(file.storageId);
      await ctx.db.delete(args.fileId);
    } else {
      await ctx.db.patch(args.fileId, {
        refCount: file.refCount - 1,
      });
    }

    return { success: true };
  },
});
