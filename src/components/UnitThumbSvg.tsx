export function UnitThumbSvg({ templateId }: { templateId: string }) {
  const stroke = 'currentColor';
  if (templateId === 'base-drawers') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="8" y="8" width="32" height="30" rx="1" />
        <line x1="8" y1="18" x2="40" y2="18" />
        <line x1="8" y1="28" x2="40" y2="28" />
        <line x1="19" y1="13" x2="29" y2="13" />
        <line x1="19" y1="23" x2="29" y2="23" />
        <line x1="19" y1="33" x2="29" y2="33" />
        <line x1="12" y1="38" x2="12" y2="43" />
        <line x1="36" y1="38" x2="36" y2="43" />
      </svg>
    );
  }
  if (templateId === 'base-sink') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <path d="M12 10 L36 10 M24 10 L24 6 Q24 4 27 4" />
        <rect x="7" y="12" width="34" height="26" rx="1" />
        <line x1="24" y1="12" x2="24" y2="38" />
        <line x1="21" y1="19" x2="21" y2="25" />
        <line x1="27" y1="19" x2="27" y2="25" />
        <line x1="11" y1="38" x2="11" y2="43" />
        <line x1="37" y1="38" x2="37" y2="43" />
      </svg>
    );
  }
  if (templateId === 'wall-simple') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="8" y="8" width="32" height="26" rx="1" />
        <line x1="24" y1="8" x2="24" y2="34" />
        <line x1="21" y1="24" x2="21" y2="30" />
        <line x1="27" y1="24" x2="27" y2="30" />
        <line x1="4" y1="40" x2="44" y2="40" strokeDasharray="3 3" opacity={0.45} />
      </svg>
    );
  }
  if (templateId === 'tall-pantry') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="13" y="4" width="22" height="36" rx="1" />
        <line x1="13" y1="22" x2="35" y2="22" strokeDasharray="2 2" opacity={0.6} />
        <line x1="31" y1="18" x2="31" y2="26" />
        <line x1="16" y1="40" x2="16" y2="44" />
        <line x1="32" y1="40" x2="32" y2="44" />
      </svg>
    );
  }
  if (templateId === 'wardrobe-sliding') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="5" y="5" width="38" height="38" rx="1" />
        <rect x="7" y="7" width="19" height="34" opacity={0.75} />
        <rect x="22" y="7" width="19" height="34" />
        <line x1="24" y1="19" x2="24" y2="29" />
      </svg>
    );
  }
  if (templateId === 'wardrobe-hinged') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="7" y="5" width="34" height="38" rx="1" />
        <line x1="24" y1="5" x2="24" y2="43" />
        <line x1="21" y1="20" x2="21" y2="28" />
        <line x1="27" y1="20" x2="27" y2="28" />
      </svg>
    );
  }
  if (templateId === 'base-stove') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <line x1="11" y1="10" x2="37" y2="10" strokeWidth={2.2} />
        <circle cx="16" cy="7" r="1.4" />
        <circle cx="24" cy="7" r="1.8" />
        <circle cx="32" cy="7" r="1.4" />
        <rect x="7" y="12" width="34" height="26" rx="1" />
        <line x1="7" y1="25" x2="41" y2="25" />
        <line x1="19" y1="18" x2="29" y2="18" />
        <line x1="19" y1="31" x2="29" y2="31" />
        <line x1="11" y1="38" x2="11" y2="43" />
        <line x1="37" y1="38" x2="37" y2="43" />
      </svg>
    );
  }
  if (templateId === 'wall-hood') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="8" y="6" width="32" height="22" rx="1" />
        <line x1="24" y1="6" x2="24" y2="28" />
        <path d="M12 28 L36 28 L40 34 L8 34 Z" />
        <line x1="14" y1="38" x2="14" y2="42" strokeDasharray="2 2" opacity={0.5} />
        <line x1="24" y1="38" x2="24" y2="42" strokeDasharray="2 2" opacity={0.5} />
        <line x1="34" y1="38" x2="34" y2="42" strokeDasharray="2 2" opacity={0.5} />
      </svg>
    );
  }
  if (templateId === 'tall-oven') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="12" y="4" width="24" height="36" rx="1" />
        <rect x="15" y="13" width="18" height="8" rx="0.5" />
        <rect x="15" y="23" width="18" height="10" rx="0.5" />
        <line x1="18" y1="25.5" x2="30" y2="25.5" />
        <line x1="15" y1="40" x2="15" y2="44" />
        <line x1="33" y1="40" x2="33" y2="44" />
      </svg>
    );
  }
  if (templateId === 'base-corner-l') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <path d="M8 8 H40 V24 H24 V40 H8 Z" />
        <line x1="8" y1="24" x2="24" y2="24" strokeDasharray="2 2" opacity={0.55} />
      </svg>
    );
  }
  if (templateId === 'base-corner-blind') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="6" y="10" width="36" height="28" rx="1" />
        <line x1="25" y1="10" x2="25" y2="38" />
        <line x1="9" y1="13" x2="22" y2="35" opacity={0.35} />
        <line x1="29" y1="18" x2="29" y2="26" />
      </svg>
    );
  }
  if (templateId === 'tall-fridge') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="9" y="4" width="30" height="40" rx="1" />
        <line x1="9" y1="14" x2="39" y2="14" />
        <line x1="24" y1="4" x2="24" y2="14" />
        <rect x="13" y="17" width="22" height="24" strokeDasharray="2 2" opacity={0.55} />
      </svg>
    );
  }
  if (templateId === 'base-dishwasher') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="10" y="9" width="28" height="29" rx="1" />
        <line x1="10" y1="16" x2="38" y2="16" />
        <line x1="18" y1="19" x2="30" y2="19" />
        <circle cx="24" cy="28" r="5" strokeDasharray="2 2" opacity={0.6} />
      </svg>
    );
  }
  if (templateId === 'base-island') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <line x1="4" y1="12" x2="44" y2="12" strokeWidth={2.4} />
        <rect x="7" y="14" width="34" height="22" rx="1" />
        <line x1="18" y1="14" x2="18" y2="36" />
        <line x1="30" y1="14" x2="30" y2="36" />
        <line x1="11" y1="36" x2="11" y2="41" />
        <line x1="37" y1="36" x2="37" y2="41" />
      </svg>
    );
  }
  if (templateId === 'trim-filler') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="20" y="6" width="8" height="36" rx="0.5" />
        <line x1="20" y1="14" x2="28" y2="20" opacity={0.45} />
        <line x1="20" y1="26" x2="28" y2="32" opacity={0.45} />
      </svg>
    );
  }
  if (templateId === 'trim-plinth' || templateId === 'trim-crown') {
    return (
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
        <rect x="4" y={templateId === 'trim-crown' ? 12 : 28} width="40" height="8" rx="0.5" />
        <line x1="10" y1={templateId === 'trim-crown' ? 20 : 28} x2="38" y2={templateId === 'trim-crown' ? 20 : 28} strokeDasharray="3 3" opacity={0.45} />
      </svg>
    );
  }
  // default base-simple
  return (
    <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" fill="none" stroke={stroke} strokeWidth={1.6}>
      <rect x="8" y="8" width="32" height="30" rx="1" />
      <line x1="24" y1="8" x2="24" y2="38" />
      <line x1="21" y1="15" x2="21" y2="21" />
      <line x1="27" y1="15" x2="27" y2="21" />
      <line x1="12" y1="38" x2="12" y2="43" />
      <line x1="36" y1="38" x2="36" y2="43" />
    </svg>
  );
}
