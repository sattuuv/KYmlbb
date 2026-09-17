import { IHero } from "@/lib/models/Hero";

export async function loadHeroes(): Promise<IHero[]> {
  try {
    const { connectToDatabase } = await import("@/lib/db/mongodb");
    await connectToDatabase();
    const Hero = (await import("@/lib/models/Hero")).default;
    return await Hero.find({}).lean<IHero[]>();
  } catch {
    const heroesData = await import("@/data/heroes.json").then((module) => module.default);
    return heroesData as unknown as IHero[];
  }
}
