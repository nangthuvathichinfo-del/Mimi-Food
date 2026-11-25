/**
 * Hình minh họa món ăn cho "What should I eat today?" (vẽ tay bằng SVG, cùng phong cách 4 ô ở Home,
 * không dùng ảnh ngoài nên không lo bản quyền, chạy cả khi offline, rất nhẹ).
 * Mỗi món chọn sẵn có một hình theo id; món AI gợi ý dùng hình đĩa chung.
 */
import type { ComponentType, ReactNode } from "react";

function Plate({ children, bg = "#FFF4E8" }: { children: ReactNode; bg?: string }) {
  return (
    <svg className="dish-art" viewBox="0 0 96 80" aria-hidden="true">
      <rect width="96" height="80" rx="14" fill={bg} />
      <ellipse cx="48" cy="43" rx="36" ry="33" fill="#E9DDCF" />
      <circle cx="48" cy="40" r="34" fill="#fff" />
      <circle cx="48" cy="40" r="27" fill="#FFFCF7" stroke="#F1E7DB" strokeWidth="1.5" />
      {children}
    </svg>
  );
}

const Broccoli = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-2 4 L-3 12 H3 L2 4Z" fill="#8CC084" />
    <circle cx="-5" cy="0" r="5" fill="#2E9D57" />
    <circle cx="5" cy="0" r="5" fill="#2E9D57" />
    <circle cx="0" cy="-5" r="6" fill="#3DB36A" />
    <circle cx="0" cy="2" r="4.5" fill="#3DB36A" />
  </g>
);

function EggsToast() {
  return (
    <Plate bg="#FFF3D6">
      <g transform="rotate(-8 46 40)">
        <rect x="26" y="20" width="40" height="40" rx="9" fill="#C98A3E" />
        <rect x="30" y="24" width="32" height="32" rx="6" fill="#F2CF8F" />
      </g>
      <path d="M34 36c-2-8 6-14 13-11 6-4 15 1 13 9 5 5 0 14-8 13-5 5-14 3-15-3-6-1-7-6-3-8z" fill="#fff" stroke="#F3EBDD" />
      <circle cx="47" cy="38" r="7" fill="#FFB703" />
      <circle cx="45" cy="36" r="2" fill="#FFD35C" />
      <rect x="64" y="52" width="10" height="7" rx="2" fill="#FFE7A0" stroke="#F3CF6B" />
    </Plate>
  );
}

function ChickenRice() {
  return (
    <Plate bg="#E9F7EE">
      <ellipse cx="37" cy="47" rx="15" ry="12" fill="#F6F1E6" />
      {[[30, 44], [35, 50], [40, 43], [44, 50], [34, 40], [41, 54]].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2" ry="1" fill="#E6DCC8" />
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${44 + i * 7} ${22 + i * 2}) rotate(18)`}>
          <rect width="9" height="20" rx="4" fill="#D98A4B" />
          <path d="M2 5h5M2 10h5M2 15h5" stroke="#A85C2A" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      ))}
      <Broccoli x={62} y={48} s={0.9} />
      <Broccoli x={53} y={56} s={0.7} />
    </Plate>
  );
}

function TurkeySandwich() {
  return (
    <Plate bg="#FFEDE6">
      <path d="M22 56 L48 20 L50 56 Z" fill="#C98A3E" />
      <path d="M27 53 L47 26 L48 53 Z" fill="#F2D29B" />
      <path d="M52 22 L76 58 L50 58 Z" fill="#C98A3E" />
      <path d="M53 29 L71 55 L52 55 Z" fill="#F2D29B" />
      {/* lớp nhân lộ ra ở mép cắt */}
      <path d="M48 20 L50 56" stroke="#7CC66A" strokeWidth="3" strokeLinecap="round" />
      <path d="M50 22 L51.5 57" stroke="#F4A3A3" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M51 23 L52 57" stroke="#FFC542" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="30" cy="62" r="4" fill="#F05D4F" />
      <circle cx="30" cy="62" r="1.6" fill="#FFB3A7" />
    </Plate>
  );
}

function SalmonPotatoes() {
  return (
    <Plate bg="#FFEDE3">
      <g transform="rotate(-12 44 32)">
        <rect x="26" y="22" width="36" height="20" rx="9" fill="#F48C6A" />
        <path d="M33 24l-3 16M41 23l-3 18M49 23l-3 18M57 24l-3 16" stroke="#FFD2C2" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <ellipse cx="34" cy="54" rx="7" ry="5" fill="#E8B04A" transform="rotate(-20 34 54)" />
      <ellipse cx="45" cy="57" rx="7" ry="5" fill="#EDBD5C" transform="rotate(15 45 57)" />
      <circle cx="58" cy="52" r="4.5" fill="#F77F00" />
      <circle cx="58" cy="52" r="1.8" fill="#FFA94D" />
      <circle cx="66" cy="44" r="4" fill="#F77F00" />
      <circle cx="66" cy="44" r="1.6" fill="#FFA94D" />
      <Broccoli x={68} y={58} s={0.6} />
    </Plate>
  );
}

function OatmealBanana() {
  return (
    <Plate bg="#FFF6DA">
      <circle cx="48" cy="40" r="24" fill="#8FB3FF" />
      <circle cx="48" cy="40" r="20" fill="#EAD7B0" />
      {[[40, 34], [55, 33], [44, 48], [58, 46], [36, 43], [50, 40]].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.2" ry="1.2" fill="#D6BE8F" />
      ))}
      {[[43, 36], [52, 37], [47, 45], [56, 43]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="5" fill="#FFF1A8" stroke="#F1D46A" />
          <circle cx={x} cy={y} r="1.2" fill="#C9A646" />
        </g>
      ))}
    </Plate>
  );
}

/** Hình chung cho món AI gợi ý: đĩa trống, dao nĩa và ngôi sao nhỏ. */
export function IdeaArt() {
  return (
    <svg className="dish-art" viewBox="0 0 96 80" aria-hidden="true">
      <rect width="96" height="80" rx="14" fill="#EEF2FF" />
      <circle cx="48" cy="40" r="24" fill="#fff" />
      <circle cx="48" cy="40" r="17" fill="#F7F8FF" stroke="#E2E7FA" strokeWidth="1.5" />
      <path d="M16 22v12M13 22v8a3 3 0 0 0 6 0v-8M16 34v24" stroke="#8B9AD8" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M80 22c-4 4-4 14 0 16v20" stroke="#8B9AD8" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M48 30l2.6 6.4 6.4 2.6-6.4 2.6L48 48l-2.6-6.4L39 39l6.4-2.6z" fill="#FF8A3D" />
    </svg>
  );
}

const BY_ID: Record<string, ComponentType> = {
  "eggs-toast": EggsToast,
  "chicken-rice": ChickenRice,
  "turkey-sandwich": TurkeySandwich,
  "salmon-potatoes": SalmonPotatoes,
  "oatmeal-banana": OatmealBanana,
};

export function DishArt({ id }: { id: string }) {
  const Art = BY_ID[id] ?? IdeaArt;
  return <Art />;
}
