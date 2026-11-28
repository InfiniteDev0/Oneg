"use client";

// Oneg's stand-in for beUI's Tooltip in the Availability Scheduler: the hint as the button's own
// title (the icon buttons already carry their full name for screen readers).

import { cloneElement, isValidElement } from "react";

export function Tooltip({ content, children }) {
  return isValidElement(children) ? cloneElement(children, { title: content }) : children;
}
