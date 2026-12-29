import React from "react";

interface EloraCrestProps {
  size?: "sm" | "md" | "lg";
  theme?: "dark" | "light";
  showWordmark?: boolean;
}

export function EloraCrest({
  size = "md",
  theme = "dark",
  showWordmark = true,
}: EloraCrestProps) {
  const iconDimensions = size === "sm" ? 34 : size === "lg" ? 76 : 44;
  const strokeColor =
    theme === "dark" ? "hsl(41, 54%, 60%)" : "hsl(39, 58%, 38%)";
  const textPrimary =
    theme === "dark" ? "hsl(38, 36%, 93%)" : "hsl(26, 20%, 11%)";

  return (
    <span className={`elora-crest elora-crest--${size}`}>
      <svg
        width={iconDimensions}
        height={iconDimensions}
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="elora-crest__emblem"
      >
        {/* Outer subtle laurel & star accents inspired by @elorajewels.lk crest */}
        <path
          d="M21 24C17 29 16 36 18 43"
          stroke={strokeColor}
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M59 24C63 29 64 36 62 43"
          stroke={strokeColor}
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.75"
        />
        {/* Laurel leaves left */}
        <ellipse
          cx="17.5"
          cy="29"
          rx="2.6"
          ry="1.2"
          transform="rotate(-42 17.5 29)"
          fill={strokeColor}
          opacity="0.8"
        />
        <ellipse
          cx="16.2"
          cy="35.5"
          rx="2.6"
          ry="1.2"
          transform="rotate(-18 16.2 35.5)"
          fill={strokeColor}
          opacity="0.8"
        />
        {/* Laurel leaves right */}
        <ellipse
          cx="62.5"
          cy="29"
          rx="2.6"
          ry="1.2"
          transform="rotate(42 62.5 29)"
          fill={strokeColor}
          opacity="0.8"
        />
        <ellipse
          cx="63.8"
          cy="35.5"
          rx="2.6"
          ry="1.2"
          transform="rotate(18 63.8 35.5)"
          fill={strokeColor}
          opacity="0.8"
        />

        {/* Faceted Diamond Outline */}
        <polygon
          points="27,21 53,21 62,33 40,62 18,33"
          stroke={strokeColor}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <polyline
          points="18,33 62,33"
          stroke={strokeColor}
          strokeWidth="1.05"
          opacity="0.55"
        />
        <polyline
          points="27,21 33,33 40,21 47,33 53,21"
          stroke={strokeColor}
          strokeWidth="1"
          strokeLinejoin="round"
          opacity="0.55"
        />

        {/* Calligraphic lowercase 'e' monogram */}
        <text
          x="40"
          y="46"
          textAnchor="middle"
          fill={strokeColor}
          fontFamily="var(--font-serif), Georgia, serif"
          fontStyle="italic"
          fontWeight="600"
          fontSize="24"
        >
          e
        </text>

        {/* Top 4-point star sparkle */}
        <path
          d="M40 9L41.1 12.9L45 14L41.1 15.1L40 19L38.9 15.1L35 14L38.9 12.9L40 9Z"
          fill={strokeColor}
        />
      </svg>

      {showWordmark && (
        <span className="elora-crest__text">
          <span
            className="elora-crest__title"
            style={{ color: textPrimary }}
          >
            ELORA
          </span>
          <span
            className="elora-crest__subtitle"
            style={{ color: strokeColor }}
          >
            • JEWELS •
          </span>
        </span>
      )}
    </span>
  );
}
