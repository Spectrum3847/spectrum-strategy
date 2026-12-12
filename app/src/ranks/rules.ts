export interface Bonus {
  id: string;
  label: string;
  kind: "fuel" | "tower";
  threshold: number;
  rp: number;
  tba: RegExp;
}

export interface RankRules {
  win: number;
  tie: number;
  bonuses: Bonus[];
  byEventType: Record<number, Record<string, number>>;
  confirmed: boolean;
}

export const rankRules: RankRules = {
  win: 3,
  tie: 1,
  bonuses: [
    {
      id: "energized",
      label: "Energized",
      kind: "fuel",
      threshold: 100,
      rp: 1,
      tba: /energi[sz]ed/i,
    },
    {
      id: "supercharged",
      label: "Supercharged",
      kind: "fuel",
      threshold: 360,
      rp: 1,
      tba: /supercharged/i,
    },
    {
      id: "traversal",
      label: "Traversal",
      kind: "tower",
      threshold: 50,
      rp: 1,
      tba: /traversal/i,
    },
  ],
  byEventType: {
    2: { energized: 240, supercharged: 360, traversal: 50 },
    3: { energized: 360, supercharged: 500, traversal: 50 },
    5: { energized: 240, supercharged: 360, traversal: 50 },
  },
  confirmed: false,
};
