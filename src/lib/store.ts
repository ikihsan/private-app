"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ThemeState {
  theme: "light" | "dark" | "system";
  accentColor: string;
  setTheme: (theme: "light" | "dark" | "system") => void;
  setAccentColor: (color: string) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "system",
      accentColor: "#3b82f6",
      setTheme: (theme) => set({ theme }),
      setAccentColor: (accentColor) => set({ accentColor }),
    }),
    {
      name: "theme-storage",
    }
  )
);

interface SidebarState {
  isOpen: boolean;
  toggle: () => void;
  open: () => void;
  close: () => void;
}

export const useSidebarStore = create<SidebarState>((set) => ({
  isOpen: true,
  toggle: () => set((state) => ({ isOpen: !state.isOpen })),
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));

interface DrawerState {
  isOpen: boolean;
  content: React.ReactNode | null;
  title: string;
  open: (content: React.ReactNode, title?: string) => void;
  close: () => void;
}

export const useDrawerStore = create<DrawerState>((set) => ({
  isOpen: false,
  content: null,
  title: "",
  open: (content, title = "") => set({ isOpen: true, content, title }),
  close: () => set({ isOpen: false, content: null, title: "" }),
}));

interface ModalState {
  isOpen: boolean;
  content: React.ReactNode | null;
  title: string;
  open: (content: React.ReactNode, title?: string) => void;
  close: () => void;
}

export const useModalStore = create<ModalState>((set) => ({
  isOpen: false,
  content: null,
  title: "",
  open: (content, title = "") => set({ isOpen: true, content, title }),
  close: () => set({ isOpen: false, content: null, title: "" }),
}));

interface CalendarState {
  view: "dayGridMonth" | "timeGridWeek" | "timeGridDay";
  currentDate: Date;
  selectedEventId: string | null;
  setView: (view: "dayGridMonth" | "timeGridWeek" | "timeGridDay") => void;
  setCurrentDate: (date: Date) => void;
  setSelectedEventId: (id: string | null) => void;
}

export const useCalendarStore = create<CalendarState>((set) => ({
  view: "dayGridMonth",
  currentDate: new Date(),
  selectedEventId: null,
  setView: (view) => set({ view }),
  setCurrentDate: (currentDate) => set({ currentDate }),
  setSelectedEventId: (selectedEventId) => set({ selectedEventId }),
}));

interface DocumentViewerState {
  currentPage: number;
  totalPages: number;
  zoom: number;
  rotation: number;
  isSignMode: boolean;
  placements: Array<{
    id: string;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
    type: "signature" | "date" | "name";
  }>;
  setCurrentPage: (page: number) => void;
  setTotalPages: (pages: number) => void;
  setZoom: (zoom: number) => void;
  setRotation: (rotation: number) => void;
  toggleSignMode: () => void;
  addPlacement: (placement: Omit<DocumentViewerState["placements"][0], "id">) => void;
  updatePlacement: (id: string, updates: Partial<DocumentViewerState["placements"][0]>) => void;
  removePlacement: (id: string) => void;
  clearPlacements: () => void;
}

export const useDocumentViewerStore = create<DocumentViewerState>((set) => ({
  currentPage: 1,
  totalPages: 1,
  zoom: 1,
  rotation: 0,
  isSignMode: false,
  placements: [],
  setCurrentPage: (currentPage) => set({ currentPage }),
  setTotalPages: (totalPages) => set({ totalPages }),
  setZoom: (zoom) => set({ zoom }),
  setRotation: (rotation) => set({ rotation }),
  toggleSignMode: () => set((state) => ({ isSignMode: !state.isSignMode })),
  addPlacement: (placement) =>
    set((state) => ({
      placements: [
        ...state.placements,
        { ...placement, id: `placement-${Date.now()}-${Math.random().toString(36).substr(2, 9)}` },
      ],
    })),
  updatePlacement: (id, updates) =>
    set((state) => ({
      placements: state.placements.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),
  removePlacement: (id) =>
    set((state) => ({
      placements: state.placements.filter((p) => p.id !== id),
    })),
  clearPlacements: () => set({ placements: [] }),
}));
