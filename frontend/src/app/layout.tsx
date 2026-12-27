import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { LearnerProvider } from "@/lib/user-context";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NeuroLearn AI — Understand How You Learn. Improve How You Remember.",
    template: "%s · NeuroLearn AI",
  },
  description:
    "NeuroLearn AI is an educational, brain-inspired adaptive learning platform with memory and attention training, Gemini-powered quizzes, spaced repetition and honest learning analytics.",
  applicationName: "NeuroLearn AI",
  keywords: [
    "NeuroLearn AI",
    "spaced repetition",
    "memory training",
    "attention training",
    "learning science",
    "Gemini",
    "NeuroAI Hackathon",
  ],
};

export const viewport: Viewport = {
  themeColor: "#04060f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className="min-h-screen font-sans">
        <LearnerProvider>{children}</LearnerProvider>
      </body>
    </html>
  );
}
