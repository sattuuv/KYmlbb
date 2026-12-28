import { NextRequest, NextResponse } from "next/server";
import {
  createDraftState,
  executeDraftAction,
  getAvailableHeroes,
  getCurrentStepDescription,
  getRemainingActions,
  generateDraftSequence,
  simulateDraft,
  DRAFT_FORMATS,
  DraftState,
} from "@/lib/engine/draftEngine";
import { getDraftRecommendations } from "@/lib/engine/aiEngine";

/**
 * POST /api/draft
 * 
 * Manages draft state and actions.
 * Body:
 * - action: 'create' | 'pick' | 'ban' | 'simulate' | 'recommend'
 * - format: draft format name (classic, tournament, pro, quick)
 * - heroId: hero ID for pick/ban actions
 * - blueTeamHeroes: array of hero names for blue team (for simulation)
 * - redTeamHeroes: array of hero names for red team (for simulation)
 */
function isValidDraftState(state: any): boolean {
  if (!state || typeof state !== "object") return false;
  const idArrays = ["blueBans", "redBans", "bluePicks", "redPicks"];
  for (const key of idArrays) {
    if (!Array.isArray(state[key]) || !state[key].every((v: any) => Number.isInteger(v))) return false;
  }
  if (!Array.isArray(state.actions)) return false;
  if (!["ban", "pick", "complete"].includes(state.phase)) return false;
  if (!["blue", "red"].includes(state.currentTurn)) return false;
  if (!Number.isInteger(state.turnNumber) || state.turnNumber < 0) return false;
  // Config must be one of the known formats, not client-invented.
  const cfg = state.config;
  if (!cfg || !Object.values(DRAFT_FORMATS).some(
    f => f.blueBans === cfg.blueBans && f.redBans === cfg.redBans && f.blueFirstPick === cfg.blueFirstPick
  )) return false;
  const sequence = generateDraftSequence(cfg);
  if (state.turnNumber > sequence.length) return false;
  const used = [...state.blueBans, ...state.redBans, ...state.bluePicks, ...state.redPicks];
  if (new Set(used).size !== used.length) return false;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    let body: any;
    try { body = await request.json(); }
    catch { return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 }); }
    const { action, format = 'classic', heroId, blueTeamHeroes, redTeamHeroes, state: incomingState } = body;

    // Load heroes data
    const heroesData = await import("@/data/heroes.json").then(m => m.default);
    const allHeroes = heroesData as unknown as any[];

    if (!allHeroes || allHeroes.length === 0) {
      return NextResponse.json(
        { success: false, error: "No hero data available" },
        { status: 500 }
      );
    }

    switch (action) {
      case 'create': {
        const state = createDraftState(format);
        const sequence = generateDraftSequence(state.config);
        const availableHeroes = getAvailableHeroes(allHeroes, state);
        
        return NextResponse.json({
          success: true,
          data: {
            state,
            sequence,
            availableHeroes: availableHeroes.map(h => ({ id: h.heroId, name: h.name, role: h.role })),
            currentStep: getCurrentStepDescription(state),
            remaining: getRemainingActions(state),
          },
        });
      }

      case 'pick':
      case 'ban': {
        if (!isValidDraftState(incomingState)) {
          return NextResponse.json(
            { success: false, error: "Valid draft state required for pick/ban action" },
            { status: 400 }
          );
        }

        if (incomingState.phase !== action) {
          return NextResponse.json(
            { success: false, error: `Current phase is '${incomingState.phase}', not '${action}'` },
            { status: 400 }
          );
        }

        if (!Number.isInteger(heroId)) {
          return NextResponse.json(
            { success: false, error: "Hero ID required for pick/ban action" },
            { status: 400 }
          );
        }

        const result = executeDraftAction(incomingState, heroId, allHeroes);
        
        if (result.error) {
          return NextResponse.json(
            { success: false, error: result.error },
            { status: 400 }
          );
        }

        const newState = result.state;
        const sequence = generateDraftSequence(newState.config);
        const availableHeroes = getAvailableHeroes(allHeroes, newState);

        return NextResponse.json({
          success: true,
          data: {
            state: newState,
            sequence,
            availableHeroes: availableHeroes.map(h => ({ id: h.heroId, name: h.name, role: h.role })),
            currentStep: getCurrentStepDescription(newState),
            remaining: getRemainingActions(newState),
            lastAction: newState.actions[newState.actions.length - 1],
          },
        });
      }

      case 'simulate': {
        const state = await simulateDraft(allHeroes, format, blueTeamHeroes, redTeamHeroes);
        const sequence = generateDraftSequence(state.config);

        // Get hero details for the draft
        const blueTeam = allHeroes.filter(h => state.bluePicks.includes(h.heroId));
        const redTeam = allHeroes.filter(h => state.redPicks.includes(h.heroId));
        const bannedHeroes = allHeroes.filter(h => 
          state.blueBans.includes(h.heroId) || state.redBans.includes(h.heroId)
        );

        return NextResponse.json({
          success: true,
          data: {
            state,
            sequence,
            blueTeam: blueTeam.map(h => ({ id: h.heroId, name: h.name, role: h.role })),
            redTeam: redTeam.map(h => ({ id: h.heroId, name: h.name, role: h.role })),
            bannedHeroes: bannedHeroes.map(h => ({ id: h.heroId, name: h.name })),
            currentStep: getCurrentStepDescription(state),
            remaining: getRemainingActions(state),
          },
        });
      }

      case 'recommend': {
        if (!isValidDraftState(incomingState)) {
          return NextResponse.json(
            { success: false, error: "Valid draft state required for recommendations" },
            { status: 400 }
          );
        }

        const enemyPicks = allHeroes.filter(h => incomingState.redPicks.includes(h.heroId));
        const teamPicks = allHeroes.filter(h => incomingState.bluePicks.includes(h.heroId));
        const bannedHeroesList = allHeroes.filter(h => 
          incomingState.blueBans.includes(h.heroId) || incomingState.redBans.includes(h.heroId)
        );
        const availableHeroesList = getAvailableHeroes(allHeroes, incomingState);

        const turn = incomingState.phase === 'ban' ? 'ban' : 'pick';
        
        // Get AI recommendations (if API key is configured)
        const recommendations = await getDraftRecommendations(
          enemyPicks,
          teamPicks,
          bannedHeroesList,
          availableHeroesList,
          turn
        );

        // Always provide basic recommendations based on counter logic
        const basicRecommendations = getBasicDraftRecommendations(
          enemyPicks,
          teamPicks,
          availableHeroesList,
          turn
        );

        const availableNames = new Set(availableHeroesList.map(h => h.name.toLowerCase()));
        if (recommendations) {
          recommendations.banRecommendations = recommendations.banRecommendations.filter(
            r => availableNames.has(r.heroName.toLowerCase()));
          recommendations.pickRecommendations = recommendations.pickRecommendations.filter(
            r => availableNames.has(r.heroName.toLowerCase()));
        }

        return NextResponse.json({
          success: true,
          data: {
            aiRecommendations: recommendations,
            basicRecommendations,
            currentTurn: incomingState.currentTurn,
            phase: incomingState.phase,
          },
        });
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error: any) {
    console.error("Draft API error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "An error occurred" },
      { status: 500 }
    );
  }
}

/**
 * Basic draft recommendations without AI
 */
function getBasicDraftRecommendations(
  enemyPicks: any[],
  teamPicks: any[],
  availableHeroes: any[],
  turn: 'ban' | 'pick'
) {
  const enemyRoles = enemyPicks.map(h => h.role);
  const teamRoles = teamPicks.map(h => h.role);

  if (turn === 'ban') {
    // Ban heroes that counter our team composition
    const highPriorityBans = availableHeroes
      .filter(h => {
        // Ban assassins if we have squishy heroes
        if (h.role === 'Assassin' && teamRoles.includes('Marksman')) return true;
        // Ban heroes with high CC if we have low mobility heroes
        if (h.crowdControl === 'hard' && h.mobility === 'high') return true;
        // Ban healers if enemy has sustain
        if (h.tags?.includes('heal')) return true;
        return false;
      })
      .slice(0, 3)
      .map(h => ({
        heroName: h.name,
        priority: 1,
        reasoning: `Strong against team composition`,
      }));

    return { banRecommendations: highPriorityBans, pickRecommendations: [] };
  } else {
    // Pick heroes that fill role gaps and counter enemy
    const neededRoles = ['Tank', 'Fighter', 'Support', 'Mage', 'Marksman', 'Assassin'].filter(
      role => !teamRoles.includes(role)
    );

    const pickRecommendations = neededRoles
      .map(role => availableHeroes.find(h => h.role === role))
      .filter(Boolean)
      .slice(0, 3)
      .map((h: any) => ({
        heroName: h.name,
        role: h.role,
        confidence: 0.8,
        reasoning: `Fills ${h.role} role gap`,
        synergyWithTeam: teamPicks.map(p => p.name),
      }));

    return { banRecommendations: [], pickRecommendations };
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "MLBB Draft API",
    version: "1.0.0",
    formats: Object.keys(DRAFT_FORMATS),
    usage: {
      create: { action: 'create', format: 'classic' },
      pick: { action: 'pick', state: '...', heroId: 1 },
      ban: { action: 'ban', state: '...', heroId: 1 },
      simulate: { action: 'simulate', format: 'classic' },
      recommend: { action: 'recommend', state: '...' },
    },
  });
}