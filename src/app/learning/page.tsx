"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  BookOpen,
  Video,
  ListVideo,
  MoreVertical,
  Trash,
  Play,
  FileText,
  Calendar,
  Clock,
  CheckCircle,
  Circle,
  ExternalLink,
  Upload,
  Link as LinkIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import { formatDate, formatFileSize, getYouTubeVideoId, getYouTubePlaylistId } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import Link from "next/link";
import { Id } from "../../../convex/_generated/dataModel";

type LearningType = "document" | "video" | "playlist";

const typeConfig: Record<LearningType, { icon: any; label: string; color: string }> = {
  document: { icon: BookOpen, label: "Document", color: "#3b82f6" },
  video: { icon: Video, label: "Video", color: "#ef4444" },
  playlist: { icon: ListVideo, label: "Playlist", color: "#8b5cf6" },
};

export default function LearningPage() {
  const { token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | LearningType>("all");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addType, setAddType] = useState<LearningType>("document");
  const [uploading, setUploading] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    title: "",
    url: "",
    scheduledDate: "",
  });

  const learningItems = useQuery(
    api.learning.getLearningItems,
    token ? { token } : "skip"
  );

  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const createDocumentLearning = useMutation(api.learning.createDocumentLearning);
  const createVideoLearning = useMutation(api.learning.createVideoLearning);
  const createPlaylistLearning = useMutation(api.learning.createPlaylistLearning);
  const deleteLearningItem = useMutation(api.learning.deleteLearningItem);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;

    if (file.type !== "application/pdf") {
      toast.error("Only PDF files are supported");
      return;
    }

    setUploading(true);
    try {
      // Get upload URL
      const uploadUrl = await generateUploadUrl({ token });

      // Upload the file
      const result = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      const { storageId } = await result.json();

      // Save file reference
      const fileId = await saveFile({
        token,
        storageId,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });

      // Create learning item
      await createDocumentLearning({
        token,
        title: formData.title || file.name.replace(".pdf", ""),
        fileId: fileId as Id<"files">,
        scheduledDate: formData.scheduledDate ? new Date(formData.scheduledDate).getTime() : undefined,
        addToCalendar: !!formData.scheduledDate,
      });

      toast.success("Document added to learning!");
      setShowAddDialog(false);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || "Failed to upload document");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleAddVideo = async () => {
    if (!token || !formData.url) return;

    const videoId = getYouTubeVideoId(formData.url);
    if (!videoId) {
      toast.error("Invalid YouTube URL");
      return;
    }

    try {
      await createVideoLearning({
        token,
        title: formData.title || "YouTube Video",
        youtubeUrl: formData.url,
        scheduledDate: formData.scheduledDate ? new Date(formData.scheduledDate).getTime() : undefined,
        addToCalendar: !!formData.scheduledDate,
      });

      toast.success("Video added to learning!");
      setShowAddDialog(false);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || "Failed to add video");
    }
  };

  const handleAddPlaylist = async () => {
    if (!token || !formData.url) return;

    const playlistId = getYouTubePlaylistId(formData.url);
    if (!playlistId) {
      toast.error("Invalid YouTube Playlist URL");
      return;
    }

    try {
      await createPlaylistLearning({
        token,
        title: formData.title || "YouTube Playlist",
        youtubePlaylistUrl: formData.url,
        scheduledDate: formData.scheduledDate ? new Date(formData.scheduledDate).getTime() : undefined,
        addToCalendar: !!formData.scheduledDate,
      });

      toast.success("Playlist added to learning!");
      setShowAddDialog(false);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || "Failed to add playlist");
    }
  };

  const handleDelete = async (itemId: Id<"learningItems">) => {
    if (!token) return;

    try {
      await deleteLearningItem({ token, learningItemId: itemId });
      toast.success("Learning item deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete item");
    }
  };

  const resetForm = () => {
    setFormData({ title: "", url: "", scheduledDate: "" });
  };

  const filteredItems = learningItems?.filter((item: any) => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || item.type === typeFilter;
    return matchesSearch && matchesType;
  }) || [];

  const stats = {
    total: learningItems?.length || 0,
    completed: learningItems?.filter((item: any) => item.progressPercent >= 100).length || 0,
    inProgress: learningItems?.filter((item: any) => item.progressPercent > 0 && item.progressPercent < 100).length || 0,
  };

  if (!token) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonCard key={i} hasFooter />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Learning</h1>
          <p className="text-muted-foreground">
            Track your learning progress across documents and videos
          </p>
        </div>

        <Button onClick={() => setShowAddDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Learning
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-sm text-muted-foreground">Total Items</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-yellow-600">{stats.inProgress}</div>
            <p className="text-sm text-muted-foreground">In Progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-green-600">{stats.completed}</div>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="relative flex-1 w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search learning items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <Tabs value={typeFilter} onValueChange={(v) => setTypeFilter(v as any)}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="document">
              <BookOpen className="h-4 w-4 mr-1" />
              Docs
            </TabsTrigger>
            <TabsTrigger value="video">
              <Video className="h-4 w-4 mr-1" />
              Videos
            </TabsTrigger>
            <TabsTrigger value="playlist">
              <ListVideo className="h-4 w-4 mr-1" />
              Playlists
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Learning Grid */}
      <AnimatePresence mode="wait">
        {filteredItems.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-16"
          >
            <div className="h-24 w-24 rounded-full bg-muted flex items-center justify-center mb-4">
              <BookOpen className="h-10 w-10 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium mb-2">No learning items yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Add documents or videos to start learning
            </p>
            <Button onClick={() => setShowAddDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Learning
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {filteredItems.map((item: any, index: number) => {
              const TypeIcon = typeConfig[item.type as LearningType]?.icon || BookOpen;
              const isComplete = item.progressPercent >= 100;

              return (
                <motion.div
                  key={item._id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Card className="group hover:shadow-lg transition-shadow h-full flex flex-col">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className="h-10 w-10 rounded-xl flex items-center justify-center"
                            style={{
                              backgroundColor: typeConfig[item.type as LearningType]?.color + "20",
                              color: typeConfig[item.type as LearningType]?.color,
                            }}
                          >
                            <TypeIcon className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <CardTitle className="text-base truncate">
                              {item.title}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                              {typeConfig[item.type as LearningType]?.label}
                            </p>
                          </div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/learning/${item._id}`}>
                                <Play className="h-4 w-4 mr-2" />
                                Continue
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDelete(item._id)}
                            >
                              <Trash className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-end">
                      {/* Thumbnail/Preview */}
                      {item.type === "video" && item.youtubeUrl && (
                        <div className="aspect-video bg-muted rounded-lg mb-3 overflow-hidden">
                          <img
                            src={`https://img.youtube.com/vi/${getYouTubeVideoId(item.youtubeUrl)}/mqdefault.jpg`}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      {/* Progress */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Progress</span>
                          <span className="font-medium">
                            {isComplete ? (
                              <span className="text-green-600 flex items-center gap-1">
                                <CheckCircle className="h-4 w-4" />
                                Complete
                              </span>
                            ) : (
                              `${item.progressPercent}%`
                            )}
                          </span>
                        </div>
                        <Progress value={item.progressPercent} />
                      </div>

                      {/* Scheduled Date */}
                      {item.scheduledDate && (
                        <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {formatDate(item.scheduledDate)}
                        </div>
                      )}

                      {/* Action Button */}
                      <Link href={`/learning/${item._id}`} className="mt-3">
                        <Button variant="outline" size="sm" className="w-full">
                          <Play className="h-4 w-4 mr-2" />
                          {isComplete ? "Review" : "Continue"}
                        </Button>
                      </Link>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Learning Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Learning Item</DialogTitle>
            <DialogDescription>
              Add a document, video, or playlist to track your learning
            </DialogDescription>
          </DialogHeader>

          <Tabs value={addType} onValueChange={(v) => setAddType(v as LearningType)}>
            <TabsList className="w-full">
              <TabsTrigger value="document" className="flex-1">
                <BookOpen className="h-4 w-4 mr-2" />
                Document
              </TabsTrigger>
              <TabsTrigger value="video" className="flex-1">
                <Video className="h-4 w-4 mr-2" />
                Video
              </TabsTrigger>
              <TabsTrigger value="playlist" className="flex-1">
                <ListVideo className="h-4 w-4 mr-2" />
                Playlist
              </TabsTrigger>
            </TabsList>

            <div className="mt-4 space-y-4">
              <Input
                placeholder="Title (optional)"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />

              <TabsContent value="document" className="mt-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <Button
                  variant="outline"
                  className="w-full h-24 border-dashed"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="h-6 w-6" />
                    <span>{uploading ? "Uploading..." : "Click to upload PDF"}</span>
                  </div>
                </Button>
              </TabsContent>

              <TabsContent value="video" className="mt-0">
                <Input
                  placeholder="YouTube Video URL"
                  value={formData.url}
                  onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                />
              </TabsContent>

              <TabsContent value="playlist" className="mt-0">
                <Input
                  placeholder="YouTube Playlist URL"
                  value={formData.url}
                  onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                />
              </TabsContent>

              <div>
                <label className="text-sm text-muted-foreground">
                  Schedule for (optional)
                </label>
                <Input
                  type="date"
                  value={formData.scheduledDate}
                  onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                  className="mt-1"
                />
              </div>

              {addType !== "document" && (
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setShowAddDialog(false)}>
                    Cancel
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={addType === "video" ? handleAddVideo : handleAddPlaylist}
                    disabled={!formData.url}
                  >
                    Add {addType === "video" ? "Video" : "Playlist"}
                  </Button>
                </div>
              )}
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}
