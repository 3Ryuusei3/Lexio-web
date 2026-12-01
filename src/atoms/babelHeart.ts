/**
 * BABEL, an extra life won: a big heart beats in the middle of the screen
 * and flies to the lives pill, which bumps; `done` when it lands (then the
 * screen can move on).
 */
export function flyHeart(done: () => void) {
  const to = document.querySelector(".babel-purse__lives");
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!to || reduced) {
    done();
    return;
  }
  const b = to.getBoundingClientRect();
  const x0 = window.innerWidth / 2;
  const y0 = window.innerHeight / 2;
  const heart = document.createElement("span");
  heart.className = "babel-fx__heart";
  heart.style.left = `${x0}px`;
  heart.style.top = `${y0}px`;
  heart.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.6 1.2 5.4 3.2 1.8-2 3.2-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  document.body.appendChild(heart);
  const dx = b.left + b.width / 2 - x0;
  const dy = b.top + b.height / 2 - y0;
  const anim = heart.animate(
    [
      { transform: "translate(-50%, -50%) scale(0.2)", opacity: 0, offset: 0 },
      { transform: "translate(-50%, -50%) scale(1.25)", opacity: 1, offset: 0.25 },
      { transform: "translate(-50%, -50%) scale(0.95)", opacity: 1, offset: 0.38 },
      { transform: "translate(-50%, -50%) scale(1.15)", opacity: 1, offset: 0.5 },
      {
        transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.2)`,
        opacity: 0.9,
        offset: 1,
      },
    ],
    { duration: 1300, easing: "ease-in-out", fill: "both" },
  );
  anim.onfinish = () => {
    heart.remove();
    to.animate?.([{ scale: "1" }, { scale: "1.3" }, { scale: "1" }], { duration: 320 });
    setTimeout(done, 280);
  };
}
