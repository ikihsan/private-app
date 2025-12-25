"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  Heart,
  MessageCircle,
  Share,
  MoreVertical,
  Trash,
  Edit2,
  Image,
  Video,
  FileText,
  BookOpen,
  PenTool,
  Send,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/convex";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import { Id } from "../../../convex/_generated/dataModel";

interface Attachment {
  type: "image" | "video" | "document" | "link";
  url: string;
  name?: string;
}

export default function CommunityPage() {
  const { token, user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [newComment, setNewComment] = useState("");

  const [formData, setFormData] = useState({
    content: "",
    attachments: [] as Attachment[],
  });

  const posts = useQuery(
    api.community.getPosts,
    token ? { token, limit: 50 } : "skip"
  );

  const createPost = useMutation(api.community.createPost);
  const deletePost = useMutation(api.community.deletePost);
  const likePost = useMutation(api.community.likePost);
  const unlikePost = useMutation(api.community.unlikePost);
  const addComment = useMutation(api.community.addComment);
  const deleteComment = useMutation(api.community.deleteComment);
  const addToLearning = useMutation(api.community.addToLearning);
  const addToESign = useMutation(api.community.addToESign);

  const handleCreatePost = async () => {
    if (!token || !formData.content.trim()) return;

    try {
      await createPost({
        token,
        content: formData.content,
        attachments: formData.attachments,
      });

      toast.success("Post created!");
      setShowCreateDialog(false);
      setFormData({ content: "", attachments: [] });
    } catch (error: any) {
      toast.error(error.message || "Failed to create post");
    }
  };

  const handleDelete = async (postId: Id<"communityPosts">) => {
    if (!token) return;

    try {
      await deletePost({ token, postId });
      toast.success("Post deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete post");
    }
  };

  const handleLike = async (postId: Id<"communityPosts">, isLiked: boolean) => {
    if (!token) return;

    try {
      if (isLiked) {
        await unlikePost({ token, postId });
      } else {
        await likePost({ token, postId });
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to update like");
    }
  };

  const handleAddComment = async (postId: Id<"communityPosts">) => {
    if (!token || !newComment.trim()) return;

    try {
      await addComment({
        token,
        postId,
        content: newComment,
      });

      setNewComment("");
      toast.success("Comment added!");
    } catch (error: any) {
      toast.error(error.message || "Failed to add comment");
    }
  };

  const handleDeleteComment = async (postId: Id<"communityPosts">, commentId: string) => {
    if (!token) return;

    try {
      await deleteComment({ token, postId, commentId });
      toast.success("Comment deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete comment");
    }
  };

  const handleAddToLearning = async (postId: Id<"communityPosts">, attachmentIndex: number) => {
    if (!token) return;

    try {
      await addToLearning({ token, postId, attachmentIndex });
      toast.success("Added to learning!");
    } catch (error: any) {
      toast.error(error.message || "Failed to add to learning");
    }
  };

  const handleAddToESign = async (postId: Id<"communityPosts">, attachmentIndex: number) => {
    if (!token) return;

    try {
      await addToESign({ token, postId, attachmentIndex });
      toast.success("Added for e-signing!");
    } catch (error: any) {
      toast.error(error.message || "Failed to add for e-signing");
    }
  };

  const filteredPosts = posts?.filter((post: any) =>
    post.content.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  if (!token) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} hasHeader hasFooter />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Community</h1>
          <p className="text-muted-foreground">
            Share and discover resources with your community
          </p>
        </div>

        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Post
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search posts..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Posts */}
      <AnimatePresence mode="popLayout">
        {filteredPosts.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-16"
          >
            <div className="h-24 w-24 rounded-full bg-muted flex items-center justify-center mb-4">
              <MessageCircle className="h-10 w-10 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium mb-2">No posts yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Be the first to share something with the community
            </p>
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create Post
            </Button>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {filteredPosts.map((post: any, index: number) => (
              <motion.div
                key={post._id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarImage src={post.author?.avatarUrl} />
                          <AvatarFallback>
                            {post.author?.name?.charAt(0) || "U"}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium">
                            {post.author?.name || "Anonymous"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(post._creationTime)}
                          </p>
                        </div>
                      </div>
                      {post.authorId === user?._id && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDelete(post._id)}
                            >
                              <Trash className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {/* Content */}
                    <p className="whitespace-pre-wrap mb-4">{post.content}</p>

                    {/* Attachments */}
                    {post.attachments && post.attachments.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        {post.attachments.map((attachment: Attachment, i: number) => (
                          <div
                            key={i}
                            className="relative group rounded-xl overflow-hidden bg-muted"
                          >
                            {attachment.type === "image" && (
                              <img
                                src={attachment.url}
                                alt=""
                                className="w-full h-48 object-cover"
                              />
                            )}
                            {attachment.type === "video" && (
                              <div className="w-full h-48 flex items-center justify-center">
                                <Video className="h-8 w-8 text-muted-foreground" />
                              </div>
                            )}
                            {attachment.type === "document" && (
                              <div className="w-full h-48 flex flex-col items-center justify-center">
                                <FileText className="h-8 w-8 text-muted-foreground mb-2" />
                                <span className="text-sm text-muted-foreground truncate px-4">
                                  {attachment.name}
                                </span>
                              </div>
                            )}

                            {/* Actions overlay */}
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                              {attachment.type === "document" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleAddToLearning(post._id, i)}
                                  >
                                    <BookOpen className="h-4 w-4 mr-1" />
                                    Learn
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleAddToESign(post._id, i)}
                                  >
                                    <PenTool className="h-4 w-4 mr-1" />
                                    Sign
                                  </Button>
                                </>
                              )}
                              {attachment.type === "video" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleAddToLearning(post._id, i)}
                                >
                                  <BookOpen className="h-4 w-4 mr-1" />
                                  Learn
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-4 pt-3 border-t">
                      <button
                        onClick={() => handleLike(post._id, post.isLiked)}
                        className={`flex items-center gap-1 text-sm transition-colors ${
                          post.isLiked
                            ? "text-red-500"
                            : "text-muted-foreground hover:text-red-500"
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${post.isLiked ? "fill-current" : ""}`}
                        />
                        <span>{post.likesCount || 0}</span>
                      </button>

                      <button
                        onClick={() =>
                          setExpandedPost(
                            expandedPost === post._id ? null : post._id
                          )
                        }
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>{post.comments?.length || 0}</span>
                      </button>
                    </div>

                    {/* Comments */}
                    <AnimatePresence>
                      {expandedPost === post._id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="mt-4 pt-4 border-t space-y-4 overflow-hidden"
                        >
                          {/* Comment input */}
                          <div className="flex gap-2">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={user?.avatarUrl} />
                              <AvatarFallback>
                                {user?.name?.charAt(0) || "U"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 flex gap-2">
                              <Input
                                placeholder="Write a comment..."
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    handleAddComment(post._id);
                                  }
                                }}
                                className="flex-1"
                              />
                              <Button
                                size="icon"
                                onClick={() => handleAddComment(post._id)}
                                disabled={!newComment.trim()}
                              >
                                <Send className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          {/* Comments list */}
                          {post.comments?.map((comment: any) => (
                            <div
                              key={comment.id}
                              className="flex gap-2 group"
                            >
                              <Avatar className="h-8 w-8">
                                <AvatarImage src={comment.author?.avatarUrl} />
                                <AvatarFallback>
                                  {comment.author?.name?.charAt(0) || "U"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 bg-muted rounded-xl p-3">
                                <div className="flex items-center justify-between">
                                  <p className="text-sm font-medium">
                                    {comment.author?.name || "Anonymous"}
                                  </p>
                                  {comment.authorId === user?._id && (
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="h-6 w-6 opacity-0 group-hover:opacity-100"
                                      onClick={() =>
                                        handleDeleteComment(post._id, comment.id)
                                      }
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  )}
                                </div>
                                <p className="text-sm">{comment.content}</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {formatDateTime(comment.createdAt)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </AnimatePresence>

      {/* Create Post Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Post</DialogTitle>
            <DialogDescription>
              Share something with the community
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <textarea
              placeholder="What's on your mind?"
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              className="w-full min-h-[120px] p-3 rounded-xl border bg-background resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            />

            {/* Attachments preview */}
            {formData.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.attachments.map((attachment, i) => (
                  <div
                    key={i}
                    className="relative group bg-muted rounded-lg p-2 pr-8"
                  >
                    <span className="text-sm">{attachment.name || attachment.url}</span>
                    <button
                      onClick={() =>
                        setFormData({
                          ...formData,
                          attachments: formData.attachments.filter((_, idx) => idx !== i),
                        })
                      }
                      className="absolute top-1 right-1 p-1 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Attachment buttons */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = prompt("Enter image URL:");
                  if (url) {
                    setFormData({
                      ...formData,
                      attachments: [
                        ...formData.attachments,
                        { type: "image", url },
                      ],
                    });
                  }
                }}
              >
                <Image className="h-4 w-4 mr-2" />
                Image
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = prompt("Enter video URL (YouTube):");
                  if (url) {
                    setFormData({
                      ...formData,
                      attachments: [
                        ...formData.attachments,
                        { type: "video", url },
                      ],
                    });
                  }
                }}
              >
                <Video className="h-4 w-4 mr-2" />
                Video
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = prompt("Enter document URL:");
                  const name = prompt("Enter document name:");
                  if (url) {
                    setFormData({
                      ...formData,
                      attachments: [
                        ...formData.attachments,
                        { type: "document", url, name: name || "Document" },
                      ],
                    });
                  }
                }}
              >
                <FileText className="h-4 w-4 mr-2" />
                Document
              </Button>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowCreateDialog(false)}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={handleCreatePost}
                disabled={!formData.content.trim()}
              >
                Post
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
