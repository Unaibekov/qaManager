import React, { useId } from "react";
import "../styles/bug-logo.css";

export default function BugLogo() {
  const gradientId = useId();
  const gradient = `url(#${gradientId})`;
  const antennaGradientId = `${gradientId}-antenna`;
  const legsGradientId = `${gradientId}-legs`;
  return (
    <svg
      className="bug-logo"
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#08F5ED" />
          <stop offset=".55" stopColor="#168CFF" />
          <stop offset="1" stopColor="#AD43FF" />
        </linearGradient>
        <linearGradient
          id={antennaGradientId}
          href={`#${gradientId}`}
          gradientUnits="userSpaceOnUse"
          x1="32"
          y1="12"
          x2="96"
          y2="29"
        />
        <linearGradient
          id={legsGradientId}
          href={`#${gradientId}`}
          gradientUnits="userSpaceOnUse"
          x1="8"
          y1="33"
          x2="120"
          y2="114"
        />
      </defs>
      <g
        fill="none"
        stroke={`url(#${legsGradientId})`}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          className="bug-antenna bug-antenna-left"
          stroke={`url(#${antennaGradientId})`}
          d="M51 29Q45 13 32 12"
        />
        <path
          className="bug-antenna bug-antenna-right"
          stroke={`url(#${antennaGradientId})`}
          d="M77 29Q83 13 96 12"
        />
        <path
          className="bug-leg bug-leg-front-left bug-step-a"
          d="M36 53 19 46 12 33"
        />
        <path
          className="bug-leg bug-leg-middle-left bug-step-b"
          d="M33 70 15 74 8 85"
        />
        <path
          className="bug-leg bug-leg-rear-left bug-step-a"
          d="M38 87 23 98 19 114"
        />
        <path
          className="bug-leg bug-leg-front-right bug-step-b"
          d="M92 53 109 46 116 33"
        />
        <path
          className="bug-leg bug-leg-middle-right bug-step-a"
          d="M95 70 113 74 120 85"
        />
        <path
          className="bug-leg bug-leg-rear-right bug-step-b"
          d="M90 87 105 98 109 114"
        />
      </g>
      <g fill={gradient}>
        <path className="bug-head" d="M43 43a21 21 0 0 1 42 0v3H43z" />
        <path className="bug-body" d="M60 53H46Q32 53 32 69v9q0 28 28 39z" />
        <path className="bug-body" d="M68 53h14q14 0 14 16v9q0 28-28 39z" />
      </g>
    </svg>
  );
}
