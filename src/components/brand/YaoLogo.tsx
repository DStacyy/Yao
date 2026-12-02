import React from "react";

interface YaoLogoProps {
  size?: number;
  showWordmark?: boolean;
  compact?: boolean;
  retroMode?: boolean;
  onClick?: () => void;
}

/**
 * Minimalist bold geometric "Y" emblem on deep obsidian black background.
 * Clicking 7 times rapidly toggles Yao's Retro Pixel Player Easter egg.
 */
export const YaoLogo: React.FC<YaoLogoProps> = ({
  size = 34,
  showWordmark = true,
  compact = false,
  retroMode = false,
  onClick,
}) => {
  return (
    <button
      type="button"
      className="yao-brand-btn"
      onClick={onClick}
      title="Yao — Local Music Player (Tip: click 7x for a surprise)"
    >
      <span
        className="yao-logo-mark"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx={retroMode ? "4" : "14"}
            fill="#050608"
            stroke="#242B3D"
            strokeWidth="2"
          />
          <path
            d="M16.5 16H25.5L32 28.5L38.5 16H47.5L35.8 36V48H28.2V36L16.5 16Z"
            fill="#F8FAFC"
          />
        </svg>
      </span>
      {showWordmark && !compact && (
        <span className="yao-brand-text-wrap">
          <span className="yao-brand-name">Yao</span>
          {retroMode && <span className="yao-retro-tag">8-BIT</span>}
        </span>
      )}
    </button>
  );
};
