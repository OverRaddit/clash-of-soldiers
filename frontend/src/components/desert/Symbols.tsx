export default function Symbols() {
  return (
    <svg style={{ position: 'absolute', width: 0, height: 0 }}>
      <defs>
        <symbol id="eye" viewBox="0 0 100 75">
          <g stroke="currentColor" strokeWidth="5" fill="none">
            <path d="M5 24Q33 -3 66 16L95 21M9 35Q30 12 60 29L90 38 65 37Q38 56 9 35ZM34 45V67L40 59V45M48 44Q64 79 78 57Q80 48 70 51" />
          </g>
          <circle cx="38" cy="33" r="10" fill="currentColor" />
        </symbol>
        <symbol id="drop" viewBox="0 0 24 24">
          <path d="M12 2C10 6 5 10 5 15a7 7 0 0014 0C19 10 14 6 12 2ZM9 15q0 3 3 3" />
        </symbol>
        <symbol id="gas" viewBox="0 0 24 24">
          <path d="M4 21V4h10v17M2 21h14M4 11h10M14 13q3-1 3 3t4 0V8l-4-4m4 6q-4 0-3-4" />
        </symbol>
        <symbol id="book" viewBox="0 0 24 24">
          <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
        </symbol>
        <symbol id="cards" viewBox="0 0 24 24">
          <rect x="9" y="4" width="12" height="16" rx="2" />
          <path d="M6 7l-4 1 3 13 4-1m6-11 2 3-2 3-2-3Z" />
        </symbol>
      </defs>
    </svg>
  );
}
