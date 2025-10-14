import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata = {
  title: 'Veteran Support Hub - Real Help for Veterans',
  description: 'Connect to non-VA resources for housing, food, legal aid, mental health, and job opportunities',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
