"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  UserPlus,
  Mail,
  Shield,
  Trash2,
  MoreVertical,
  Search,
  Copy,
  Check,
  AlertTriangle,
  BarChart3,
  FileText,
  Calendar,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { formatDate, formatDateTime } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import { Id } from "../../../convex/_generated/dataModel";

const roleConfig = {
  admin: { label: "Admin", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
  user: { label: "User", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  guest: { label: "Guest", color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400" },
};

export default function AdminPage() {
  const { token, user } = useAuth();
  const [tab, setTab] = useState("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [copiedInvite, setCopiedInvite] = useState<string | null>(null);

  // Admin check
  if (user && user.role !== "admin") {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <div className="h-16 w-16 rounded-full bg-red-100 dark:bg-red-900/20 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="h-8 w-8 text-red-600" />
            </div>
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">
              You don't have permission to access the admin dashboard.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const dashboardStats = useQuery(
    api.admin.getDashboardStats,
    token ? { token } : "skip"
  );

  const users = useQuery(
    api.admin.getUsers,
    token ? { token } : "skip"
  );

  const invites = useQuery(
    api.auth.listInvites,
    token ? { token } : "skip"
  );

  const inviteAnalytics = useQuery(
    api.admin.getInviteAnalytics,
    token ? { token } : "skip"
  );

  const auditLogs = useQuery(
    api.admin.getAuditLogs,
    token ? { token, limit: 50 } : "skip"
  );

  const createInvite = useMutation(api.auth.createInvite);
  const revokeInvite = useMutation(api.auth.revokeInvite);
  const updateUserRole = useMutation(api.admin.updateUserRole);
  const deleteUser = useMutation(api.admin.deleteUser);

  const handleCreateInvite = async () => {
    if (!token) return;

    try {
      const result = await createInvite({
        token,
        email: inviteEmail || undefined,
      });

      toast.success("Invite created!");
      setInviteEmail("");
      setShowInviteDialog(false);

      // Copy invite link to clipboard
      const inviteLink = `${window.location.origin}/invite/${result.token}`;
      navigator.clipboard.writeText(inviteLink);
      toast.success("Invite link copied to clipboard!");
    } catch (error: any) {
      toast.error(error.message || "Failed to create invite");
    }
  };

  const handleCopyInvite = (inviteToken: string) => {
    const inviteLink = `${window.location.origin}/invite/${inviteToken}`;
    navigator.clipboard.writeText(inviteLink);
    setCopiedInvite(inviteToken);
    toast.success("Copied!");
    setTimeout(() => setCopiedInvite(null), 2000);
  };

  const handleRevokeInvite = async (inviteId: Id<"invites">) => {
    if (!token) return;

    try {
      await revokeInvite({ token, inviteId });
      toast.success("Invite revoked");
    } catch (error: any) {
      toast.error(error.message || "Failed to revoke invite");
    }
  };

  const handleUpdateRole = async (userId: Id<"users">, newRole: "admin" | "user") => {
    if (!token) return;

    try {
      await updateUserRole({ token, userId, newRole });
      toast.success("Role updated");
    } catch (error: any) {
      toast.error(error.message || "Failed to update role");
    }
  };

  const handleDeleteUser = async (userId: Id<"users">) => {
    if (!token) return;

    if (!confirm("Are you sure you want to delete this user? This action cannot be undone.")) {
      return;
    }

    try {
      await deleteUser({ token, userId });
      toast.success("User deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete user");
    }
  };

  const filteredUsers = users?.filter((u: any) =>
    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  if (!token) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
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
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Manage users, invites, and monitor activity
          </p>
        </div>

        <Button onClick={() => setShowInviteDialog(true)}>
          <UserPlus className="h-4 w-4 mr-2" />
          Create Invite
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Users</p>
                <p className="text-2xl font-bold">{dashboardStats?.totalUsers || 0}</p>
              </div>
              <Users className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Invites</p>
                <p className="text-2xl font-bold">{dashboardStats?.activeInvites || 0}</p>
              </div>
              <Mail className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Documents</p>
                <p className="text-2xl font-bold">{dashboardStats?.totalDocuments || 0}</p>
              </div>
              <FileText className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Events</p>
                <p className="text-2xl font-bold">{dashboardStats?.totalEvents || 0}</p>
              </div>
              <Calendar className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="invites">Invites</TabsTrigger>
          <TabsTrigger value="logs">Audit Logs</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Invite Stats */}
            <Card>
              <CardHeader>
                <CardTitle>Invite Analytics</CardTitle>
                <CardDescription>Overview of invite usage</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Total Created</span>
                    <span className="font-medium">{inviteAnalytics?.totalCreated || 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Used</span>
                    <span className="font-medium text-green-600">{inviteAnalytics?.totalUsed || 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Pending</span>
                    <span className="font-medium text-yellow-600">{inviteAnalytics?.totalPending || 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Expired/Revoked</span>
                    <span className="font-medium text-red-600">{inviteAnalytics?.totalExpired || 0}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
                <CardDescription>Latest actions in the system</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {auditLogs?.slice(0, 5).map((log: any) => (
                    <div key={log._id} className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{log.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(log._creationTime)}
                        </p>
                      </div>
                    </div>
                  ))}
                  {(!auditLogs || auditLogs.length === 0) && (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No recent activity
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Users Tab */}
        <TabsContent value="users" className="mt-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Users</CardTitle>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search users..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {filteredUsers.map((u: any) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between p-3 rounded-xl border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={u.avatarUrl} />
                        <AvatarFallback>{u.name?.charAt(0) || "U"}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{u.name || "Unnamed"}</p>
                        <p className="text-sm text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={roleConfig[u.role as keyof typeof roleConfig]?.color}>
                        {roleConfig[u.role as keyof typeof roleConfig]?.label}
                      </Badge>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {u.role !== "admin" && (
                            <DropdownMenuItem onClick={() => handleUpdateRole(u._id, "admin")}>
                              <Shield className="h-4 w-4 mr-2" />
                              Make Admin
                            </DropdownMenuItem>
                          )}
                          {u.role === "admin" && u._id !== user?._id && (
                            <DropdownMenuItem onClick={() => handleUpdateRole(u._id, "user")}>
                              <Shield className="h-4 w-4 mr-2" />
                              Remove Admin
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          {u._id !== user?._id && (
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDeleteUser(u._id)}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete User
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))}
                {filteredUsers.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">
                    No users found
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Invites Tab */}
        <TabsContent value="invites" className="mt-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Invites</CardTitle>
                <Button onClick={() => setShowInviteDialog(true)}>
                  <UserPlus className="h-4 w-4 mr-2" />
                  Create
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {invites?.map((invite: any) => (
                  <div
                    key={invite._id}
                    className="flex items-center justify-between p-3 rounded-xl border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <code className="text-sm font-mono bg-muted px-2 py-0.5 rounded">
                          {invite.token.slice(0, 16)}...
                        </code>
                        <Badge
                          variant={
                            invite.status === "pending"
                              ? "secondary"
                              : invite.status === "used"
                              ? "default"
                              : "destructive"
                          }
                        >
                          {invite.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {invite.email ? `For: ${invite.email}` : "Open invite"} •{" "}
                        Created {formatDate(invite._creationTime)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {invite.status === "pending" && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleCopyInvite(invite.token)}
                          >
                            {copiedInvite === invite.token ? (
                              <Check className="h-4 w-4 text-green-600" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleRevokeInvite(invite._id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {(!invites || invites.length === 0) && (
                  <p className="text-center text-muted-foreground py-8">
                    No invites created yet
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Audit Logs Tab */}
        <TabsContent value="logs" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Audit Logs</CardTitle>
              <CardDescription>Track all actions in the system</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {auditLogs?.map((log: any) => (
                  <div
                    key={log._id}
                    className="flex items-start gap-3 p-3 rounded-xl border hover:bg-muted/50 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">{log.action}</span>
                        <Badge variant="secondary" className="text-xs">
                          {log.entityType}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {log.details && (
                          <span className="block text-xs font-mono bg-muted px-2 py-1 rounded mt-1">
                            {JSON.stringify(log.details)}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        {formatDateTime(log._creationTime)} • IP: {log.ipAddress || "Unknown"}
                      </p>
                    </div>
                  </div>
                ))}
                {(!auditLogs || auditLogs.length === 0) && (
                  <p className="text-center text-muted-foreground py-8">
                    No audit logs available
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Invite Dialog */}
      <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Invite</DialogTitle>
            <DialogDescription>
              Generate an invite link to share with someone
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              type="email"
              placeholder="Email (optional - leave blank for open invite)"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />

            <p className="text-sm text-muted-foreground">
              If you specify an email, only that email can use the invite. Leave blank to create an open invite anyone can use.
            </p>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowInviteDialog(false)}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleCreateInvite}>
                Create & Copy Link
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
