import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Commonroom — a little space for big ideas', description: 'A shared whiteboard for thinking, sketching, and making things together.' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
