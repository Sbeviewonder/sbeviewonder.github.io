"use strict";

// Cards are visible by default, including when JavaScript is disabled.
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("entered");
      observer.unobserve(entry.target);
    }
  }, {threshold:0.12});
  for (const item of document.querySelectorAll("[data-reveal]")) observer.observe(item);
}

