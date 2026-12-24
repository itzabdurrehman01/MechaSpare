// src/utils/flyToCart.js
// Sends a copy of the part's picture in an arc to the cart button, so it's
// clear where the part went. Does nothing with reduced motion or no cart icon.
export const flyToCart = (img) => {
  const cart = document.querySelector('.icon-btn--cart');
  if (!img || !cart || !img.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = img.getBoundingClientRect();
  const b = cart.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const size = Math.min(a.width, a.height, 200);
  const ghost = img.cloneNode();
  ghost.removeAttribute('loading');
  ghost.className = 'fly-part';
  ghost.alt = '';
  ghost.style.width = `${size}px`;
  ghost.style.height = `${size}px`;
  document.body.appendChild(ghost);
  const x0 = a.left + a.width / 2 - size / 2;
  const y0 = a.top + a.height / 2 - size / 2;
  const x1 = b.left + b.width / 2 - size / 2;
  const y1 = b.top + b.height / 2 - size / 2;
  const at = (x, y, s, r) => `translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`;
  const anim = ghost.animate([
    { transform: at(x0, y0, 1, 0), opacity: 1 },
    { transform: at(x0 + (x1 - x0) * 0.45, Math.min(y0, y1) + Math.abs(y1 - y0) * 0.12, 0.6, -14), opacity: 1, offset: 0.55 },
    { transform: at(x1, y1, 0.1, 10), opacity: 0.6 },
  ], { duration: 620, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' });
  const done = () => {
    ghost.remove();
    cart.classList.add('is-hit');
    setTimeout(() => cart.classList.remove('is-hit'), 450);
  };
  anim.onfinish = done;
  anim.oncancel = () => ghost.remove();
};
