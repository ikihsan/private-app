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

// Get community posts
export const getPosts = query({
  args: {
    token: v.string(),
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await getAuthenticatedUser(ctx, args.token);

    const limit = args.limit || 20;

    const posts = await ctx.db
      .query("communityPosts")
      .withIndex("by_createdAt")
      .filter((q: any) => q.neq(q.field("isDeleted"), true))
      .order("desc")
      .take(limit);

    // Enrich with author and attachment info
    const enrichedPosts = await Promise.all(
      posts.map(async (post: any) => {
        const author = await ctx.db.get(post.authorId) as any;

        // Process attachments
        const attachments = await Promise.all(
          (post.attachments || []).map(async (att: any) => {
            if (att.fileId) {
              const file = await ctx.db.get(att.fileId) as any;
              if (file && "storageId" in file) {
                const url = await ctx.storage.getUrl(file.storageId);
                return { ...att, file: { ...file, url } };
              }
            }
            return att;
          })
        );

        return {
          ...post,
          author: author && "name" in author ? { _id: author._id, name: author.name, avatarUrl: author.avatarUrl } : null,
          attachments,
        };
      })
    );

    return enrichedPosts;
  },
});

// Get single post
export const getPost = query({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const post = await ctx.db.get(args.postId);
    if (!post || post.isDeleted) {
      return null;
    }

    const author = await ctx.db.get(post.authorId) as any;

    // Check if user liked
    const like = await ctx.db
      .query("postLikes")
      .withIndex("by_postId_userId", (q: any) =>
        q.eq("postId", args.postId).eq("userId", user._id)
      )
      .first();

    // Get comments
    const comments = await ctx.db
      .query("postComments")
      .withIndex("by_postId", (q: any) => q.eq("postId", args.postId))
      .filter((q: any) => q.neq(q.field("isDeleted"), true))
      .order("asc")
      .collect();

    const enrichedComments = await Promise.all(
      comments.map(async (comment: any) => {
        const commentAuthor = await ctx.db.get(comment.authorId) as any;
        return {
          ...comment,
          author: commentAuthor && "name" in commentAuthor
            ? { _id: commentAuthor._id, name: commentAuthor.name, avatarUrl: commentAuthor.avatarUrl }
            : null,
        };
      })
    );

    // Process attachments
    const attachments = await Promise.all(
      (post.attachments || []).map(async (att: any) => {
        if (att.fileId) {
          const file = await ctx.db.get(att.fileId) as any;
          if (file && "storageId" in file) {
            const url = await ctx.storage.getUrl(file.storageId);
            return { ...att, file: { ...file, url } };
          }
        }
        return att;
      })
    );

    return {
      ...post,
      author: author ? { _id: author._id, name: author.name, avatarUrl: author.avatarUrl } : null,
      attachments,
      comments: enrichedComments,
      isLiked: !!like,
    };
  },
});

// Create post
export const createPost = mutation({
  args: {
    token: v.string(),
    content: v.string(),
    attachments: v.optional(v.array(v.object({
      type: v.union(v.literal("file"), v.literal("image"), v.literal("youtube")),
      fileId: v.optional(v.id("files")),
      youtubeUrl: v.optional(v.string()),
      youtubeVideoId: v.optional(v.string()),
    }))),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot create posts");
    }

    // Increment file references
    if (args.attachments) {
      for (const att of args.attachments) {
        if (att.fileId) {
          const file = await ctx.db.get(att.fileId);
          if (file) {
            await ctx.db.patch(att.fileId, { refCount: file.refCount + 1 });
          }
        }
      }
    }

    const postId = await ctx.db.insert("communityPosts", {
      authorId: user._id,
      content: args.content,
      attachments: args.attachments,
      likesCount: 0,
      commentsCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    return postId;
  },
});

// Update post
export const updatePost = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const post = await ctx.db.get(args.postId);
    if (!post || post.authorId !== user._id) {
      throw new Error("Post not found or access denied");
    }

    await ctx.db.patch(args.postId, {
      content: args.content,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Delete post
export const deletePost = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const post = await ctx.db.get(args.postId);
    if (!post) {
      throw new Error("Post not found");
    }

    // Check access
    if (post.authorId !== user._id && user.role !== "admin") {
      throw new Error("Access denied");
    }

    // Decrement file references
    if (post.attachments) {
      for (const att of post.attachments) {
        if (att.fileId) {
          const file = await ctx.db.get(att.fileId);
          if (file && file.refCount > 1) {
            await ctx.db.patch(att.fileId, { refCount: file.refCount - 1 });
          }
        }
      }
    }

    await ctx.db.patch(args.postId, {
      isDeleted: true,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Like post
export const likePost = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot like posts");
    }

    const existingLike = await ctx.db
      .query("postLikes")
      .withIndex("by_postId_userId", (q: any) =>
        q.eq("postId", args.postId).eq("userId", user._id)
      )
      .first();

    if (existingLike) {
      return { success: true, alreadyLiked: true };
    }

    await ctx.db.insert("postLikes", {
      postId: args.postId,
      userId: user._id,
      createdAt: Date.now(),
    });

    const post = await ctx.db.get(args.postId);
    if (post) {
      await ctx.db.patch(args.postId, {
        likesCount: post.likesCount + 1,
      });
    }

    return { success: true };
  },
});

// Unlike post
export const unlikePost = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const like = await ctx.db
      .query("postLikes")
      .withIndex("by_postId_userId", (q: any) =>
        q.eq("postId", args.postId).eq("userId", user._id)
      )
      .first();

    if (!like) {
      return { success: true };
    }

    await ctx.db.delete(like._id);

    const post = await ctx.db.get(args.postId);
    if (post && post.likesCount > 0) {
      await ctx.db.patch(args.postId, {
        likesCount: post.likesCount - 1,
      });
    }

    return { success: true };
  },
});

// Add comment
export const addComment = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot comment");
    }

    const post = await ctx.db.get(args.postId);
    if (!post || post.isDeleted) {
      throw new Error("Post not found");
    }

    const commentId = await ctx.db.insert("postComments", {
      postId: args.postId,
      authorId: user._id,
      content: args.content,
      createdAt: Date.now(),
    });

    await ctx.db.patch(args.postId, {
      commentsCount: post.commentsCount + 1,
    });

    return commentId;
  },
});

// Delete comment
export const deleteComment = mutation({
  args: {
    token: v.string(),
    commentId: v.id("postComments"),
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx, args.token);

    const comment = await ctx.db.get(args.commentId);
    if (!comment) {
      throw new Error("Comment not found");
    }

    if (comment.authorId !== user._id && user.role !== "admin") {
      throw new Error("Access denied");
    }

    await ctx.db.patch(args.commentId, { isDeleted: true });

    const post = await ctx.db.get(comment.postId);
    if (post && post.commentsCount > 0) {
      await ctx.db.patch(comment.postId, {
        commentsCount: post.commentsCount - 1,
      });
    }

    return { success: true };
  },
});

// Add file from community post to learning
export const addToLearning = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
    attachmentIndex: v.number(),
    title: v.string(),
    targetDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot add to learning");
    }

    const post = await ctx.db.get(args.postId);
    if (!post || post.isDeleted || !post.attachments) {
      throw new Error("Post not found");
    }

    const attachment = post.attachments[args.attachmentIndex];
    if (!attachment) {
      throw new Error("Attachment not found");
    }

    if (attachment.type === "youtube" && attachment.youtubeVideoId) {
      // Create video learning item
      const itemId = await ctx.db.insert("learningItems", {
        userId: user._id,
        title: args.title,
        type: "video",
        youtubeUrl: attachment.youtubeUrl,
        youtubeVideoId: attachment.youtubeVideoId,
        lastTimestamp: 0,
        progressPercent: 0,
        targetDate: args.targetDate,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      return { itemId, type: "video" };
    } else if (attachment.fileId) {
      // Create document learning item
      const file = await ctx.db.get(attachment.fileId);
      if (!file) {
        throw new Error("File not found");
      }

      // Increment reference
      await ctx.db.patch(attachment.fileId, { refCount: file.refCount + 1 });

      const itemId = await ctx.db.insert("learningItems", {
        userId: user._id,
        title: args.title,
        type: "document",
        fileId: attachment.fileId,
        totalPages: 1, // Will be updated when opened
        lastPage: 1,
        progressPercent: 0,
        targetDate: args.targetDate,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      return { itemId, type: "document" };
    }

    throw new Error("Invalid attachment");
  },
});

// Add file from community post to e-sign
export const addToESign = mutation({
  args: {
    token: v.string(),
    postId: v.id("communityPosts"),
    attachmentIndex: v.number(),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const { user, session } = await getAuthenticatedUser(ctx, args.token);

    if (session.isGuest) {
      throw new Error("Guests cannot add to e-sign");
    }

    const post = await ctx.db.get(args.postId);
    if (!post || post.isDeleted || !post.attachments) {
      throw new Error("Post not found");
    }

    const attachment = post.attachments[args.attachmentIndex];
    if (!attachment || !attachment.fileId) {
      throw new Error("File attachment not found");
    }

    const file = await ctx.db.get(attachment.fileId);
    if (!file) {
      throw new Error("File not found");
    }

    // Increment reference
    await ctx.db.patch(attachment.fileId, { refCount: file.refCount + 1 });

    const documentId = await ctx.db.insert("documents", {
      fileId: attachment.fileId,
      title: args.title,
      ownerId: user._id,
      status: "draft",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    return { documentId };
  },
});
