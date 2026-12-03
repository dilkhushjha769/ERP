import type { Metadata } from 'next'
import Workspace from './workspace'
import './attendance.css'

export const metadata: Metadata = { title: 'Attendance' }

export default function AttendancePage() {
  return <Workspace />
}
