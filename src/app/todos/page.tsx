"use client";

import { useState, useCallback } from "react";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import {
  Plus,
  Search,
  CheckSquare,
  Square,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Trash,
  Calendar,
  Clock,
  GripVertical,
  Edit2,
  X,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { formatDate } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import { Id } from "../../../convex/_generated/dataModel";

interface Todo {
  _id: Id<"todos">;
  title: string;
  completed: boolean;
  dueDate?: number;
  priority: "low" | "medium" | "high";
  order: number;
  parentId?: Id<"todos">;
  children?: Todo[];
}

const priorityConfig = {
  low: { label: "Low", color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  medium: { label: "Medium", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400" },
  high: { label: "High", color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
};

export default function TodosPage() {
  const { token } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [expandedTodos, setExpandedTodos] = useState<Set<string>>(new Set());
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [addToParentId, setAddToParentId] = useState<Id<"todos"> | null>(null);

  const [formData, setFormData] = useState({
    title: "",
    dueDate: "",
    priority: "medium" as "low" | "medium" | "high",
    addToCalendar: false,
  });

  const todos = useQuery(api.todos.getTodos, token ? { token } : "skip");

  const createTodo = useMutation(api.todos.createTodo);
  const updateTodo = useMutation(api.todos.updateTodo);
  const toggleTodo = useMutation(api.todos.toggleTodo);
  const deleteTodo = useMutation(api.todos.deleteTodo);
  const convertToCalendarEvent = useMutation(api.todos.convertToCalendarEvent);

  const handleCreateTodo = async () => {
    if (!token || !formData.title.trim()) return;

    try {
      await createTodo({
        token,
        title: formData.title,
        dueDate: formData.dueDate ? new Date(formData.dueDate).getTime() : undefined,
        priority: formData.priority,
        parentId: addToParentId || undefined,
        addToCalendar: formData.addToCalendar,
      });

      toast.success("Todo created!");
      setShowAddDialog(false);
      setAddToParentId(null);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || "Failed to create todo");
    }
  };

  const handleUpdateTodo = async () => {
    if (!token || !editingTodo || !formData.title.trim()) return;

    try {
      await updateTodo({
        token,
        todoId: editingTodo._id,
        title: formData.title,
        dueDate: formData.dueDate ? new Date(formData.dueDate).getTime() : undefined,
        priority: formData.priority,
      });

      toast.success("Todo updated!");
      setEditingTodo(null);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || "Failed to update todo");
    }
  };

  const handleToggle = async (todoId: Id<"todos">) => {
    if (!token) return;

    try {
      await toggleTodo({ token, todoId });
    } catch (error: any) {
      toast.error(error.message || "Failed to toggle todo");
    }
  };

  const handleDelete = async (todoId: Id<"todos">) => {
    if (!token) return;

    try {
      await deleteTodo({ token, todoId });
      toast.success("Todo deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete todo");
    }
  };

  const handleAddToCalendar = async (todoId: Id<"todos">) => {
    if (!token) return;

    try {
      await convertToCalendarEvent({ token, todoId });
      toast.success("Added to calendar!");
    } catch (error: any) {
      toast.error(error.message || "Failed to add to calendar");
    }
  };

  const startEditing = (todo: Todo) => {
    setEditingTodo(todo);
    setFormData({
      title: todo.title,
      dueDate: todo.dueDate ? new Date(todo.dueDate).toISOString().split("T")[0] : "",
      priority: todo.priority,
      addToCalendar: false,
    });
  };

  const toggleExpand = (todoId: string) => {
    setExpandedTodos((prev) => {
      const next = new Set(prev);
      if (next.has(todoId)) {
        next.delete(todoId);
      } else {
        next.add(todoId);
      }
      return next;
    });
  };

  const resetForm = () => {
    setFormData({ title: "", dueDate: "", priority: "medium", addToCalendar: false });
  };

  // Build tree structure from flat todos
  const buildTodoTree = (todos: Todo[]): Todo[] => {
    const todoMap = new Map<string, Todo>();
    const roots: Todo[] = [];

    // First pass: create map
    todos.forEach((todo) => {
      todoMap.set(todo._id, { ...todo, children: [] });
    });

    // Second pass: build tree
    todos.forEach((todo) => {
      const node = todoMap.get(todo._id)!;
      if (todo.parentId && todoMap.has(todo.parentId)) {
        todoMap.get(todo.parentId)!.children!.push(node);
      } else {
        roots.push(node);
      }
    });

    // Sort by order
    const sortByOrder = (items: Todo[]) => {
      items.sort((a, b) => a.order - b.order);
      items.forEach((item) => {
        if (item.children?.length) {
          sortByOrder(item.children);
        }
      });
    };

    sortByOrder(roots);
    return roots;
  };

  const filteredTodos = todos
    ?.filter((todo: Todo) => {
      const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFilter =
        filter === "all" ||
        (filter === "active" && !todo.completed) ||
        (filter === "completed" && todo.completed);
      return matchesSearch && matchesFilter;
    }) || [];

  const todoTree = buildTodoTree(filteredTodos);

  const stats = {
    total: todos?.length || 0,
    completed: todos?.filter((t: Todo) => t.completed).length || 0,
    active: todos?.filter((t: Todo) => !t.completed).length || 0,
    overdue: todos?.filter((t: Todo) => !t.completed && t.dueDate && t.dueDate < Date.now()).length || 0,
  };

  if (!token) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-[400px]" />
      </div>
    );
  }

  const renderTodoItem = (todo: Todo, depth: number = 0) => {
    const hasChildren = todo.children && todo.children.length > 0;
    const isExpanded = expandedTodos.has(todo._id);
    const isOverdue = todo.dueDate && !todo.completed && todo.dueDate < Date.now();

    return (
      <motion.div
        key={todo._id}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className={`${depth > 0 ? "ml-8" : ""}`}
      >
        <div
          className={`group flex items-center gap-3 p-3 rounded-xl border transition-all hover:shadow-sm ${
            todo.completed
              ? "bg-muted/50 opacity-70"
              : isOverdue
              ? "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/10"
              : "bg-card hover:bg-muted/50"
          }`}
        >
          {/* Drag Handle */}
          <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
          </div>

          {/* Expand/Collapse */}
          {hasChildren ? (
            <button
              onClick={() => toggleExpand(todo._id)}
              className="p-1 hover:bg-muted rounded"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <div className="w-6" />
          )}

          {/* Checkbox */}
          <button
            onClick={() => handleToggle(todo._id)}
            className={`flex-shrink-0 ${
              todo.completed ? "text-green-600" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {todo.completed ? (
              <CheckSquare className="h-5 w-5" />
            ) : (
              <Square className="h-5 w-5" />
            )}
          </button>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <p
              className={`font-medium ${
                todo.completed ? "line-through text-muted-foreground" : ""
              }`}
            >
              {todo.title}
            </p>
            {todo.dueDate && (
              <p
                className={`text-xs flex items-center gap-1 mt-1 ${
                  isOverdue ? "text-red-600" : "text-muted-foreground"
                }`}
              >
                <Clock className="h-3 w-3" />
                {formatDate(todo.dueDate)}
                {isOverdue && " (Overdue)"}
              </p>
            )}
          </div>

          {/* Priority */}
          <Badge className={priorityConfig[todo.priority].color}>
            {priorityConfig[todo.priority].label}
          </Badge>

          {/* Actions */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setAddToParentId(todo._id);
                setShowAddDialog(true);
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => startEditing(todo)}>
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit
                </DropdownMenuItem>
                {todo.dueDate && (
                  <DropdownMenuItem onClick={() => handleAddToCalendar(todo._id)}>
                    <Calendar className="h-4 w-4 mr-2" />
                    Add to Calendar
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => handleDelete(todo._id)}
                >
                  <Trash className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Children */}
        {hasChildren && isExpanded && (
          <AnimatePresence>
            {todo.children!.map((child) => renderTodoItem(child, depth + 1))}
          </AnimatePresence>
        )}
      </motion.div>
    );
  };

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Todos</h1>
          <p className="text-muted-foreground">
            Manage your tasks and stay organized
          </p>
        </div>

        <Button onClick={() => setShowAddDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Todo
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-sm text-muted-foreground">Total</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-blue-600">{stats.active}</div>
            <p className="text-sm text-muted-foreground">Active</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-green-600">{stats.completed}</div>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-red-600">{stats.overdue}</div>
            <p className="text-sm text-muted-foreground">Overdue</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="relative flex-1 w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search todos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="completed">Completed</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Todo List */}
      <Card>
        <CardContent className="pt-6">
          <AnimatePresence mode="popLayout">
            {todoTree.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-12"
              >
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <CheckSquare className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium mb-2">No todos yet</h3>
                <p className="text-muted-foreground text-center mb-4">
                  Create your first todo to get started
                </p>
                <Button onClick={() => setShowAddDialog(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Todo
                </Button>
              </motion.div>
            ) : (
              <div className="space-y-2">
                {todoTree.map((todo) => renderTodoItem(todo))}
              </div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog
        open={showAddDialog || !!editingTodo}
        onOpenChange={(open) => {
          if (!open) {
            setShowAddDialog(false);
            setEditingTodo(null);
            setAddToParentId(null);
            resetForm();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTodo ? "Edit Todo" : "Add Todo"}</DialogTitle>
            <DialogDescription>
              {editingTodo
                ? "Update your todo details"
                : addToParentId
                ? "Add a subtask"
                : "Create a new todo"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              placeholder="What needs to be done?"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              autoFocus
            />

            <div>
              <label className="text-sm text-muted-foreground">Due Date (optional)</label>
              <Input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-sm text-muted-foreground">Priority</label>
              <div className="flex gap-2 mt-1">
                {(["low", "medium", "high"] as const).map((priority) => (
                  <button
                    key={priority}
                    onClick={() => setFormData({ ...formData, priority })}
                    className={`flex-1 py-2 px-3 rounded-lg border text-sm capitalize transition-all ${
                      formData.priority === priority
                        ? "border-primary bg-primary/10 text-primary"
                        : "hover:bg-muted"
                    }`}
                  >
                    {priority}
                  </button>
                ))}
              </div>
            </div>

            {!editingTodo && formData.dueDate && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={formData.addToCalendar}
                  onChange={(e) => setFormData({ ...formData, addToCalendar: e.target.checked })}
                  className="rounded"
                />
                Add to calendar
              </label>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowAddDialog(false);
                  setEditingTodo(null);
                  setAddToParentId(null);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={editingTodo ? handleUpdateTodo : handleCreateTodo}
                disabled={!formData.title.trim()}
              >
                {editingTodo ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
