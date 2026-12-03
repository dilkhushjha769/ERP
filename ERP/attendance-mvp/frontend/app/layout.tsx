import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { default: 'Maple Grove School', template: '%s | Maple Grove School' },
  description: 'Teacher workspace for taking class attendance.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body style={{ margin: 0 }}>{children}</body></html>
}
