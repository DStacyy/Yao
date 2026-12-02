import React, { useEffect, useState } from "react";
import { Disc3 } from "lucide-react";
import { toAssetUrl } from "../../services/tauriBridge";
import { deterministicStringHue } from "../../utils/formatters";

interface ArtworkImageProps {
  artworkPath?: string | null;
  title: string;
  subtitle?: string;
  className?: string;
  limitProcessing?: boolean;
  reactiveGlow?: boolean;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = React.memo(
  ({
    artworkPath,
    title,
    subtitle = "",
    className = "",
    limitProcessing = false,
  }) => {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      setFailed(false);
    }, [artworkPath]);

    const src = artworkPath && !failed ? toAssetUrl(artworkPath) : "";

    if (src) {
      return (
        <div className={`yao-artwork-box ${className}`}>
          <img
            src={src}
            alt={title}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setFailed(true)}
            className="yao-artwork-img"
          />
        </div>
      );
    }

    const hue = deterministicStringHue(`${title}-${subtitle}`);
    const hue2 = (hue + 48) % 360;
    const initial = (title.trim()[0] || "Y").toUpperCase();

    return (
      <div
        className={`yao-artwork-box yao-artwork-fallback ${className}`}
        style={
          limitProcessing
            ? { background: "var(--yao-surface-elevated)" }
            : {
                background: `linear-gradient(135deg, hsl(${hue}, 42%, 20%) 0%, hsl(${hue2}, 48%, 12%) 100%)`,
              }
        }
        aria-label={title}
      >
        <span className="yao-artwork-monogram">{initial}</span>
        {!limitProcessing && (
          <Disc3 size={18} className="yao-artwork-disc-icon" />
        )}
      </div>
    );
  }
);

ArtworkImage.displayName = "ArtworkImage";
