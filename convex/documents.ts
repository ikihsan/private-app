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

// Get user's documents
export const getDocuments = query({
  args: {
    token: v.string(),
    status: v.optional(v.union(
      v.literal("draft"),
      v.literal("pending_signature"),
      v.literal("signed"),
      v.literal("finalized")
    )),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    let query = ctx.db
      .query("documents")
      .withIndex("by_ownerId", (q: any) => q.eq("ownerId", user._id));

    if (args.status) {
      query = query.filter((q: any) => q.eq(q.field("status"), args.status));
    }

    const documents = await query.order("desc").collect();

    // Fetch file info
    const enrichedDocs = await Promise.all(
      documents.map(async (doc: any) => {
        const file = await ctx.db.get(doc.fileId);
        let signedFile = null;
        if (doc.signedFileId) {
          signedFile = await ctx.db.get(doc.signedFileId);
        }
        return { ...doc, file, signedFile };
      })
    );

    return enrichedDocs;
  },
});

// Get single document
export const getDocument = query({
  args: {
    token: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const document = await ctx.db.get(args.documentId);
    if (!document || document.ownerId !== user._id) {
      return null;
    }

    const file = await ctx.db.get(document.fileId);
    const fileUrl = file ? await ctx.storage.getUrl(file.storageId) : null;

    let signedFile = null;
    let signedFileUrl = null;
    if (document.signedFileId) {
      signedFile = await ctx.db.get(document.signedFileId);
      if (signedFile) {
        signedFileUrl = await ctx.storage.getUrl(signedFile.storageId);
      }
    }

    return {
      ...document,
      file: file ? { ...file, url: fileUrl } : null,
      signedFile: signedFile ? { ...signedFile, url: signedFileUrl } : null,
    };
  },
});

// Create document
export const createDocument = mutation({
  args: {
    token: v.string(),
    fileId: v.id("files"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const documentId = await ctx.db.insert("documents", {
      fileId: args.fileId,
      title: args.title,
      ownerId: user._id,
      status: "draft",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "document_created",
      entityType: "document",
      entityId: documentId,
      metadata: { title: args.title },
      createdAt: Date.now(),
    });

    return documentId;
  },
});

// Update document title
export const updateDocumentTitle = mutation({
  args: {
    token: v.string(),
    documentId: v.id("documents"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const document = await ctx.db.get(args.documentId);
    if (!document || document.ownerId !== user._id) {
      throw new Error("Document not found");
    }

    if (document.status === "finalized") {
      throw new Error("Cannot modify finalized document");
    }

    await ctx.db.patch(args.documentId, {
      title: args.title,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Save signature placements
export const saveSignaturePlacements = mutation({
  args: {
    token: v.string(),
    documentId: v.id("documents"),
    placements: v.array(v.object({
      page: v.number(),
      x: v.number(),
      y: v.number(),
      width: v.number(),
      height: v.number(),
      type: v.union(v.literal("signature"), v.literal("date"), v.literal("name")),
      value: v.optional(v.string()),
    })),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const document = await ctx.db.get(args.documentId);
    if (!document || document.ownerId !== user._id) {
      throw new Error("Document not found");
    }

    if (document.status === "finalized") {
      throw new Error("Cannot modify finalized document");
    }

    await ctx.db.patch(args.documentId, {
      signaturePlacements: args.placements,
      status: "pending_signature",
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Sign document
export const signDocument = mutation({
  args: {
    token: v.string(),
    documentId: v.id("documents"),
    signedStorageId: v.id("_storage"),
    originalHash: v.string(),
    signedHash: v.string(),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    const document = await ctx.db.get(args.documentId);
    if (!document || document.ownerId !== user._id) {
      throw new Error("Document not found");
    }

    if (document.status === "finalized") {
      throw new Error("Document already finalized");
    }

    const originalFile = await ctx.db.get(document.fileId);
    if (!originalFile) {
      throw new Error("Original file not found");
    }

    // Create signed file record
    const signedFileId = await ctx.db.insert("files", {
      storageId: args.signedStorageId,
      filename: `signed_${originalFile.filename}`,
      mimeType: "application/pdf",
      size: 0, // Will be updated
      uploadedBy: user._id,
      uploadedAt: Date.now(),
      refCount: 1,
    });

    // Update document
    await ctx.db.patch(args.documentId, {
      status: session.isGuest ? "signed" : "finalized",
      originalHash: args.originalHash,
      signedHash: args.signedHash,
      signedFileId,
      signedAt: Date.now(),
      signedBy: user._id,
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "document_signed",
      entityType: "document",
      entityId: args.documentId,
      metadata: {
        originalHash: args.originalHash,
        signedHash: args.signedHash,
        isGuest: session.isGuest,
      },
      createdAt: Date.now(),
    });

    return { success: true, signedFileId };
  },
});

// Delete document
export const deleteDocument = mutation({
  args: {
    token: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const document = await ctx.db.get(args.documentId);
    if (!document || document.ownerId !== user._id) {
      throw new Error("Document not found");
    }

    // Delete associated calendar events
    const events = await ctx.db
      .query("calendarEvents")
      .filter((q: any) => q.eq(q.field("documentId"), args.documentId))
      .collect();

    for (const event of events) {
      await ctx.db.delete(event._id);
    }

    await ctx.db.delete(args.documentId);

    await ctx.db.insert("auditLogs", {
      userId: user._id,
      action: "document_deleted",
      entityType: "document",
      entityId: args.documentId,
      metadata: { title: document.title },
      createdAt: Date.now(),
    });

    return { success: true };
  },
});

// Get demo signature for guests
export const getDemoSignature = query({
  args: {},
  handler: async () => {
    // SVG demo signature
    return {
      signatureData: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60" viewBox="0 0 200 60">
        <text x="10" y="35" font-family="cursive" font-size="24" fill="#666">
          Guest Demo
        </text>
        <text x="10" y="55" font-family="sans-serif" font-size="10" fill="#999">
          (Demo Signature)
        </text>
      </svg>`,
      signatureType: "text",
      isDemo: true,
    };
  },
});
