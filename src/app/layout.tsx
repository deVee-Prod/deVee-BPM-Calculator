import type { Metadata } from "next";
import { Inter, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ToolHeader } from "./components/ToolHeader";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-editorial",
  display: "swap",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const SITE_URL = "https://bpm-calculator.devee-music.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "BPM Calculator — Online Song BPM Finder & Tap Tempo | deVee",
  description:
    "Find the exact BPM of any MP3 or WAV song online for free. Includes Tap Tempo, live metronome click, half/double-time toggle, and DAW delay/reverb ms chart.",
  keywords: [
    "bpm calculator",
    "song bpm finder",
    "find bpm of song online",
    "tap tempo online",
    "delay time calculator ms",
    "audio tempo detector free",
    "deVee tools",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "BPM Calculator by deVee",
    title: "BPM Calculator — Song Tempo Finder, Tap Tempo & Delay Chart",
    description:
      "Free browser-based BPM detector with Tap Tempo, live metronome verification, and synced DAW delay/reverb millisecond times.",
    images: [{ url: "/opengraph-image-v5.png", width: 1200, height: 630, alt: "BPM Calculator by deVee" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "BPM Calculator — Free Song Tempo Finder & Delay Chart",
    description: "Detect song BPM, tap tempo, and copy exact DAW delay/reverb ms times — 100% private in browser.",
    images: ["/twitter-image-v5.png"],
  },
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "BPM Calc",
    statusBarStyle: "black-translucent",
  },
  icons: [
    { rel: "icon", url: "/favicon-32-v6.png", sizes: "32x32", type: "image/png" },
    { rel: "icon", url: "/favicon-16-v6.png", sizes: "16x16", type: "image/png" },
    { rel: "icon", url: "/favicon-v6.ico", sizes: "32x32" },
    { rel: "icon", url: "/favicon-48-v5.png", sizes: "48x48", type: "image/png" },
    { rel: "icon", url: "/favicon-96-v5.png", sizes: "96x96", type: "image/png" },
    { rel: "icon", url: "/favicon-144-v5.png", sizes: "144x144", type: "image/png" },
    { rel: "icon", url: "/favicon-192-v5.png", sizes: "192x192", type: "image/png" },
    { rel: "icon", url: "/favicon-512-v5.png", sizes: "512x512", type: "image/png" },
    { rel: "apple-touch-icon", url: "/apple-touch-icon-v4.png", sizes: "180x180", type: "image/png" },
  ],
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://bpm-calculator.devee-music.com/#website",
      "name": "deVee Music",
      "alternateName": "BPM Calculator by deVee",
      "url": "https://bpm-calculator.devee-music.com/"
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://bpm-calculator.devee-music.com/#app",
      "name": "BPM Calculator",
      "url": "https://bpm-calculator.devee-music.com/",
      "applicationCategory": "MultimediaApplication",
      "operatingSystem": "Any (Web Browser)",
      "browserRequirements": "Requires modern HTML5 browser",
      "isAccessibleForFree": true,
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "description": "Find the exact BPM of any MP3 or WAV song online for free. Includes Tap Tempo, live metronome click, half/double-time toggle, and DAW delay/reverb ms chart.",
      "featureList": [
        "Automatic audio tempo detection for MP3, WAV, M4A, and FLAC files",
        "Built-in Tap Tempo counter and live audible metronome click",
        "One-click half-time (/2) and double-time (x2) BPM toggle",
        "Synced DAW delay and reverb millisecond chart (1/2, 1/4, 1/8, 1/16, dotted, triplet)",
        "100% private in-browser analysis with zero server uploads"
      ],
      "isPartOf": {
        "@type": "WebSite",
        "name": "deVee Music",
        "url": "https://www.devee-music.com/"
      },
      "creator": {
        "@type": "Organization",
        "name": "deVee Studio",
        "url": "https://www.devee-music.com"
      }
    },
    {
      "@type": "FAQPage",
      "@id": "https://bpm-calculator.devee-music.com/#faq",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "How do I find the exact BPM of an audio file?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Drop any MP3, WAV, M4A, or FLAC into BPM Calculator to detect its exact tempo locally in your browser within seconds, complete with half-time and double-time toggles."
          }
        },
        {
          "@type": "Question",
          "name": "How are DAW delay and reverb millisecond times calculated?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "A quarter note equals 60,000 divided by the BPM in milliseconds. BPM Calculator automatically generates synced 1/2, 1/4, 1/8, 1/16, dotted, and triplet delay times you can copy in one click."
          }
        }
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`h-full ${inter.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body className="relative min-h-full flex flex-col bg-black text-white antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div className="relative z-10 flex flex-col min-h-full">
          <ToolHeader />
          {children}
        </div>
      </body>
    </html>
  );
}
