/** Re-mounts on every navigation inside the app, so each page eases in. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter h-full min-h-0 min-w-0">{children}</div>;
}
