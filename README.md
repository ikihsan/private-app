# Personal Workspace App

A calendar-centric personal workspace application with e-signatures, learning management, todos, and community features.

## 🚀 Features

- **📅 Calendar** - Central hub for all your activities (learning, signing, tasks, reminders)
- **✍️ E-Sign** - Upload PDFs, place signatures, and sign documents
- **📚 Learning** - Track progress on documents, YouTube videos, and playlists
- **✅ To-Dos** - Nested tasks with priorities and calendar integration
- **👥 Community** - Share and discover resources with posts and comments
- **🔐 Admin** - User management, invites, and audit logs
- **🎨 Theming** - Light/Dark mode with premium glassmorphism UI

## 🛠 Tech Stack

- **Frontend**: Next.js 14+ (App Router), TypeScript, Tailwind CSS
- **Backend**: Convex (real-time database, auth, file storage, cron jobs)
- **UI**: Radix UI primitives, Framer Motion animations
- **Calendar**: FullCalendar React
- **PDF**: react-pdf, pdf-lib
- **State**: Zustand

## 📦 Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Convex account (free tier available)

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up Convex:
   ```bash
   npx convex dev
   ```
   This will prompt you to log in to Convex and create a new project.

3. Copy environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Update `NEXT_PUBLIC_CONVEX_URL` with your Convex deployment URL.

4. Create the initial admin user:
   After starting the dev server, open the Convex dashboard and run the `createInitialAdmin` mutation.

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000)

## 📱 Mobile Support

The app is fully responsive with bottom navigation on mobile and PWA support.

## 🚀 Deployment

Deploy to Vercel and run `npx convex deploy` for production.

---

Built with ❤️ using Next.js and Convex

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
