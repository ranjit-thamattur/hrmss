import { lazy, Suspense } from 'react';
const Workspace = lazy(() => import('./AttendanceLeave.jsx').then(module => ({ default: module.AttendanceLeaveWorkspace })));
export function AttendanceLeaveWorkspace(props) {
  return <Suspense fallback={<p role="status">Opening attendance and leave…</p>}><Workspace {...props} /></Suspense>;
}
