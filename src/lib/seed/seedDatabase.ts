/**
 * MLBB Counter Pro - Database Seeder
 * ------------------------------------
 * Seeds the MongoDB database with hero and item data.
 * Can be run as a script or triggered via API.
 *
 * Usage (via API): POST /api/seed
 * Usage (script): npx ts-node --compiler-options '{"module":"commonjs"}' src/lib/seed/seedDatabase.ts
 */

import { connectToDatabase } from "../db/mongodb";
import Hero from "../models/Hero";
import Item from "../models/Item";

import fs from 'fs';
import path from 'path';

type SeedHero = {
  heroId: number;
  name: string;
  role: string;
};

type SeedItem = {
  itemId: number;
  name: string;
  type: string;
};

function readJsonFile(filePath: string) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required data file is missing: ${path.basename(filePath)}`);
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error(`Data file must contain an array: ${path.basename(filePath)}`);
  }

  return parsed;
}

function validateHeroesData(data: unknown[]): SeedHero[] {
  const validHeroes = data.filter((hero): hero is SeedHero => {
    return (
      typeof hero === "object" &&
      hero !== null &&
      typeof (hero as SeedHero).heroId === "number" &&
      typeof (hero as SeedHero).name === "string" &&
      typeof (hero as SeedHero).role === "string"
    );
  });

  if (validHeroes.length === 0) {
    throw new Error("Hero data is empty or invalid. Aborting seed.");
  }

  return validHeroes;
}

function validateItemsData(data: unknown[]): SeedItem[] {
  const validItems = data.filter((item): item is SeedItem => {
    return (
      typeof item === "object" &&
      item !== null &&
      typeof (item as SeedItem).itemId === "number" &&
      typeof (item as SeedItem).name === "string" &&
      typeof (item as SeedItem).type === "string"
    );
  });

  if (validItems.length === 0) {
    throw new Error("Item data is empty or invalid. Aborting seed.");
  }

  return validItems;
}

export async function seedDatabase() {
  console.log("🌱 Seeding database...");

  await connectToDatabase();

  // Load data from generated JSON files
  const dataDir = path.join(process.cwd(), 'src', 'data');
  const heroesFile = path.join(dataDir, 'heroes.json');
  const itemsFile = path.join(dataDir, 'items.json');
  
  let heroesData: SeedHero[] = [];
  let itemsData: SeedItem[] = [];

  try {
    heroesData = validateHeroesData(readJsonFile(heroesFile));
    itemsData = validateItemsData(readJsonFile(itemsFile));
  } catch (err) {
    console.error("❌ Failed to validate data files. Did the scraper finish successfully?", err);
    throw err;
  }

  const heroNames = heroesData.map((hero) => hero.name);
  const itemNames = itemsData.map((item) => item.name);

  // Seed heroes using upsert, then clean up stale records after successful validation.
  const heroOps = heroesData.map((hero) => ({
    updateOne: {
      filter: { name: hero.name },
      update: { $set: hero },
      upsert: true,
    },
  }));
  const heroResult = await Hero.bulkWrite(heroOps);
  const staleHeroResult = await Hero.deleteMany({ name: { $nin: heroNames } });
  console.log(
    `✅ Upserted ${heroResult.upsertedCount} new heroes, modified ${heroResult.modifiedCount} existing heroes, removed ${staleHeroResult.deletedCount} stale heroes (total ${heroesData.length})`
  );

  // Seed items using upsert, then clean up stale records after successful validation.
  const itemOps = itemsData.map((item) => ({
    updateOne: {
      filter: { name: item.name },
      update: { $set: item },
      upsert: true,
    },
  }));
  const itemResult = await Item.bulkWrite(itemOps);
  const staleItemResult = await Item.deleteMany({ name: { $nin: itemNames } });
  console.log(
    `✅ Upserted ${itemResult.upsertedCount} new items, modified ${itemResult.modifiedCount} existing items, removed ${staleItemResult.deletedCount} stale items (total ${itemsData.length})`
  );

  console.log("🌱 Database seeding complete!");
  return {
    seededHeroes: heroesData.length,
    seededItems: itemsData.length,
    staleHeroesRemoved: staleHeroResult.deletedCount,
    staleItemsRemoved: staleItemResult.deletedCount,
  };
}

// Run directly if called as script
if (require.main === module) {
  require('dotenv').config({ path: '.env.local' });
  seedDatabase()
    .then((result) => {
      console.log("Seed result:", result);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
