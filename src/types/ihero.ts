export interface IHero {
  heroId: number;
  name: string;
  title: string;
  role: string;
  damageType: "physical" | "magic" | "mixed";
  playStyle: "burst" | "sustain" | "poke";
  mobility: "low" | "medium" | "high";
  crowdControl: "none" | "soft" | "hard";
  range: "melee" | "ranged";
  survivability: "low" | "medium" | "high";
  powerSpike: "early" | "mid" | "late";
  tags: string[];
  imageUrl: string;
  stats: {
    hp: number;
    physicalAttack: number;
    magicPower: number;
    physicalDef: number;
    magicDef: number;
  };
  skills: Array<{
    name: string;
    description: string;
    type: string;
  }>;
  updatedAt: string;
}
