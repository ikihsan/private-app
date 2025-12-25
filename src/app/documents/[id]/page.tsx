"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Document, Page, pdfjs } from "react-pdf";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  PenTool,
  Save,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Move,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/convex";
import { useDocumentViewerStore } from "@/lib/store";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import toast from "react-hot-toast";
import Link from "next/link";
import { Id } from "../../../../convex/_generated/dataModel";
import SignatureCanvas from "@/components/documents/signature-canvas";

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface SignaturePlacement {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  signatureData?: string;
}

export default function DocumentViewerPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { token, user } = useAuth();
  const documentId = params.id as Id<"documents">;
  const isSignMode = searchParams.get("sign") === "true";

  const containerRef = useRef<HTMLDivElement>(null);
  const { zoom, setZoom, rotation, setRotation, currentPage, setCurrentPage } =
    useDocumentViewerStore();

  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [signaturePlacements, setSignaturePlacements] = useState<SignaturePlacement[]>([]);
  const [selectedPlacement, setSelectedPlacement] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const document = useQuery(
    api.documents.getDocument,
    token && documentId ? { token, documentId } : "skip"
  );

  const fileUrl = useQuery(
    api.files.getFileUrl,
    token && document?.fileId ? { token, fileId: document.fileId } : "skip"
  );

  const saveSignaturePlacementsMutation = useMutation(api.documents.saveSignaturePlacements);
  const signDocumentMutation = useMutation(api.documents.signDocument);

  useEffect(() => {
    if (typeof fileUrl === 'string') {
      setPdfUrl(fileUrl);
    }
  }, [fileUrl]);

  useEffect(() => {
    if (document?.signaturePlacements) {
      setSignaturePlacements(document.signaturePlacements as SignaturePlacement[]);
    }
  }, [document?.signaturePlacements]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);
  };

  const handleZoomIn = () => setZoom(Math.min(zoom + 0.25, 3));
  const handleZoomOut = () => setZoom(Math.max(zoom - 0.25, 0.5));
  const handleResetZoom = () => {
    setZoom(1);
    setRotation(0);
  };

  const handlePageChange = (delta: number) => {
    const newPage = currentPage + delta;
    if (newPage >= 1 && newPage <= numPages) {
      setCurrentPage(newPage);
    }
  };

  const handleAddSignaturePlacement = (e: React.MouseEvent) => {
    if (!isSignMode || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const newPlacement: SignaturePlacement = {
      page: currentPage,
      x,
      y,
      width: 20, // percentage
      height: 10,
    };

    setSignaturePlacements([...signaturePlacements, newPlacement]);
    setSelectedPlacement(signaturePlacements.length);
  };

  const handlePlacementDragStart = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedPlacement(index);
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handlePlacementDrag = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || selectedPlacement === null || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const deltaX = ((e.clientX - dragStart.x) / rect.width) * 100;
      const deltaY = ((e.clientY - dragStart.y) / rect.height) * 100;

      setSignaturePlacements((placements) =>
        placements.map((p, i) =>
          i === selectedPlacement
            ? { ...p, x: Math.max(0, Math.min(100 - p.width, p.x + deltaX)), y: Math.max(0, Math.min(100 - p.height, p.y + deltaY)) }
            : p
        )
      );
      setDragStart({ x: e.clientX, y: e.clientY });
    },
    [isDragging, selectedPlacement, dragStart]
  );

  const handlePlacementDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handlePlacementDrag);
      window.addEventListener("mouseup", handlePlacementDragEnd);
      return () => {
        window.removeEventListener("mousemove", handlePlacementDrag);
        window.removeEventListener("mouseup", handlePlacementDragEnd);
      };
    }
  }, [isDragging, handlePlacementDrag, handlePlacementDragEnd]);

  const handleDeletePlacement = (index: number) => {
    setSignaturePlacements((placements) => placements.filter((_, i) => i !== index));
    setSelectedPlacement(null);
  };

  const handleSavePlacements = async () => {
    if (!token || !documentId) return;

    try {
      await saveSignaturePlacementsMutation({
        token,
        documentId,
        placements: signaturePlacements.map((p) => ({
          page: p.page,
          x: p.x,
          y: p.y,
          width: p.width,
          height: p.height,
          type: p.type || "signature" as const,
        })),
      });
      toast.success("Signature placements saved!");
    } catch (error: any) {
      toast.error(error.message || "Failed to save placements");
    }
  };

  const handleSignatureSave = (signatureData: string) => {
    if (selectedPlacement !== null) {
      setSignaturePlacements((placements) =>
        placements.map((p, i) =>
          i === selectedPlacement ? { ...p, signatureData } : p
        )
      );
    }
    setShowSignatureDialog(false);
  };

  const handleSignDocument = async () => {
    if (!token || !documentId || !pdfUrl) return;

    // Check if all placements have signatures
    const unsignedPlacements = signaturePlacements.filter((p) => !p.signatureData);
    if (unsignedPlacements.length > 0) {
      toast.error(`Please sign all ${unsignedPlacements.length} placement(s)`);
      return;
    }

    try {
      // For actual signing, we'd need to generate the signed PDF
      // This is a simplified version - in production, use pdf-lib to embed signatures
      await signDocumentMutation({
        token,
        documentId,
        signedStorageId: document?.fileId || ('' as any), // Placeholder - would be new PDF
        originalHash: "original-hash", // Would compute actual hash
        signedHash: "signed-hash", // Would compute actual hash
      });
      toast.success("Document signed successfully!");
      router.push("/documents");
    } catch (error: any) {
      toast.error(error.message || "Failed to sign document");
    }
  };

  if (!token || !documentId) {
    return (
      <div className="h-full flex items-center justify-center">
        <Skeleton className="h-[600px] w-[450px]" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between p-4 border-b bg-card">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/documents">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-semibold">{document?.title || "Document"}</h1>
            {document && (
              <Badge variant="secondary" className="mt-1">
                {document.status}
              </Badge>
            )}
          </div>
        </div>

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
            <Button variant="ghost" size="icon-sm" onClick={handleResetZoom}>
              <RotateCcw className="h-4 w-4" />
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

          {isSignMode && (
            <>
              <Button variant="outline" onClick={handleSavePlacements}>
                <Save className="h-4 w-4 mr-2" />
                Save Placements
              </Button>
              <Button onClick={handleSignDocument}>
                <Check className="h-4 w-4 mr-2" />
                Sign & Complete
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Document Viewer */}
      <div className="flex-1 overflow-auto bg-muted/50 p-4">
        <div className="flex justify-center">
          <div
            ref={containerRef}
            className="relative bg-white shadow-lg"
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: "top center",
            }}
            onClick={isSignMode ? handleAddSignaturePlacement : undefined}
          >
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-background">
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

            {/* Signature Placements */}
            <AnimatePresence>
              {signaturePlacements
                .filter((p) => p.page === currentPage)
                .map((placement, index) => {
                  const actualIndex = signaturePlacements.findIndex(
                    (p) => p === placement
                  );
                  return (
                    <motion.div
                      key={actualIndex}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      className={`absolute border-2 rounded-lg cursor-move ${
                        selectedPlacement === actualIndex
                          ? "border-primary bg-primary/10"
                          : "border-dashed border-muted-foreground/50 bg-muted/50"
                      }`}
                      style={{
                        left: `${placement.x}%`,
                        top: `${placement.y}%`,
                        width: `${placement.width}%`,
                        height: `${placement.height}%`,
                      }}
                      onMouseDown={(e) => handlePlacementDragStart(actualIndex, e)}
                    >
                      {placement.signatureData ? (
                        <img
                          src={placement.signatureData}
                          alt="Signature"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
                          <PenTool className="h-4 w-4 mr-1" />
                          Click to sign
                        </div>
                      )}

                      {selectedPlacement === actualIndex && (
                        <div className="absolute -top-8 right-0 flex gap-1">
                          <Button
                            variant="outline"
                            size="icon-sm"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowSignatureDialog(true);
                            }}
                          >
                            <PenTool className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="icon-sm"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePlacement(actualIndex);
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Mobile Controls */}
      <div className="sm:hidden flex items-center justify-center gap-2 p-4 border-t bg-card">
        <Button variant="outline" size="icon" onClick={handleZoomOut}>
          <ZoomOut className="h-5 w-5" />
        </Button>
        <Button variant="outline" size="icon" onClick={handleZoomIn}>
          <ZoomIn className="h-5 w-5" />
        </Button>
        {isSignMode && (
          <Button onClick={handleSignDocument}>
            <Check className="h-5 w-5 mr-2" />
            Sign
          </Button>
        )}
      </div>

      {/* Signature Dialog */}
      <Dialog open={showSignatureDialog} onOpenChange={setShowSignatureDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Your Signature</DialogTitle>
            <DialogDescription>
              Draw your signature below or upload an image
            </DialogDescription>
          </DialogHeader>
          <SignatureCanvas
            onSave={handleSignatureSave}
            onCancel={() => setShowSignatureDialog(false)}
            existingSignature={user?.signatureData}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
