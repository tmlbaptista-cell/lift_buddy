import React, { useState } from 'react';
import { ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';
import { useLiftBuddy } from '../hooks/useLiftBuddy';
import { contentOn, hexLuminance, mutedOn, skinRadius, type Palette, type SkinId } from '../theme/skins';
import { Caption, TascaDialog } from './Mascots';

export function chunkyStyle(
  skin: SkinId,
  palette: Palette,
  color: string,
  opts?: { radius?: number; border?: number; shadow?: number; shadowColor?: string }
): React.CSSProperties {
  const r = skinRadius(skin, opts?.radius ?? 18);
  const border = opts?.border ?? 2.5;
  const shadow = opts?.shadow ?? 5;
  const shadowColor = opts?.shadowColor ?? palette.shadow;
  const bevelAlpha = skin === 'tasca' ? 0.16 : 0.45;
  const shadows: string[] = [];
  if (shadow > 0) shadows.push(`0 ${shadow}px 0 ${shadowColor}`);
  shadows.push(`inset 0 2px 0 rgba(255, 255, 255, ${bevelAlpha})`);
  return {
    backgroundColor: color,
    color: contentOn(skin, color),
    borderRadius: `${r}px`,
    border: `${border}px solid ${palette.ink}`,
    boxShadow: shadows.join(', '),
  };
}

export function outlinedStyle(
  skin: SkinId,
  palette: Palette,
  color?: string,
  opts?: { radius?: number; border?: number; shadow?: number }
): React.CSSProperties {
  const fill = color ?? palette.white;
  const r = skinRadius(skin, opts?.radius ?? 16);
  const border = opts?.border ?? 2.5;
  const shadow = opts?.shadow ?? 3;
  const bevelAlpha = skin === 'tasca' ? 0.12 : 0.4;
  return {
    backgroundColor: fill,
    color: contentOn(skin, fill),
    borderRadius: `${r}px`,
    border: `${border}px solid ${palette.ink}`,
    boxShadow:
      shadow > 0
        ? `0 ${shadow}px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, ${bevelAlpha})`
        : undefined,
  };
}

export const ChunkyButton: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  color?: string;
  enabled?: boolean;
  height?: number;
  fontSize?: number;
  className?: string;
  type?: 'button' | 'submit';
}> = ({
  children,
  onClick,
  color,
  enabled = true,
  height = 54,
  fontSize = 18,
  className = '',
  type = 'button',
}) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const fill = enabled ? (color ?? palette.orange) : palette.grey;
  const textColor = enabled ? contentOn(skin, fill) : mutedOn(skin, fill);
  const isDarkText = hexLuminance(textColor) < 0.35;
  const r = skinRadius(skin, 999);
  const bevel = skin === 'tasca' ? 0.25 : 0.45;
  return (
    <button
      type={type}
      disabled={!enabled}
      onClick={enabled ? onClick : undefined}
      style={{
        minHeight: `${height}px`,
        backgroundColor: fill,
        color: textColor,
        borderRadius: `${r}px`,
        border: `2.5px solid ${palette.ink}`,
        boxShadow: enabled
          ? `0 5px 0 ${palette.shadow}, inset 0 2.5px 0 rgba(255, 255, 255, ${bevel})`
          : `0 2px 0 ${palette.shadow}`,
        fontSize: `${fontSize}px`,
      }}
      className={`px-6 font-title font-bold tracking-tight flex items-center justify-center gap-2 whitespace-nowrap transition-[transform,box-shadow,background-color] duration-150 select-none cursor-pointer disabled:cursor-not-allowed hover:-translate-y-[1px] active:translate-y-[3px] ${
        isDarkText ? 'lb-btn-text-light' : 'lb-btn-text-dark'
      } ${isTasca ? 'font-pixel tracking-wide' : ''} ${className}`}
    >
      {children}
    </button>
  );
};

export const RoundButton: React.FC<{
  onClick: () => void;
  ariaLabel: string;
  color?: string;
  size?: number;
  children: React.ReactNode;
  className?: string;
}> = ({ onClick, ariaLabel, color, size = 44, children, className = '' }) => {
  const { skin, palette } = useLiftBuddy();
  const fill = color ?? palette.white;
  const r = skinRadius(skin, 999);
  const effectiveSize = Math.max(40, size);
  const bevel = skin === 'tasca' ? 0.16 : 0.45;
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      style={{
        width: `${effectiveSize}px`,
        height: `${effectiveSize}px`,
        backgroundColor: fill,
        color: contentOn(skin, fill),
        borderRadius: `${r}px`,
        border: `2.5px solid ${palette.ink}`,
        boxShadow: `0 3.5px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, ${bevel})`,
      }}
      className={`shrink-0 flex items-center justify-center cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[2px] transition-[transform,background-color] duration-150 ${className}`}
    >
      {children}
    </button>
  );
};

export const Pill: React.FC<{
  children: React.ReactNode;
  color?: string;
  textColor?: string;
  bold?: boolean;
  onClick?: () => void;
  className?: string;
}> = ({ children, color, textColor, bold = true, onClick, className = '' }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const fill = color ?? palette.white;
  const radius = isTasca ? '6px' : '9999px';
  const bevel = skin === 'tasca' ? 0.15 : 0.35;
  const baseStyle: React.CSSProperties = {
    backgroundColor: fill,
    color: textColor ?? contentOn(skin, fill),
    borderRadius: radius,
    border: `2px solid ${palette.ink}`,
  };
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={{
          ...baseStyle,
          boxShadow: `0 2.5px 0 ${palette.shadow}, inset 0 1.5px 0 rgba(255, 255, 255, ${bevel})`,
        }}
        className={`px-3.5 py-1.5 min-h-[38px] text-[13px] ${
          bold ? 'font-bold' : 'font-semibold'
        } inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-[0.5px] active:translate-y-[1.5px] transition-[transform,background-color] duration-150 ${className}`}
      >
        {children}
      </button>
    );
  }
  return (
    <span
      style={{
        ...baseStyle,
        boxShadow: `0 1.5px 0 ${palette.shadow}`,
      }}
      className={`px-3 py-1 text-[12px] ${
        bold ? 'font-bold' : 'font-semibold'
      } inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${className}`}
    >
      {children}
    </span>
  );
};

export const ToggleChip: React.FC<{
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
  className?: string;
}> = ({ children, selected, onClick, className = '' }) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const fill = selected ? (isTasca ? palette.orange : palette.ink) : palette.white;
  const textColor = contentOn(skin, fill);
  return (
    <Pill
      color={fill}
      textColor={textColor}
      bold={selected}
      onClick={onClick}
      className={className}
    >
      {children}
    </Pill>
  );
};

export const ChunkyField: React.FC<{
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  type?: 'text' | 'number' | 'password' | 'url';
  inputMode?: 'text' | 'decimal' | 'numeric' | 'url';
  multiline?: boolean;
  rows?: number;
  className?: string;
}> = ({
  value,
  onChange,
  label,
  placeholder = '',
  type = 'text',
  inputMode,
  multiline = false,
  rows = 3,
  className = '',
}) => {
  const { skin, palette, isTasca } = useLiftBuddy();
  const radius = skinRadius(skin, 14);
  const commonStyle: React.CSSProperties = {
    backgroundColor: palette.white,
    color: contentOn(skin, palette.white),
    border: `2.5px solid ${palette.ink}`,
    borderRadius: `${radius}px`,
    boxShadow: isTasca
      ? `inset 0 2px 0 rgba(0, 0, 0, 0.35), 0 2px 0 ${palette.shadow}`
      : `inset 0 2px 0 rgba(20, 24, 36, 0.08), 0 2px 0 ${palette.shadow}`,
  };
  return (
    <label className={`block w-full ${className}`}>
      <span
        className="block text-[12px] font-bold mb-1.5 tracking-tight"
        style={{ color: palette.ink }}
      >
        {label}
      </span>
      {multiline ? (
        <textarea
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={commonStyle}
          className="w-full px-3.5 py-2.5 text-[15px] placeholder:opacity-55 resize-y transition-colors"
        />
      ) : (
        <input
          type={type}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={commonStyle}
          className="w-full min-h-[44px] px-3.5 py-2 text-[15px] placeholder:opacity-55 transition-colors"
        />
      )}
    </label>
  );
};

export const Bubble: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const { skin, palette, isDrama, isTasca, motion } = useLiftBuddy();
  if (isTasca) {
    return (
      <div key={text} className={`${motion ? 'anim-pop' : ''} ${className}`}>
        <TascaDialog text={text} />
      </div>
    );
  }
  if (isDrama) {
    return (
      <div key={text} className={`${motion ? 'anim-pop' : ''} ${className}`}>
        <Caption text={text} fontSize={21} />
      </div>
    );
  }
  return (
    <div
      key={text}
      style={chunkyStyle(skin, palette, palette.white, { radius: 18, shadow: 4 })}
      className={`relative px-4 py-3 ${motion ? 'anim-pop' : ''} ${className}`}
    >
      {/* Speech bubble pointer connecting to mascot */}
      <svg
        aria-hidden="true"
        width="13"
        height="17"
        viewBox="0 0 13 17"
        className="absolute -left-[12px] bottom-3.5 pointer-events-none"
      >
        <path d="M13 1 L1 8.5 L13 15 Z" fill={palette.white} />
        <path
          d="M13 1 L1 8.5 L13 15"
          fill="none"
          stroke={palette.ink}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      <p
        className="font-title font-bold text-[18px] leading-[1.3]"
        style={{ textShadow: '1px 1.5px 0 rgba(20, 24, 36, 0.12)' }}
      >
        {text}
      </p>
    </div>
  );
};

export const SectionTitle: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <h3 className={`font-title font-bold text-[16px] leading-[21px] tracking-tight ${className}`}>
    {children}
  </h3>
);

export const Switch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}> = ({ checked, onChange, disabled = false, ariaLabel }) => {
  const { palette } = useLiftBuddy();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      style={{
        backgroundColor: checked ? palette.orange : palette.grey,
        borderColor: palette.ink,
        boxShadow: `0 2.5px 0 ${palette.shadow}`,
      }}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
        disabled ? 'cursor-not-allowed' : ''
      }`}
    >
      <span
        style={{
          backgroundColor: checked ? palette.white : palette.ink,
          borderColor: palette.ink,
        }}
        className={`inline-block h-5 w-5 rounded-full border-2 transition-transform duration-150 ${
          checked ? 'translate-x-7' : 'translate-x-1'
        }`}
      />
    </button>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  dismissLabel: string;
  onConfirm: () => void;
  onDismiss: () => void;
}> = ({ open, title, body, confirmLabel, dismissLabel, onConfirm, onDismiss }) => {
  const { skin, palette, motion } = useLiftBuddy();
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-black/55 backdrop-blur-[2px]"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={chunkyStyle(skin, palette, palette.white, { radius: 22, shadow: 6 })}
        className={`w-full max-w-sm p-5 space-y-4 ${motion ? 'anim-pop' : ''}`}
      >
        <h3 className="font-title font-bold text-[21px] leading-snug">{title}</h3>
        <p className="text-[14px] leading-relaxed" style={{ color: mutedOn(skin, palette.white) }}>
          {body}
        </p>
        <div className="flex gap-2.5 pt-1">
          <ChunkyButton color={palette.white} fontSize={15} height={46} onClick={onDismiss} className="flex-1">
            {dismissLabel}
          </ChunkyButton>
          <ChunkyButton color={palette.orange} fontSize={15} height={46} onClick={onConfirm} className="flex-1">
            {confirmLabel}
          </ChunkyButton>
        </div>
      </div>
    </div>
  );
};

/** Reorderable vertical list supporting HTML drag-and-drop AND quick up/down arrows for accessibility/touch. */
export function ReorderableList<T>({
  items,
  keyOf,
  onMove,
  spacing = 8,
  renderItem,
}: {
  items: T[];
  keyOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  spacing?: number;
  renderItem: (
    item: T,
    index: number,
    dragging: boolean,
    handle: React.ReactNode
  ) => React.ReactNode;
}) {
  const { palette } = useLiftBuddy();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  return (
    <div className="flex flex-col" style={{ gap: `${spacing}px` }}>
      {items.map((item, i) => {
        const key = keyOf(item);
        const dragging = dragIndex === i || overIndex === i;
        const handle = (
          <div className="flex items-center pl-1.5 pr-1 shrink-0 select-none">
            <div className="flex flex-col -my-0.5">
              <button
                type="button"
                aria-label="Move up"
                disabled={i === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  onMove(i, i - 1);
                }}
                className="p-1 opacity-70 hover:opacity-100 disabled:opacity-20 cursor-pointer transition-opacity"
                style={{ color: palette.ink }}
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={i === items.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onMove(i, i + 1);
                }}
                className="p-1 opacity-70 hover:opacity-100 disabled:opacity-20 cursor-pointer transition-opacity"
                style={{ color: palette.ink }}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
            <span
              className="px-1 py-2 cursor-grab active:cursor-grabbing opacity-60 hover:opacity-95 transition-opacity"
              title="Drag to reorder"
              style={{ color: palette.ink }}
            >
              <GripHorizontal className="w-4 h-4" />
            </span>
          </div>
        );

        return (
          <div
            key={key}
            draggable={items.length > 1}
            onDragStart={(e) => {
              setDragIndex(i);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== i) {
                setOverIndex(i);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== i) {
                onMove(dragIndex, i);
              }
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
          >
            {renderItem(item, i, dragging, handle)}
          </div>
        );
      })}
    </div>
  );
}
