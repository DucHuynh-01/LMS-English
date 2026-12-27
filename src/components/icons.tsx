/** Icon nét cho khu giáo viên và trang đăng nhập, khung 24×24 */
const paths = {
  overview: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  compose: 'M12 20h8M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z',
  exams: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5',
  classes:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.4a3.5 3.5 0 0 1 0 6.2M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  results: 'M9 4H5v17h14V4h-4M9 2.5h6v4H9zM8.5 14l2.5 2.5 4.5-5',
  care: 'M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6.2-8.5 11.1-8.5 11.1z',
  scores: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16',
  reports: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  logout: 'M14 4H5v16h9M10 12h11M17.5 8.5 21 12l-3.5 3.5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  school: 'M12 4 2 9l10 5 10-5zM6 11.5V17c3.5 2.7 8.5 2.7 12 0v-5.5M22 9v6',
  inbox: 'M4 4h16v16H4zM4 14h4.5l1.5 2.5h4l1.5-2.5H20',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5a7.5 7.5 0 0 1 15 0',
  mail: 'M3 5h18v14H3zM3 6.500l9 7 9-7',
  calendar: 'M4 5.5h16V20H4zM4 10h16M8 3v4M16 3v4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3.5 2',
  lock:'M5 11h14v10H5zM8 11V7.500a4 4 0 0 1 8 0V11M12 15v2',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
