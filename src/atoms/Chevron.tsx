/** The app's arrowhead (carousels, «back», the rows that open): to the right,
 *  or `back`. Without `width`, its line is the CSS's */
export default function Chevron({ back = false, width, className }: { back?: boolean; width?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        {...(width ? { fill: "none", stroke: "currentColor", strokeWidth: width, strokeLinecap: "round", strokeLinejoin: "round" } : {})}
      />
    </svg>
  );
}
