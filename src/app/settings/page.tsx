"use client";

import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import {
  User,
  Moon,
  Sun,
  Monitor,
  PenTool,
  Bell,
  Shield,
  LogOut,
  Camera,
  Save,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/convex";
import { useThemeStore } from "@/lib/store";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import SignatureCanvas from "@/components/documents/signature-canvas";

type Theme = "light" | "dark" | "system";

export default function SettingsPage() {
  const { token, user, logout } = useAuth();
  const { theme, setTheme } = useThemeStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("profile");
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);

  // Form state
  const [profileData, setProfileData] = useState({
    name: "",
    email: "",
    avatarUrl: "",
  });

  const updateProfile = useMutation(api.auth.updateProfile);
  const updateSignature = useMutation(api.auth.updateSignature);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);

  // Initialize form with user data
  useEffect(() => {
    if (user) {
      setProfileData({
        name: user.name || "",
        email: user.email || "",
        avatarUrl: user.avatarUrl || "",
      });
    }
  }, [user]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }

    try {
      const uploadUrl = await generateUploadUrl({ token });

      const result = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      const { storageId } = await result.json();

      const fileId = await saveFile({
        token,
        storageId,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });

      // Get file URL and update profile
      // For now, we'll use the storageId directly
      toast.success("Avatar uploaded! Please save your profile.");
    } catch (error: any) {
      toast.error(error.message || "Failed to upload avatar");
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async () => {
    if (!token) return;

    try {
      await updateProfile({
        token,
        name: profileData.name,
      });
      toast.success("Profile updated!");
    } catch (error: any) {
      toast.error(error.message || "Failed to update profile");
    }
  };

  const handleSaveSignature = async (signatureData: string) => {
    if (!token) return;

    try {
      await updateSignature({
        token,
        signatureData,
      });
      toast.success("Signature saved!");
      setShowSignatureDialog(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to save signature");
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      toast.success("Logged out successfully");
    } catch (error: any) {
      toast.error(error.message || "Failed to logout");
    }
  };

  const themeOptions: { value: Theme; icon: any; label: string }[] = [
    { value: "light", icon: Sun, label: "Light" },
    { value: "dark", icon: Moon, label: "Dark" },
    { value: "system", icon: Monitor, label: "System" },
  ];

  if (!token) {
    return (
      <div className="p-4 lg:p-6 space-y-6 max-w-3xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-[400px]" />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account and preferences
        </p>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="profile" className="flex-1 sm:flex-initial">
            <User className="h-4 w-4 mr-2" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="appearance" className="flex-1 sm:flex-initial">
            <Moon className="h-4 w-4 mr-2" />
            Appearance
          </TabsTrigger>
          <TabsTrigger value="signature" className="flex-1 sm:flex-initial">
            <PenTool className="h-4 w-4 mr-2" />
            Signature
          </TabsTrigger>
        </TabsList>

        {/* Profile Tab */}
        <TabsContent value="profile" className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>
                Update your profile details
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Avatar */}
              <div className="flex items-center gap-4">
                <Avatar className="h-20 w-20">
                  <AvatarImage src={user?.avatarUrl} />
                  <AvatarFallback className="text-2xl">
                    {user?.name?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Change Photo
                  </Button>
                  <p className="text-xs text-muted-foreground mt-1">
                    JPG, PNG or GIF. Max 2MB.
                  </p>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="text-sm font-medium">Name</label>
                <Input
                  value={profileData.name}
                  onChange={(e) =>
                    setProfileData({ ...profileData, name: e.target.value })
                  }
                  className="mt-1"
                />
              </div>

              {/* Email (read-only) */}
              <div>
                <label className="text-sm font-medium">Email</label>
                <Input
                  value={user?.email || ""}
                  disabled
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Email cannot be changed
                </p>
              </div>

              {/* Role */}
              <div>
                <label className="text-sm font-medium">Role</label>
                <div className="mt-1 flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <span className="capitalize">{user?.role || "user"}</span>
                </div>
              </div>

              <Button onClick={handleSaveProfile}>
                <Save className="h-4 w-4 mr-2" />
                Save Changes
              </Button>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-destructive/50">
            <CardHeader>
              <CardTitle className="text-destructive">Danger Zone</CardTitle>
              <CardDescription>
                Irreversible actions for your account
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="destructive" onClick={handleLogout}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Appearance Tab */}
        <TabsContent value="appearance" className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Theme</CardTitle>
              <CardDescription>
                Choose how the app looks for you
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4">
                {themeOptions.map((option) => (
                  <motion.button
                    key={option.value}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setTheme(option.value)}
                    className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                      theme === option.value
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-muted-foreground/50"
                    }`}
                  >
                    <div
                      className={`h-12 w-12 rounded-xl flex items-center justify-center ${
                        option.value === "light"
                          ? "bg-white border shadow-sm"
                          : option.value === "dark"
                          ? "bg-slate-900 border border-slate-700"
                          : "bg-gradient-to-br from-white to-slate-900 border"
                      }`}
                    >
                      <option.icon
                        className={`h-6 w-6 ${
                          option.value === "light"
                            ? "text-yellow-500"
                            : option.value === "dark"
                            ? "text-blue-400"
                            : "text-purple-500"
                        }`}
                      />
                    </div>
                    <span className="text-sm font-medium">{option.label}</span>
                  </motion.button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Signature Tab */}
        <TabsContent value="signature" className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Your Signature</CardTitle>
              <CardDescription>
                Create a signature to use when signing documents
              </CardDescription>
            </CardHeader>
            <CardContent>
              {user?.signatureData ? (
                <div className="space-y-4">
                  <div className="border rounded-xl p-4 bg-white">
                    <img
                      src={user.signatureData}
                      alt="Your signature"
                      className="max-h-24 mx-auto"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setShowSignatureDialog(true)}
                    >
                      <PenTool className="h-4 w-4 mr-2" />
                      Update Signature
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!token) return;
                        try {
                          await updateSignature({ token, signatureData: "" });
                          toast.success("Signature removed");
                        } catch (error: any) {
                          toast.error(error.message || "Failed to remove signature");
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                    <PenTool className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <h3 className="font-medium mb-2">No signature yet</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Create a signature to quickly sign documents
                  </p>
                  <Button onClick={() => setShowSignatureDialog(true)}>
                    <PenTool className="h-4 w-4 mr-2" />
                    Create Signature
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>About Signatures</CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert">
              <ul className="text-sm text-muted-foreground space-y-2">
                <li>Your signature is stored securely and only visible to you</li>
                <li>You can update or remove your signature at any time</li>
                <li>When signing documents, you can also draw a new signature on the spot</li>
                <li>Signatures are embedded directly into signed PDFs</li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Signature Dialog */}
      <Dialog open={showSignatureDialog} onOpenChange={setShowSignatureDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {user?.signatureData ? "Update" : "Create"} Your Signature
            </DialogTitle>
            <DialogDescription>
              Draw your signature below or upload an image
            </DialogDescription>
          </DialogHeader>
          <SignatureCanvas
            onSave={handleSaveSignature}
            onCancel={() => setShowSignatureDialog(false)}
            existingSignature={user?.signatureData}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
