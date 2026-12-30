/** A clock (never with a button on top: that is SPRINT's sign), the size and
 *  the colour of the text beside it */
export default function ClockIcon() {
  return (
    <svg className="clock-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7v5.5l3.5 2" />
    </svg>
  );
}
