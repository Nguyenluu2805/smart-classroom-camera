import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Camera thông minh quản lý lớp học',
  description:
    'Hệ thống hỗ trợ theo dõi mức độ tập trung và tương tác trong lớp học bằng AI. Tác giả: Lưu Xuân Hoàng Nguyên.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#334155',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={inter.variable}>
      <body className={`${inter.className} min-h-screen bg-[#f4f6f9] text-slate-900 antialiased selection:bg-slate-200 selection:text-slate-900`}>
        {children}
      </body>
    </html>
  );
}
