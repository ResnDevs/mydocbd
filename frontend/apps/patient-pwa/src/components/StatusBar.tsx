interface StatusBarProps {
  dark?: boolean;
}

export function StatusBar({ dark = false }: StatusBarProps) {
  return (
    <div className={`statusbar${dark ? ' on-dark' : ''}`}>
      <span className="time">9:41</span>
      <span className="icons">
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none">
          <path
            d="M2 17h2v3H2zM6 13h2v7H6zM10 9h2v11h-2zM14 5h2v15h-2zM18 2h2v18h-2z"
            opacity=".95"
          />
        </svg>
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none">
          <path d="M12 4C7 4 3 7 1 10l11 11L23 10c-2-3-6-6-11-6z" opacity=".9" />
        </svg>
        <svg viewBox="0 0 26 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="1" y="7" width="19" height="10" rx="2.5" />
          <rect x="3" y="9" width="13" height="6" rx="1" fill="currentColor" stroke="none" />
          <path d="M22 10v4" strokeWidth="2.4" />
        </svg>
      </span>
    </div>
  );
}
