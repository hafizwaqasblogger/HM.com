"use client";

import React from "react";

interface HmLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  inverted?: boolean;
}

export function HmLogo({
  size = "md",
  subtitle = "SEO Intent Architect",
  inverted = false,
}: HmLogoProps) {
  const iconBox =
    size === "lg" ? "w-10 h-10" : size === "sm" ? "w-7 h-7" : "w-9 h-9";
  const titleSize =
    size === "lg" ? "text-xl" : size === "sm" ? "text-sm" : "text-base";

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconBox} shrink-0 drop-shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="hmLogoGradient"
            x1="8"
            y1="6"
            x2="56"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#hmLogoGradient)" />
        <rect
          x="6"
          y="6"
          width="52"
          height="52"
          rx="12"
          stroke="white"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
        <path
          d="M16 19V45M16 32H29M29 19V45"
          stroke="white"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M35 45V21L41.5 32.5L48 21V45"
          stroke="white"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="19" r="2.2" fill="#A5F3FC" />
        <circle cx="29" cy="32" r="2.2" fill="#A5F3FC" />
        <circle cx="48" cy="21" r="2.2" fill="#A5F3FC" />
      </svg>

      <div className="leading-tight">
        <div
          className={`${titleSize} font-extrabold tracking-tight ${
            inverted ? "text-white" : "text-slate-900 dark:text-white"
          }`}
        >
          HM<span className="text-indigo-500 dark:text-indigo-400">.com</span>
        </div>
        {subtitle && (
          <div
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              inverted ? "text-slate-400" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
