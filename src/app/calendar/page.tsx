"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  BookOpen,
  FileSignature,
  CheckSquare,
  Bell,
  X,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { SkeletonCalendar } from "@/components/ui/skeleton";
import { useCalendarStore, useDrawerStore } from "@/lib/store";
import { useAuth } from "@/lib/convex";
import { getEventColor, getEventIcon, formatDate } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import toast from "react-hot-toast";
import Link from "next/link";

const eventTypeConfig = {
  learning: { icon: BookOpen, label: "Learning", color: "#3b82f6" },
  esign: { icon: FileSignature, label: "E-Sign", color: "#8b5cf6" },
  todo: { icon: CheckSquare, label: "To-Do", color: "#f59e0b" },
  reminder: { icon: Bell, label: "Reminder", color: "#ef4444" },
};

export default function CalendarPage() {
  const calendarRef = useRef<FullCalendar | null>(null);
  const { token } = useAuth();
  const { view, setView, selectedEventId, setSelectedEventId } = useCalendarStore();
  const { open: openDrawer } = useDrawerStore();

  const [dateRange, setDateRange] = useState({
    start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime(),
    end: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getTime(),
  });
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newEventData, setNewEventData] = useState({
    title: "",
    type: "reminder" as keyof typeof eventTypeConfig,
    date: new Date(),
    allDay: true,
  });

  const events = useQuery(
    api.calendar.getEvents,
    token ? { token, startDate: dateRange.start, endDate: dateRange.end } : "skip"
  );

  const selectedEvent = useQuery(
    api.calendar.getEvent,
    token && selectedEventId ? { token, eventId: selectedEventId as any } : "skip"
  );

  const createEvent = useMutation(api.calendar.createEvent);
  const deleteEvent = useMutation(api.calendar.deleteEvent);

  const handleDatesSet = useCallback((arg: any) => {
    setDateRange({
      start: arg.start.getTime(),
      end: arg.end.getTime(),
    });
  }, []);

  const handleEventClick = useCallback((arg: any) => {
    setSelectedEventId(arg.event.id);
  }, [setSelectedEventId]);

  const handleDateClick = useCallback((arg: any) => {
    setNewEventData((prev) => ({ ...prev, date: arg.date }));
    setShowCreateDialog(true);
  }, []);

  const handleCreateEvent = async () => {
    if (!token || !newEventData.title.trim()) return;

    try {
      await createEvent({
        token,
        title: newEventData.title,
        eventType: newEventData.type,
        startDate: newEventData.date.getTime(),
        allDay: newEventData.allDay,
        reminderEnabled: true,
      });
      toast.success("Event created!");
      setShowCreateDialog(false);
      setNewEventData({ title: "", type: "reminder", date: new Date(), allDay: true });
    } catch (error: any) {
      toast.error(error.message || "Failed to create event");
    }
  };

  const handleDeleteEvent = async () => {
    if (!token || !selectedEventId) return;

    try {
      await deleteEvent({ token, eventId: selectedEventId as any });
      toast.success("Event deleted");
      setSelectedEventId(null);
    } catch (error: any) {
      toast.error(error.message || "Failed to delete event");
    }
  };

  const calendarEvents = events?.map((event: any) => ({
    id: event._id,
    title: event.title,
    start: new Date(event.startDate),
    end: event.endDate ? new Date(event.endDate) : undefined,
    allDay: event.allDay,
    backgroundColor: event.color || getEventColor(event.eventType),
    borderColor: "transparent",
    extendedProps: {
      eventType: event.eventType,
      ...event,
    },
  })) || [];

  const goToToday = () => calendarRef.current?.getApi().today();
  const goPrev = () => calendarRef.current?.getApi().prev();
  const goNext = () => calendarRef.current?.getApi().next();

  if (!token) {
    return <SkeletonCalendar />;
  }

  return (
    <div className="h-full flex flex-col lg:flex-row">
      {/* Main Calendar */}
      <div className="flex-1 p-4 lg:p-6 overflow-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold">Calendar</h1>
            <p className="text-muted-foreground">
              Manage your schedule and track your progress
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center border rounded-xl overflow-hidden">
              <Button variant="ghost" size="icon-sm" onClick={goPrev}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={goToToday}>
                Today
              </Button>
              <Button variant="ghost" size="icon-sm" onClick={goNext}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <Tabs value={view} onValueChange={(v) => {
              setView(v as any);
              calendarRef.current?.getApi().changeView(v);
            }}>
              <TabsList>
                <TabsTrigger value="dayGridMonth">Month</TabsTrigger>
                <TabsTrigger value="timeGridWeek">Week</TabsTrigger>
                <TabsTrigger value="timeGridDay">Day</TabsTrigger>
              </TabsList>
            </Tabs>

            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Event
            </Button>
          </div>
        </div>

        {/* Calendar */}
        <Card className="overflow-hidden">
          <CardContent className="p-0 lg:p-4">
            <FullCalendar
              ref={calendarRef}
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
              initialView={view}
              events={calendarEvents}
              datesSet={handleDatesSet}
              eventClick={handleEventClick}
              dateClick={handleDateClick}
              headerToolbar={false}
              height="auto"
              aspectRatio={1.5}
              editable={true}
              selectable={true}
              selectMirror={true}
              dayMaxEvents={3}
              eventContent={(arg) => (
                <div className="flex items-center gap-1 px-1 truncate">
                  <span>{getEventIcon(arg.event.extendedProps.eventType)}</span>
                  <span className="truncate text-xs">{arg.event.title}</span>
                </div>
              )}
            />
          </CardContent>
        </Card>
      </div>

      {/* Event Detail Sidebar */}
      <AnimatePresence>
        {selectedEventId && selectedEvent && (
          <motion.div
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="w-full lg:w-96 border-l bg-card p-6 overflow-auto"
          >
            <div className="flex items-center justify-between mb-6">
              <Badge
                style={{
                  backgroundColor: getEventColor(selectedEvent.eventType) + "20",
                  color: getEventColor(selectedEvent.eventType),
                }}
              >
                {getEventIcon(selectedEvent.eventType)}{" "}
                {eventTypeConfig[selectedEvent.eventType as keyof typeof eventTypeConfig]?.label}
              </Badge>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setSelectedEventId(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <h2 className="text-xl font-semibold mb-2">{selectedEvent.title}</h2>
            <p className="text-muted-foreground text-sm mb-6">
              {formatDate(selectedEvent.startDate)}
              {selectedEvent.endDate && ` - ${formatDate(selectedEvent.endDate)}`}
            </p>

            {selectedEvent.description && (
              <p className="text-sm mb-6">{selectedEvent.description}</p>
            )}

            {/* Related Data */}
            {selectedEvent.learningItem && (
              <Card className="mb-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BookOpen className="h-4 w-4" />
                    Learning Progress
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress
                    value={selectedEvent.learningItem.progressPercent}
                    showValue
                    className="mb-2"
                  />
                  <Link href={`/learning/${selectedEvent.learningItemId}`}>
                    <Button variant="outline" size="sm" className="w-full">
                      <ExternalLink className="h-3 w-3 mr-2" />
                      Open Learning
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {selectedEvent.document && (
              <Card className="mb-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <FileSignature className="h-4 w-4" />
                    Document
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-2">
                    Status: <Badge variant="secondary">{selectedEvent.document.status}</Badge>
                  </p>
                  <Link href={`/documents/${selectedEvent.documentId}`}>
                    <Button variant="outline" size="sm" className="w-full">
                      <ExternalLink className="h-3 w-3 mr-2" />
                      Open Document
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {selectedEvent.todo && (
              <Card className="mb-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <CheckSquare className="h-4 w-4" />
                    To-Do
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm mb-2">
                    {selectedEvent.todo.completed ? "✅ Completed" : "⏳ In Progress"}
                  </p>
                  <Link href="/todos">
                    <Button variant="outline" size="sm" className="w-full">
                      <ExternalLink className="h-3 w-3 mr-2" />
                      View Todos
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            <div className="flex gap-2 mt-6">
              <Button variant="destructive" className="flex-1" onClick={handleDeleteEvent}>
                Delete Event
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create Event Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Event</DialogTitle>
            <DialogDescription>
              Add a new event to your calendar
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              placeholder="Event title"
              value={newEventData.title}
              onChange={(e) => setNewEventData((prev) => ({ ...prev, title: e.target.value }))}
            />

            <div className="grid grid-cols-2 gap-2">
              {Object.entries(eventTypeConfig).map(([key, config]) => (
                <button
                  key={key}
                  onClick={() => setNewEventData((prev) => ({ ...prev, type: key as any }))}
                  className={`flex items-center gap-2 p-3 rounded-xl border transition-all ${
                    newEventData.type === key
                      ? "border-primary bg-primary/10"
                      : "hover:bg-muted"
                  }`}
                >
                  <config.icon
                    className="h-4 w-4"
                    style={{ color: config.color }}
                  />
                  <span className="text-sm">{config.label}</span>
                </button>
              ))}
            </div>

            <Input
              type="date"
              value={format(newEventData.date, "yyyy-MM-dd")}
              onChange={(e) =>
                setNewEventData((prev) => ({
                  ...prev,
                  date: new Date(e.target.value),
                }))
              }
            />

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowCreateDialog(false)}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleCreateEvent}>
                Create
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
