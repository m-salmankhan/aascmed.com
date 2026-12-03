import { useEffect } from "react";
import type { RefObject } from "react";

/** Open the mobile navigation as a dialog after hydration, with a native disclosure fallback.
 */
export function useAnimatedNavigation(
  navRef: RefObject<HTMLElement | null>,
  detailsRef: RefObject<HTMLDetailsElement | null>,
  desktopRef: RefObject<HTMLUListElement | null>,
) {
  useEffect(() => {
    const nav = navRef.current;
    const details = detailsRef.current;
    const desktop = desktopRef.current;
    const summary = details?.querySelector("summary");
    const dialog = details?.querySelector("dialog");
    const closeButton = dialog?.querySelector("button");
    const lastLink = dialog?.querySelector<HTMLAnchorElement>("li:last-child a");
    if (!nav || !details || !desktop || !summary || !dialog?.showModal || !closeButton || !lastLink) return;
    if (!CSS.supports("selector(:modal)")) return;

    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let mobile = getComputedStyle(details).display !== "none";
    let motion: Animation | undefined;
    let closing = false;
    let focused = nav.contains(document.activeElement) ? document.activeElement : null;

    const reset = () => {
      motion?.cancel();
      motion = undefined;
      closing = false;
      details.open = false;
      if (dialog.matches(":modal")) {
        dialog.close();
        dialog.show();
      }
    };

    const open = (event: MouseEvent) => {
      // A disclosure opened before hydration keeps its native close action.
      if (!mobile || details.open || event.defaultPrevented) return;
      event.preventDefault();
      details.open = true;
      dialog.close();
      dialog.showModal();
      dialog.scrollTop = 0;
      closeButton.focus({ preventScroll: true });
      if (!reducedMotion.matches) {
        motion = dialog.animate([{ transform: "translateX(100%)" }, { transform: "none" }],
          { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    };

    const close = (event: Event) => {
      event.preventDefault();
      if (closing) return;
      const restoreFocus = () => {
        reset();
        summary.focus({ preventScroll: true });
      };
      if (reducedMotion.matches) {
        restoreFocus();
        return;
      }
      const transform = getComputedStyle(dialog).transform;
      motion?.cancel();
      closing = true;
      const exit = dialog.animate([{ transform }, { transform: "translateX(100%)" }],
        { duration: 240, easing: "ease-in", fill: "forwards" });
      motion = exit;
      exit.finished.then(() => { if (motion === exit) restoreFocus(); }, () => {});
    };

    const wrapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog.matches(":modal")) return;
      const first = event.shiftKey ? closeButton : lastLink;
      const next = event.shiftKey ? lastLink : closeButton;
      if (document.activeElement === first) {
        event.preventDefault();
        next.focus();
      }
    };
    const rememberFocus = (event: FocusEvent) => {
      focused = event.target instanceof Element && nav.contains(event.target) ? event.target : null;
    };
    const forgetOrdinaryBlur = (event: FocusEvent) => {
      // A layout switch can hide the focused link before ResizeObserver runs.
      // Retain only that hidden target; an ordinary blur means the user left it.
      if (event.target instanceof Element && event.target.getClientRects().length) focused = null;
    };
    const motionChanged = () => { if (reducedMotion.matches) motion?.finish(); };

    // A native menu may have been opened on mobile and resized before hydration.
    // Preserve that interaction only when CSS still selects the mobile layout.
    if (!mobile) reset();
    const observer = new ResizeObserver(() => {
      const nextMobile = getComputedStyle(details).display !== "none";
      if (nextMobile === mobile) return;
      mobile = nextMobile;
      if (nextMobile) {
        if (desktop.contains(focused)) summary.focus();
      } else {
        const restoreFocus = dialog.matches(":modal") || details.contains(focused);
        reset();
        if (restoreFocus) desktop.querySelector("a")?.focus();
      }
    });
    observer.observe(nav);
    summary.setAttribute("aria-haspopup", "dialog");
    summary.addEventListener("click", open);
    closeButton.addEventListener("click", close);
    dialog.addEventListener("cancel", close);
    dialog.addEventListener("keydown", wrapTab);
    window.addEventListener("pagehide", reset);
    nav.addEventListener("focusout", forgetOrdinaryBlur);
    document.addEventListener("focusin", rememberFocus);
    reducedMotion.addEventListener("change", motionChanged);
    return () => {
      reset();
      observer.disconnect();
      summary.removeAttribute("aria-haspopup");
      summary.removeEventListener("click", open);
      closeButton.removeEventListener("click", close);
      dialog.removeEventListener("cancel", close);
      dialog.removeEventListener("keydown", wrapTab);
      window.removeEventListener("pagehide", reset);
      nav.removeEventListener("focusout", forgetOrdinaryBlur);
      document.removeEventListener("focusin", rememberFocus);
      reducedMotion.removeEventListener("change", motionChanged);
    };
  }, [navRef, detailsRef, desktopRef]);
}
