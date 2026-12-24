export type OrderType = "none" | "rush" | "flank" | "hold" | "circle" | "spread" | "regroup";

export interface OrderInfo {
  label: string;
  color: string;
  hex: number;
  /** Behaviour hint shown in the dev console / debug overlays. */
  desc: string;
}

/** Squad orders issued by commanders (bosses, brutes, elites) to lower-ranked enemies. */
export const ORDERS: Record<OrderType, OrderInfo> = {
  none: { label: "", color: "#ffffff", hex: 0xffffff, desc: "No active order." },
  rush: { label: "RUSH!", color: "#ff4a3a", hex: 0xff4a3a, desc: "Charge the player head-on, faster." },
  flank: { label: "FLANK!", color: "#ffb347", hex: 0xffb347, desc: "Spread out and attack from the sides." },
  hold: { label: "HOLD!", color: "#62b0ff", hex: 0x62b0ff, desc: "Keep distance, strafe and volley-fire together." },
  circle: { label: "CIRCLE!", color: "#cf8bff", hex: 0xcf8bff, desc: "Orbit the player at range." },
  spread: { label: "SPREAD!", color: "#ff4ad8", hex: 0xff4ad8, desc: "Surround the player from every side." },
  regroup: { label: "REGROUP!", color: "#74e08a", hex: 0x74e08a, desc: "Pull back to the commander." },
};
