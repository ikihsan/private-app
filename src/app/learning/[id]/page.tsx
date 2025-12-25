"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Document, Page, pdfjs } from "react-pdf";
import {
  ArrowLeft,
  BookOpen,
  Video,
  ListVideo,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Check,
  Clock,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/convex";
import { useDocumentViewerStore } from "@/lib/store";
import { formatDate, getYouTubeVideoId, getYouTubePlaylistId } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import toast from "react-hot-toast";
import Link from "next/link";
import { Id } from "../../../../convex/_generated/dataModel";

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type LearningType = "document" | "video" | "playlist";

export default function LearningItemPage() {
  const params = useParams();
  const router = useRouter();
  const { token } = useAuth();
  const itemId = params.id as Id<"learningItems">;

  const { zoom, setZoom, currentPage, setCurrentPage } = useDocumentViewerStore();
  const [numPages, setNumPages] = useState(0);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const playerRef = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const progressUpdateRef = useRef<NodeJS.Timeout | null>(null);

  const learningItem = useQuery(
    api.learning.getLearningItem,
    token && itemId ? { token, learningItemId: itemId } : "skip"
  );

  const fileUrl = useQuery(
    api.files.getFileUrl,
    token && learningItem?.fileId ? { token, fileId: learningItem.fileId } : "skip"
  );

  const updateDocumentProgress = useMutation(api.learning.updateDocumentProgress);
  const updateVideoProgress = useMutation(api.learning.updateVideoProgress);
  const updatePlaylistProgress = useMutation(api.learning.updatePlaylistProgress);

  useEffect(() => {
    if (fileUrl) {
      setPdfUrl(fileUrl);
    }
  }, [fileUrl]);

  // Update document progress when page changes
  useEffect(() => {
    if (!token || !itemId || learningItem?.type !== "document" || numPages === 0) return;

    const updateProgress = async () => {
      try {
        await updateDocumentProgress({
          token,
          learningItemId: itemId,
          currentPage,
          totalPages: numPages,
        });
      } catch (error) {
        console.error("Failed to update progress:", error);
      }
    };

    updateProgress();
  }, [currentPage, numPages, token, itemId, learningItem?.type, updateDocumentProgress]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);

    // Restore last page
    if (learningItem?.currentPage) {
      setCurrentPage(learningItem.currentPage);
    }
  };

  const handlePageChange = (delta: number) => {
    const newPage = currentPage + delta;
    if (newPage >= 1 && newPage <= numPages) {
      setCurrentPage(newPage);
    }
  };

  const handleZoomIn = () => setZoom(Math.min(zoom + 0.25, 3));
  const handleZoomOut = () => setZoom(Math.max(zoom - 0.25, 0.5));

  // YouTube player state message handler
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === "string") {
        try {
          const data = JSON.parse(event.data);
          if (data.event === "onStateChange") {
            setIsPlaying(data.info === 1);
            
            // Update progress when video ends
            if (data.info === 0 && token && itemId) {
              if (learningItem?.type === "video") {
                updateVideoProgress({
                  token,
                  learningItemId: itemId,
                  currentTime: 0,
                  duration: learningItem.duration || 100,
                  completed: true,
                });
              } else if (learningItem?.type === "playlist") {
                const newIndex = currentVideoIndex + 1;
                const playlistLength = learningItem.playlistLength || 1;
                
                if (newIndex < playlistLength) {
                  setCurrentVideoIndex(newIndex);
                }
                
                updatePlaylistProgress({
                  token,
                  learningItemId: itemId,
                  currentVideoIndex: Math.min(newIndex, playlistLength - 1),
                  totalVideos: playlistLength,
                });
              }
            }
          }
        } catch (e) {
          // Not a JSON message, ignore
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [token, itemId, learningItem, currentVideoIndex, updateVideoProgress, updatePlaylistProgress]);

  // Periodic progress update for video
  useEffect(() => {
    if (isPlaying && learningItem?.type === "video" && token && itemId) {
      progressUpdateRef.current = setInterval(() => {
        // Approximate progress update (since we can't directly access iframe player time)
        // In a real implementation, you'd use YouTube IFrame API
      }, 30000);
    }

    return () => {
      if (progressUpdateRef.current) {
        clearInterval(progressUpdateRef.current);
      }
    };
  }, [isPlaying, learningItem?.type, token, itemId]);

  if (!token || !itemId) {
    return (
      <div className="h-full flex items-center justify-center">
        <Skeleton className="h-[600px] w-full max-w-4xl" />
      </div>
    );
  }

  if (!learningItem) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const getVideoId = () => {
    if (learningItem.type === "video" && learningItem.youtubeUrl) {
      return getYouTubeVideoId(learningItem.youtubeUrl);
    }
    return null;
  };

  const getPlaylistId = () => {
    if (learningItem.type === "playlist" && learningItem.youtubePlaylistUrl) {
      return getYouTubePlaylistId(learningItem.youtubePlaylistUrl);
    }
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between p-4 border-b bg-card">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/learning">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-semibold">{learningItem.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="secondary">
                {learningItem.type === "document" && <BookOpen className="h-3 w-3 mr-1" />}
                {learningItem.type === "video" && <Video className="h-3 w-3 mr-1" />}
                {learningItem.type === "playlist" && <ListVideo className="h-3 w-3 mr-1" />}
                {learningItem.type}
              </Badge>
              <Badge
                variant={learningItem.progressPercent >= 100 ? "default" : "secondary"}
                className={learningItem.progressPercent >= 100 ? "bg-green-600" : ""}
              >
                {learningItem.progressPercent >= 100 ? (
                  <>
                    <Check className="h-3 w-3 mr-1" />
                    Complete
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3 mr-1" />
                    {learningItem.progressPercent}%
                  </>
                )}
              </Badge>
            </div>
          </div>
        </div>

        {learningItem.type === "document" && (
          <div className="flex items-center gap-2">
            {/* Zoom Controls */}
            <div className="hidden sm:flex items-center gap-1 border rounded-lg p-1">
              <Button variant="ghost" size="icon-sm" onClick={handleZoomOut}>
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-sm w-12 text-center">{Math.round(zoom * 100)}%</span>
              <Button variant="ghost" size="icon-sm" onClick={handleZoomIn}>
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>

            {/* Page Navigation */}
            <div className="flex items-center gap-1 border rounded-lg p-1">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => handlePageChange(-1)}
                disabled={currentPage <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm w-16 text-center">
                {currentPage} / {numPages || "?"}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => handlePageChange(1)}
                disabled={currentPage >= numPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {learningItem.type === "playlist" && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              Video {currentVideoIndex + 1} of {learningItem.playlistLength || "?"}
            </span>
          </div>
        )}
      </header>

      {/* Content */}
      <div className="flex-1 overflow-auto bg-muted/50">
        {/* Document Viewer */}
        {learningItem.type === "document" && (
          <div className="flex justify-center p-4">
            <div
              className="bg-white shadow-lg"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "top center",
              }}
            >
              {loading && (
                <div className="h-[800px] w-[600px] flex items-center justify-center">
                  <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
                </div>
              )}

              {pdfUrl && (
                <Document
                  file={pdfUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={
                    <div className="h-[800px] w-[600px] flex items-center justify-center">
                      <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
                    </div>
                  }
                >
                  <Page
                    pageNumber={currentPage}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                  />
                </Document>
              )}
            </div>
          </div>
        )}

        {/* Video Player */}
        {learningItem.type === "video" && getVideoId() && (
          <div className="flex flex-col items-center p-4 lg:p-8">
            <div className="w-full max-w-4xl">
              <div className="relative aspect-video rounded-xl overflow-hidden bg-black shadow-xl">
                <iframe
                  ref={playerRef}
                  src={`https://www.youtube.com/embed/${getVideoId()}?enablejsapi=1&rel=0`}
                  title={learningItem.title}
                  className="absolute inset-0 w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>Progress</CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={learningItem.progressPercent} className="mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {learningItem.progressPercent >= 100
                      ? "Video completed!"
                      : "Keep watching to track your progress"}
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Playlist Player */}
        {learningItem.type === "playlist" && getPlaylistId() && (
          <div className="flex flex-col items-center p-4 lg:p-8">
            <div className="w-full max-w-4xl">
              <div className="relative aspect-video rounded-xl overflow-hidden bg-black shadow-xl">
                <iframe
                  ref={playerRef}
                  src={`https://www.youtube.com/embed/videoseries?list=${getPlaylistId()}&index=${currentVideoIndex}&enablejsapi=1&rel=0`}
                  title={learningItem.title}
                  className="absolute inset-0 w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <Card className="mt-6">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Playlist Progress</span>
                    <Badge variant="secondary">
                      {currentVideoIndex + 1} / {learningItem.playlistLength || "?"}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={learningItem.progressPercent} className="mb-4" />
                  
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setCurrentVideoIndex(Math.max(0, currentVideoIndex - 1))}
                      disabled={currentVideoIndex === 0}
                    >
                      <ChevronLeft className="h-4 w-4 mr-2" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        setCurrentVideoIndex(
                          Math.min((learningItem.playlistLength || 1) - 1, currentVideoIndex + 1)
                        )
                      }
                      disabled={currentVideoIndex >= (learningItem.playlistLength || 1) - 1}
                    >
                      Next
                      <ChevronRight className="h-4 w-4 ml-2" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Controls */}
      <div className="sm:hidden border-t bg-card p-4">
        {learningItem.type === "document" && (
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              onClick={() => handlePageChange(-1)}
              disabled={currentPage <= 1}
            >
              <ChevronLeft className="h-5 w-5 mr-2" />
              Previous
            </Button>
            <span className="text-sm">
              {currentPage} / {numPages}
            </span>
            <Button
              variant="outline"
              onClick={() => handlePageChange(1)}
              disabled={currentPage >= numPages}
            >
              Next
              <ChevronRight className="h-5 w-5 ml-2" />
            </Button>
          </div>
        )}

        {learningItem.type === "playlist" && (
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              onClick={() => setCurrentVideoIndex(Math.max(0, currentVideoIndex - 1))}
              disabled={currentVideoIndex === 0}
            >
              <ChevronLeft className="h-5 w-5 mr-2" />
              Previous
            </Button>
            <span className="text-sm">
              {currentVideoIndex + 1} / {learningItem.playlistLength}
            </span>
            <Button
              variant="outline"
              onClick={() =>
                setCurrentVideoIndex(
                  Math.min((learningItem.playlistLength || 1) - 1, currentVideoIndex + 1)
                )
              }
              disabled={currentVideoIndex >= (learningItem.playlistLength || 1) - 1}
            >
              Next
              <ChevronRight className="h-5 w-5 ml-2" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
